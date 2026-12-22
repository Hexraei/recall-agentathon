"""Simulate later sittings, seeded with real first-sitting answers.

What is real and what is not
----------------------------
Sitting 1 for every student is their real answers from the Agent-a-thon, read
from an anonymised export (student S01..S31, no names). Each student sat the
quiz once. Every later sitting in this file is SIMULATED. Nothing here is, or
should be presented as, a real student sitting the quiz again.

The question the simulation asks
--------------------------------
A wrong answer can be a one-off slip or a misconception the student holds. One
sitting cannot tell them apart. Recall's rule is that a mistake only counts as
recurring when the same wrong answer shows up in two separate sittings, and it
must cite the earlier one. This file measures how well that rule separates the
two, against a normal quiz report that flags every wrong answer it sees.

The model, kept small on purpose
--------------------------------
For each real wrong answer, the simulation decides whether it was a held
misconception (probability `hold`) or a slip. Then, for each later sitting:

- a held misconception picks the same wrong option again (probability 0.9) or
  another wrong option, unless it was repaired since (probability `repair`
  per gap between sittings, after which the student answers correctly);
- any other question is answered wrongly at random with the student's own slip
  rate, which comes from their real first sitting.

Ground truth at the last sitting is the set of misconceptions still held. The
three hold rates and two repair rates are swept because nobody knows the true
values for these students; the honest answer is a range.

Limits: no new misconceptions are learned between sittings, slips are
independent, and the same 20 questions are reused. A real retest could break
any of these.

Usage:
    python tools/simulate_sittings.py path/to/responses_anon.csv
Writes site/data/sim.json and site/data/class.json (aggregate counts only).
"""
from __future__ import annotations

import csv
import json
import random
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE_DATA = ROOT / "site" / "data"

SAME_OPTION_IF_HELD = 0.9
HOLD_RATES = (0.25, 0.5, 0.75)
REPAIR_RATES = (0.0, 0.3)
SITTINGS = 3            # sitting 1 real, sittings 2 and 3 simulated
WEEKS_APART = 3
SEEDS = 200


def load_bank() -> dict:
    return json.loads((SITE_DATA / "bank.json").read_text(encoding="utf-8"))


def load_responses(path: Path) -> dict[str, dict]:
    """{student: {"department": d, "answers": {qid: chosen_key}}}"""
    students: dict[str, dict] = {}
    with path.open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            s = students.setdefault(row["student"], {"department": row["department"], "answers": {}})
            s["answers"][row["question_id"]] = row["chosen"]
    return students


def wrong_keys(question: dict) -> list[str]:
    return [o["key"] for o in question["options"] if not o["correct"]]


def correct_key(question: dict) -> str:
    return next(o["key"] for o in question["options"] if o["correct"])


def simulate_student(answers: dict, questions: list[dict], hold: float,
                     repair: float, rng: random.Random) -> dict:
    """Return the sittings and the ground truth for one seeded student."""
    qmap = {q["id"]: q for q in questions}
    first = {qid: answers[qid] for qid in qmap if qid in answers}
    wrong_first = [qid for qid, k in first.items() if k != correct_key(qmap[qid])]
    held = {qid for qid in wrong_first if rng.random() < hold}
    slips_first = len(wrong_first) - len(held)
    slip_rate = slips_first / max(len(first), 1)

    sittings = [first]
    still_held = set(held)
    for _ in range(1, SITTINGS):
        still_held = {qid for qid in still_held if rng.random() >= repair}
        sitting = {}
        for qid in first:
            q = qmap[qid]
            if qid in still_held:
                if rng.random() < SAME_OPTION_IF_HELD:
                    sitting[qid] = first[qid]
                else:
                    others = [k for k in wrong_keys(q) if k != first[qid]]
                    sitting[qid] = rng.choice(others) if others else first[qid]
            elif rng.random() < slip_rate:
                sitting[qid] = rng.choice(wrong_keys(q))
            else:
                sitting[qid] = correct_key(q)
        sittings.append(sitting)
    return {"sittings": sittings, "held_at_end": still_held}


def quiz_report_flags(sittings: list[dict], qmap: dict) -> set[str]:
    """A normal quiz report: every wrong answer in the latest sitting is a weakness."""
    last = sittings[-1]
    return {qid for qid, k in last.items() if k != correct_key(qmap[qid])}


def recall_rule_flags(sittings: list[dict], qmap: dict) -> dict[str, int]:
    """Recall's rule: recurring only when the same wrong answer appears in an
    earlier, separate sitting. Returns {qid: earlier sitting number it cites}."""
    last = sittings[-1]
    flags = {}
    for qid, k in last.items():
        if k == correct_key(qmap[qid]):
            continue
        for i in range(len(sittings) - 2, -1, -1):
            if sittings[i].get(qid) == k:
                flags[qid] = i + 1
                break
    return flags


