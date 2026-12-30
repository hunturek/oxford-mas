import json
import threading
import unittest
from http.client import HTTPConnection
from unittest.mock import patch
import web


class TestUI(unittest.TestCase):
    def test_stream(self):
        server = web.ThreadingHTTPServer((web.HOST, 0), web.Handler)
        with server, patch.object(web.Handler, "log_message"):
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                conn = HTTPConnection(web.HOST, server.server_port, timeout=4)
                conn.request("GET", "/API.key")
                self.assertEqual(conn.getresponse().status, 404)
                conn.request("GET", "/config")
                config = json.load(conn.getresponse())
                self.assertEqual(set(config), {"decks", "model", "ready"})
                log = (web.BASE / "session.jsonl").read_text(encoding="utf8")
                event = json.loads(log.splitlines()[0])
                req = web.dump(dict(cards=config["decks"][1], query=event["query"], memory={})).encode()
                headers = {"Content-Type": "application/json", "Origin": "https://example.org"}
                conn.request("POST", "/turn", req, headers)
                self.assertEqual(conn.getresponse().status, 403)
                headers["Origin"] = f"http://{web.HOST}:{server.server_port}"
                original = web.turn
                replies = iter(zip((event["consultant"],event["archivist"]), event["models"]))
                def replay(*args, **kwargs):
                    return original(*args, **kwargs, call=lambda *_: next(replies))
                with patch.object(web, "turn", replay), patch.dict(web.os.environ, OPENROUTER_API_KEY="test"):
                    conn.request("POST", "/turn", req, headers)
                    response = conn.getresponse()
                    events = [json.loads(line) for line in response]
                    self.assertEqual([x["stage"] for x in events],
                                     ["start","consultant","locate","archivist","done"])
                    self.assertEqual(events[-1]["data"], event)
                conn.close()
            finally:
                server.shutdown()
