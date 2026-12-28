from fastapi import Depends, HTTPException, Request

from common.jwt_auth import AuthContext, _require_roles, get_auth_context

CRM_ROLES = ("crm:orders:write", "crm:orders:status", "crm:orders:delete", "crm:dicts:write")


def ensure_crm_access(request: Request, auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
    if not auth.enforced:
        return auth
    path = request.url.path.split("/crm", 1)[-1]
    roles = set(auth.claims.roles if auth.claims else [])
    privileged = bool(roles & {"superadmin", "*"})
    if path.startswith("/orders/user/"):
        if not auth.claims:
            raise HTTPException(401, "Войдите в аккаунт")
        identity = path.split("/orders/user/", 1)[1]
        if not privileged and identity not in {auth.claims.sub, auth.claims.username}:
            raise HTTPException(403, "Нет доступа к чужим заказам")
        return auth
    if path == "/orders/submit-project":
        return _require_roles(auth, ("user", "planner:write"), "Нет доступа к отправке проекта")
    if path.startswith("/calendar"):
        required = ("calendar:read",)
    elif path.startswith(("/field-", "/custom-field")):
        required = ("crm:dicts:write", "crm:orders:write")
    elif path.startswith(("/warehouse", "/materials")):
        required = ("crm:orders:write",)
    elif path.startswith("/stage-alert"):
        required = CRM_ROLES
    elif any(segment in path for segment in ("/photos", "/media", "/receipts")):
        required = ("assets:write", "crm:orders:write")
    elif request.method == "GET" and path.startswith("/orders") and path.rsplit("/", 1)[-1].isdigit():
        required = (*CRM_ROLES, "assets:write", "crm:assembler_price:read")
    elif path == "/orders" and request.method == "GET":
        required = (*CRM_ROLES, "assets:write", "crm:assembler_price:read")
    else:
        required = CRM_ROLES
    return _require_roles(auth, required, "Нет доступа к этому разделу CRM")


def restrict_order_output(row, auth: AuthContext):
    if not auth.enforced:
        return row
    roles = set(auth.claims.roles if auth.claims else [])
    if roles & {"superadmin", "*", *CRM_ROLES}:
        if not roles & {"superadmin", "*", "crm:assembler_price:read"}:
            row.price_assembler = None
        return row
    allowed = ("id", "title", "customer", "status", "created_at", "status_changed_at", "delivery_date", "signature_date", "install_address", "phone", "calendar_kind", "calendar_stage", "stage_workdays")
    values = {field: getattr(row, field) for field in allowed}
    values.update(notes="", materials=[], selected_tier="")
    if "crm:assembler_price:read" in roles:
        values["price_assembler"] = row.price_assembler
    return type(row)(**values)
