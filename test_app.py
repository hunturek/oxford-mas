import json
from pathlib import Path
import unittest
from app import locate, turn, validate, verify


def deck(n):
    return json.loads(Path(__file__).with_name(f"case{n}.json").read_text(encoding="utf8"))


class TestGame(unittest.TestCase):
    def test_replay(self):
        memory = {}
        for line in Path(__file__).with_name("session.jsonl").read_text(encoding="utf8").splitlines():
            event = json.loads(line)
            responses = iter(zip((event["consultant"], event["archivist"]), event["models"]))
            def replay(system, data):
                if "memory" in data:
                    self.assertEqual(data["memory"], event["memory_before"])
                else:
                    self.assertEqual(data["search"], event["locate"])
                return next(responses)
            actual = turn(json.dumps(deck(2)), memory, event["query"], replay)
            self.assertEqual(actual, event)
            memory = actual["memory_after"]
        self.assertIn("купе №7", actual["reply"])
        self.assertEqual(memory, {})

    def test_similar_names(self):
        self.assertIn("в библиотеке", locate(deck(1), ["Горничная Петрова"], "21:00")[2])

    def test_no_spoilers(self):
        result, action, reply = locate(deck(2), ["Доктор Лебедев","Доктор Ветрова"], "22:30")
        self.assertEqual(action, "person")
        self.assertNotIn("купе", str(result)+reply)
        self.assertEqual(locate(deck(2), ["Доктор Ветрова"], "")[1], "time")

    def test_bounds(self):
        for t, expected in [("22:00","answer"),("22:45","answer"),("22:46","gap")]:
            self.assertEqual(locate(deck(2), ["Доктор Ветрова"], t)[1], expected)

    def test_corruption(self):
        cards = deck(3)
        archive = json.dumps(cards)
        cards[0]["end"] = "21:30"
        people = ["Шофёр Климов"]
        _, action, reply = locate(cards, people, "21:30")
        self.assertEqual(action, "answer")
        a, safe, ok = verify(archive, people, "21:30", dict(action=action, reply=reply))
        self.assertFalse(ok)
        self.assertEqual(a, "gap")
        self.assertNotIn("гараж", safe)
        self.assertIn("[1], [2]", safe)

    def test_conflict(self):
        cards = deck(1)
        cards[2]["start"] = "21:00"
        self.assertEqual(locate(cards, ["Горничная Петрова"], "21:00")[1], "conflict")

    def test_validation(self):
        for n in (1,2,3):
            validate(deck(n))
        cards = deck(3)
        cards[0]["start"] = "24:01"
        with self.assertRaises(ValueError):
            validate(cards)


if __name__ == "__main__":
    unittest.main()
