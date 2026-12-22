"""The simulation is labelled, cites only earlier sittings, and is repeatable.

Runs on tests/fixtures/fake_responses.csv: eight made-up students, not the real
export, so the test suite never needs student data.
"""
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import simulate_sittings as sim  # noqa: E402

FAKE = ROOT / "tests" / "fixtures" / "fake_responses.csv"


def test_output_says_it_is_a_simulation():
    out = sim.run(FAKE, seeds=3)
    assert out["label"].startswith("Simulation.")
    assert "sat the quiz once" in out["label"]


def test_first_sitting_is_the_real_answers_unchanged():
    bank = sim.load_bank()
    students = sim.load_responses(FAKE)
    s = students["F01"]
    out = sim.simulate_student(s["answers"], bank[s["department"]]["questions"], 0.5, 0.3,
                               random.Random(1))
    assert out["sittings"][0] == s["answers"]


def test_recall_rule_cites_an_earlier_sitting_with_the_same_answer():
    bank = sim.load_bank()
    qmap = {q["id"]: q for q in bank["robotics"]["questions"]}
    q = bank["robotics"]["questions"][0]
    wrong = sim.wrong_keys(q)[0]
    right = sim.correct_key(q)
    sittings = [{q["id"]: wrong}, {q["id"]: right}, {q["id"]: wrong}]
    assert sim.recall_rule_flags(sittings, qmap) == {q["id"]: 1}
    # one wrong answer in the latest sitting alone is not recurring
    assert sim.recall_rule_flags([{q["id"]: right}, {q["id"]: wrong}], qmap) == {}


def test_same_seed_same_result():
    assert sim.run(FAKE, seeds=2) == sim.run(FAKE, seeds=2)
