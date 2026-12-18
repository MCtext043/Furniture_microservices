"""Serve only the storefront and static planner modules on localhost."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


FRONTEND = Path(__file__).resolve().parents[1] / "frontend"


class FrontendHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".css": "text/css",
        ".webp": "image/webp",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(FRONTEND), **kwargs)

    def translate_path(self, path):
        # Match the public URLs mounted by gateway_service.
        for prefix, folder in (("/planner-modules/", "/planner/"), ("/frontend-assets/", "/assets/")):
            if path.startswith(prefix):
                path = folder + path[len(prefix):]
                break
        return super().translate_path(path)


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 8080), FrontendHandler) as server:
        print("http://127.0.0.1:8080/  (Ctrl+C to stop)", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
