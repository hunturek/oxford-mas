"""Local web UI. No external dependencies."""
import json
import os
import sys
import webbrowser
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from app import MODEL, dump, turn, validate

BASE = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORT = 8765
URL = f"http://{HOST}:{PORT}"
FILES = {"/": ("index.html", "text/html"), "/style.css": ("style.css", "text/css"),
         "/ui.js": ("ui.js", "text/javascript"), "/train.svg": ("train.svg", "image/svg+xml")}


class Handler(BaseHTTPRequestHandler):
    def valid_host(self):
        return self.headers.get("Host") == f"{HOST}:{self.server.server_port}"

    def begin(self, mime):
        self.send_response(200)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()

    def do_GET(self):
        if not self.valid_host():
            return self.send_error(403)
        if self.path == "/config":
            decks = [json.loads((BASE / f"case{i}.json").read_text(encoding="utf8")) for i in range(1,4)]
            self.begin("application/json")
            self.wfile.write(dump(dict(decks=decks, model=MODEL,
                                      ready=bool(os.getenv("OPENROUTER_API_KEY")))).encode())
        elif self.path in FILES:
            name, mime = FILES[self.path]
            self.begin(mime)
            self.wfile.write((BASE / name).read_bytes())
        else:
            self.send_error(404)

    def emit(self, stage, data):
        self.wfile.write((dump(dict(stage=stage, data=data)) + "\n").encode())
        self.wfile.flush()

    def do_POST(self):
        if (not self.valid_host() or self.path != "/turn" or
                self.headers.get("Origin") != "http://" + self.headers["Host"] or
                self.headers.get("Content-Type") != "application/json"):
            return self.send_error(403)
        try:
            length = int(self.headers["Content-Length"])
            if not 0 < length <= 128000:
                raise ValueError
            body = json.loads(self.rfile.read(length))
            cards, memory, query = body["cards"], body["memory"], body["query"].strip()
            validate(cards)
            if not isinstance(memory, dict) or not 0 < len(query) <= 1000:
                raise ValueError
        except (ValueError, KeyError, TypeError, AttributeError, RecursionError):
            return self.send_error(400)
        self.begin("application/x-ndjson")
        if not os.getenv("OPENROUTER_API_KEY"):
            return self.emit("error", "Добавьте ключ OpenRouter и перезапустите сервер.")
        try:
            event = turn(dump(cards), memory, query, emit=self.emit)
            self.emit("done", event)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            return
        except (OSError, ValueError, KeyError, IndexError, TypeError, AttributeError) as err:
            self.emit("error", {401: "Проверьте ключ OpenRouter.", 402: "Недостаточно средств на OpenRouter.",
                429: "Лимит запросов. Повторите позже."}.get(getattr(err, "code", 0),
                "Не удалось получить ответ OpenRouter. Проверьте соединение и повторите вопрос."))


if __name__ == "__main__":
    key = BASE.parent / "API.key"
    if not os.getenv("OPENROUTER_API_KEY") and key.is_file():
        os.environ["OPENROUTER_API_KEY"] = next((s.strip() for s in key.read_text(
            encoding="utf-8-sig").splitlines() if s.strip().startswith("sk-or-")), "")
    with ThreadingHTTPServer((HOST, PORT), Handler) as server:
        print(URL, flush=True)
        if "--open" in sys.argv:
            webbrowser.open(URL)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
