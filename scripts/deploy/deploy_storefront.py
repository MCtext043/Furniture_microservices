import getpass
import hashlib
import io
import json
import posixpath
import shlex
import tarfile
import time
from pathlib import Path

import paramiko


ROOT = Path(__file__).resolve().parents[2]
REMOTE = "/var/www/petrov_mebel"
COMPOSE = f"cd {REMOTE} && docker compose --env-file .env -f docker-compose.server.yml"


def run(ssh, command, timeout=120):
    _, stdout, stderr = ssh.exec_command(command, timeout=timeout)
    channel = stdout.channel
    output = []
    while not channel.exit_status_ready():
        if channel.recv_ready():
            output.append(channel.recv(65536))
        if channel.recv_stderr_ready():
            output.append(channel.recv_stderr(65536))
        time.sleep(0.05)
    while channel.recv_ready():
        output.append(channel.recv(65536))
    while channel.recv_stderr_ready():
        output.append(channel.recv_stderr(65536))
    text = b"".join(output).decode("utf-8", "replace")
    if channel.recv_exit_status():
        raise RuntimeError(text[-6000:])
    return text


def main():
    password = getpass.getpass("SSH password: ")
    ssh = paramiko.SSHClient()
    ssh.load_system_host_keys()
    ssh.set_missing_host_key_policy(paramiko.RejectPolicy())
    ssh.connect("91.208.84.206", port=49122, username="root", password=password,
                timeout=30, allow_agent=False, look_for_keys=False)
    try:
        print("SSH connected", flush=True)
        sftp = ssh.open_sftp()
        env_before = hashlib.sha256(sftp.open(f"{REMOTE}/.env", "rb").read()).hexdigest()
        db_before = run(ssh, f"{COMPOSE} ps -q postgres").strip()
        if not db_before:
            raise RuntimeError("PostgreSQL container not found")
        run(ssh, "curl -fsS --max-time 15 http://127.0.0.1:8082/health")
        backup = f"{REMOTE}/backups/storefront-{time.strftime('%Y%m%d-%H%M%S', time.gmtime())}"
        run(ssh, f"umask 077; mkdir -p {backup}; cd {REMOTE} && tar -czf {backup}/source.tgz frontend common services/planner_service services/cutting_service services/catalog_service/app/schemas.py services/catalog_service/app/crm_routes.py")
        run(ssh, f'{COMPOSE} exec -T postgres sh -c \'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc\' > {backup}/database.dump', timeout=300)
        print(f"Backup ready: {backup}", flush=True)
        files = [path for path in (ROOT / "frontend").rglob("*") if path.is_file()
                 and "__pycache__" not in path.parts and not path.name.endswith((".test.js", ".pyc"))]
        files.append(ROOT / "services/catalog_service/app/schemas.py")
        files.append(ROOT / "services/catalog_service/app/crm_routes.py")
        files.extend(ROOT / relative for relative in ("common/jwt_auth.py", "common/staff_access.py", "services/planner_service/app/main.py", "services/cutting_service/app/main.py"))
        archive = io.BytesIO()
        with tarfile.open(fileobj=archive, mode="w:gz") as tar:
            for path in files:
                tar.add(path, arcname=path.relative_to(ROOT).as_posix(), recursive=False)
        archive.seek(0)
        upload = f"{backup}/release.tgz"
        sftp.putfo(archive, upload)
        run(ssh, f"tar -xzf {upload} -C {REMOTE}")
        print(f"Uploaded {len(files)} files; building gateway and catalog", flush=True)
        print(run(ssh, f"{COMPOSE} build gateway-service catalog-service planner-service cutting-service", timeout=1200)[-2200:], flush=True)
        print(run(ssh, f"{COMPOSE} up -d --no-deps --force-recreate catalog-service planner-service cutting-service gateway-service", timeout=300), flush=True)
        run(ssh, "curl --retry 15 --retry-all-errors --retry-delay 2 -fsS --max-time 15 http://127.0.0.1:8082/catalog/health")
        mismatch = []
        for path in files:
            relative = path.relative_to(ROOT).as_posix()
            remote_bytes = sftp.open(posixpath.join(REMOTE, relative), "rb").read()
            if hashlib.sha256(remote_bytes).digest() != hashlib.sha256(path.read_bytes()).digest():
                mismatch.append(relative)
        if mismatch:
            raise RuntimeError(f"File mismatch: {mismatch}")
        if hashlib.sha256(sftp.open(f"{REMOTE}/.env", "rb").read()).hexdigest() != env_before:
            raise RuntimeError("Server env changed")
        if run(ssh, f"{COMPOSE} ps -q postgres").strip() != db_before:
            raise RuntimeError("Database container changed")
        print(f"Verified {len(files)} server files; env and PostgreSQL preserved", flush=True)
        print(run(ssh, f"{COMPOSE} ps"), flush=True)
        config_text = sftp.open(f"{REMOTE}/.env", "r").read().decode("utf-8-sig")
        config = dict(line.split("=", 1) for line in config_text.splitlines() if "=" in line and not line.lstrip().startswith("#"))
        credentials = {"username": config.get("AUTH_BOOTSTRAP_USERNAME", "admin").strip().strip('\"\''),
                       "password": config["AUTH_BOOTSTRAP_PASSWORD"].strip().strip('\"\'')}
        check_code = """import json, urllib.request
credentials = json.loads(CREDENTIALS)
base = 'http://127.0.0.1:8082'
request = urllib.request.Request(base+'/auth/token', data=json.dumps(credentials).encode(), headers={'Content-Type':'application/json'})
token = json.load(urllib.request.urlopen(request, timeout=20))['access_token']
request = urllib.request.Request(base+'/catalog/settings/pricing', headers={'Authorization':'Bearer '+token})
settings = json.load(urllib.request.urlopen(request, timeout=20))
assert len(settings['tiers']) == 4
assert all('description' in tier and 'specs' in tier for tier in settings['tiers'])
print('Admin login and pricing settings API OK')
request = urllib.request.Request(base+'/catalog/crm/calendar/deadline?signature_date=2026-10-01&workdays=30', headers={'Authorization':'Bearer '+token})
deadline = json.load(urllib.request.urlopen(request, timeout=20))
assert deadline['deadline'] == '2026-11-13'
assert isinstance(deadline['orders'], list)
print('Contract deadline API OK: 30 workdays = 2026-11-13')
import secrets, urllib.error
def call(path, bearer=None, method='GET', payload=None):
    request = urllib.request.Request(base+path, method=method, headers={'Content-Type':'application/json', **({'Authorization':'Bearer '+bearer} if bearer else {})}, data=json.dumps(payload).encode() if payload is not None else None)
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            body = response.read()
            return response.status, json.loads(body) if body else None
    except urllib.error.HTTPError as error:
        return error.code, None
for path in ['/catalog/crm/orders', '/catalog/crm/calendar', '/catalog/crm/warehouse', '/cutting/jobs', '/planner/projects']:
    assert call(path)[0] == 401, path
cases = [(['calendar:read'], '/catalog/crm/calendar', ['/catalog/crm/orders', '/catalog/crm/warehouse', '/cutting/jobs', '/planner/projects']), (['crm:orders:write'], '/catalog/crm/orders', ['/catalog/crm/calendar', '/planner/projects', '/cutting/jobs']), (['planner:write'], '/planner/projects', ['/catalog/crm/orders', '/cutting/jobs']), (['calendar:read', 'crm:assembler_price:read', 'assets:write'], '/catalog/crm/orders', ['/catalog/crm/warehouse', '/planner/projects', '/cutting/jobs'])]
for roles, permitted, forbidden in cases:
    username = 'access-check-' + secrets.token_hex(6)
    password = secrets.token_urlsafe(24)
    status, staff = call('/auth/admins', token, 'POST', {'username':username, 'password':password, 'roles':roles})
    assert status == 201
    try:
        status, login = call('/auth/token', method='POST', payload={'username':username, 'password':password})
        assert status == 200
        employee_token = login['access_token']
        assert call(permitted, employee_token)[0] == 200, (roles, permitted)
        for path in forbidden:
            assert call(path, employee_token)[0] == 403, (roles, path)
        if 'assets:write' in roles:
            for row in call('/catalog/crm/orders', employee_token)[1]:
                assert row['price_admin'] is None and row['price_standard'] is None
        print('Staff login and API isolation OK: '+','.join(roles))
    finally:
        status, _ = call('/auth/admins/'+str(staff['id']), token, 'DELETE')
        assert status in (200,204), 'Temporary staff cleanup failed'
""".replace("CREDENTIALS", repr(json.dumps(credentials)))
        print(run(ssh, "python3 -c " + shlex.quote(check_code)), flush=True)
        sftp.close()
    finally:
        ssh.close()


if __name__ == "__main__":
    main()