def score(flagged: set[str], truth: set[str]) -> dict:
    tp = len(flagged & truth)
    return {"tp": tp, "fp": len(flagged - truth), "fn": len(truth - flagged)}


def summarise(counts: dict, students: int, runs: int) -> dict:
    tp, fp, fn = counts["tp"], counts["fp"], counts["fn"]
    return {
        "precision": round(tp / (tp + fp), 3) if tp + fp else None,
        "recall": round(tp / (tp + fn), 3) if tp + fn else None,
        "false_alarms_per_student": round(fp / (students * runs), 2),
    }


def run(responses_path: Path, seeds: int = SEEDS) -> dict:
    bank = load_bank()
    students = load_responses(responses_path)
    results = []
    for hold in HOLD_RATES:
        for repair in REPAIR_RATES:
            totals = {"quiz": defaultdict(int), "recall": defaultdict(int)}
            for seed in range(seeds):
                rng = random.Random(f"{seed}-{hold}-{repair}")
                for sid in sorted(students):
                    s = students[sid]
                    questions = bank[s["department"]]["questions"]
                    qmap = {q["id"]: q for q in questions}
                    sim = simulate_student(s["answers"], questions, hold, repair, rng)
                    truth = sim["held_at_end"]
                    for name, flags in (("quiz", quiz_report_flags(sim["sittings"], qmap)),
                                        ("recall", set(recall_rule_flags(sim["sittings"], qmap)))):
                        for k, v in score(flags, truth).items():
                            totals[name][k] += v
            results.append({
                "hold": hold,
                "repair": repair,
                "quiz_report": summarise(totals["quiz"], len(students), seeds),
                "recall_rule": summarise(totals["recall"], len(students), seeds),
            })
    return {
        "label": ("Simulation. Sitting 1 is real answers from "
                  f"{len(students)} students who each sat the quiz once. "
                  f"Sittings 2 and {SITTINGS} are simulated, {WEEKS_APART} weeks apart."),
        "students": len(students),
        "departments": dict(sorted({d: sum(1 for s in students.values() if s["department"] == d)
                                    for d in bank}.items())),
        "seeds": seeds,
        "same_option_if_held": SAME_OPTION_IF_HELD,
        "results": results,
    }


def example_timelines(responses_path: Path, count: int = 4, hold: float = 0.5,
                      repair: float = 0.3) -> list[dict]:
    """A few simulated timelines for the demo page, each seeded from one
    anonymous real student and labelled as simulated."""
    bank = load_bank()
    students = load_responses(responses_path)
    out = []
    rng = random.Random("examples")
    for sid in sorted(students)[:: max(1, len(students) // count)][:count]:
        s = students[sid]
        questions = bank[s["department"]]["questions"]
        qmap = {q["id"]: q for q in questions}
        sim = simulate_student(s["answers"], questions, hold, repair, rng)
        out.append({
            "seeded_from": sid,
            "department": s["department"],
            "sittings": sim["sittings"],
            "held_at_end": sorted(sim["held_at_end"]),
            "recall_flags": recall_rule_flags(sim["sittings"], qmap),
            "quiz_flags": sorted(quiz_report_flags(sim["sittings"], qmap)),
        })
    return out


def class_counts(responses_path: Path) -> dict:
    """Real first-sitting answers, as counts per option. No student ids."""
    bank = load_bank()
    students = load_responses(responses_path)
    out = {}
    for dept, block in bank.items():
        members = [s for s in students.values() if s["department"] == dept]
        per_q = {}
        for q in block["questions"]:
            c = defaultdict(int)
            for s in members:
                if q["id"] in s["answers"]:
                    c[s["answers"][q["id"]]] += 1
            per_q[q["id"]] = dict(sorted(c.items()))
        out[dept] = {"students": len(members), "answers": per_q}
    return out


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    path = Path(sys.argv[1])
    sim = run(path)
    sim["examples"] = example_timelines(path)
    (SITE_DATA / "sim.json").write_text(json.dumps(sim, indent=1), encoding="utf-8")
    (SITE_DATA / "class.json").write_text(json.dumps(class_counts(path), indent=1), encoding="utf-8")
    for r in sim["results"]:
        print(f"hold {r['hold']:.2f} repair {r['repair']:.1f} | quiz {r['quiz_report']} | recall {r['recall_rule']}")


if __name__ == "__main__":
    main()
