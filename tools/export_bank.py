"""Write the fixed question bank to site/data/bank.json for the static demo."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app.bank import DEPARTMENTS, for_department  # noqa: E402

out = {}
for dept, label in DEPARTMENTS.items():
    out[dept] = {
        "label": label,
        "questions": [q.model_dump() for q in for_department(dept)],
    }
path = ROOT / "site" / "data" / "bank.json"
path.write_text(json.dumps(out, indent=1, ensure_ascii=False), encoding="utf-8")
print(f"wrote {path.relative_to(ROOT)}: " + ", ".join(f"{d} {len(v['questions'])}" for d, v in out.items()))
