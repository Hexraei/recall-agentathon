# Recall

A quiz that remembers a student's earlier mistakes, so it can tell a one-off slip apart from a misunderstanding the student keeps making.

**Try it in your browser:** https://hexraei.github.io/recall-agentathon/ (no account, no API key).

Built for ConstructEd 2026 from Team Mavericks' entry to the CEG ASTRA Agent-a-thon 2026, where it won first prize.

## The problem

A quiz marks an answer wrong and then forgets it. Next week's quiz starts from nothing.

That loses the one thing a teacher most wants to know. A student who got a question wrong once may have slipped. A student who gives the same wrong answer three weeks later probably holds a wrong idea, and needs a different kind of help. On a single quiz both get the same red mark.

Teachers can spot the difference when they know a student well. With a class of sixty, or a course run by teaching assistants, nobody remembers who chose which wrong answer in week two.

## What Recall does

1. **Every wrong answer means something specific.** The 20 questions per subject (robotics and computer science, second-year level) each have three wrong options, and each wrong option is written up as the misunderstanding it shows. The diagnosis is fixed before any student answers, so a report can be checked against the question.
2. **Every answer is kept.** Each sitting is stored as its own record and never edited, so a later sitting can read all the earlier ones.
3. **A pattern needs two sittings.** One wrong answer is reported as a first signal, with no claim about the student. Only the same wrong answer in two separate sittings counts as recurring, and the report has to cite the earlier answer.
4. **The teacher decides before the student is told.** A recurring claim pauses and waits for the teacher to confirm or reject it.
5. **The full system writes the report with a language model, and code checks it.** Counts come from the database, never the model. A sentence that cites an answer the student didn't give is sent back for redrafting.

## What is real and what is simulated

- **Real:** 31 students sat the quiz once at the Agent-a-thon in September 2026. Their answers are counted on the demo page. Names are not stored in this repository.
- **Not yet tested for real:** the main claim, that Recall can follow one student across several sittings. Nobody sat the quiz twice.
- **Simulated, and labelled as such:** [`tools/simulate_sittings.py`](tools/simulate_sittings.py) takes each student's real first sitting and simulates sittings 2 and 3, three weeks apart. It then compares Recall's rule with a plain quiz report that flags every wrong answer. The assumptions are listed in the file and on the demo page. They favour Recall, so the results are a best case, not proof.
- **AI reports on the simulated timelines:** one model call writes the wording; code sorts the answers, checks it and attaches the citations ([`server/`](server/)). Saved reports are in the page, and "Run it live" asks a small server for a new one.
- **Earlier demo:** the September memory demo joined three or four different real students into one made-up student to show memory working. That method is described in [`docs/memory-demo.md`](docs/memory-demo.md). The ConstructEd simulation replaces it with one that keeps each student separate.

The next step is a class sitting the quiz two or three times over a term, with the teacher's own judgement as the answer key.

## Try it

**Static demo (no key):** open `site/index.html` through any static server:

```bash
cd site && python -m http.server 8000
```

Take the quiz, take it again, and see which mistakes Recall calls recurring, each with the earlier answer cited and a teacher confirm button.

**Rebuild the demo data** from an anonymised export of the event database (student S01 to S31, no names):

```bash
python tools/export_bank.py
python tools/simulate_sittings.py path/to/responses_anon.csv
node tools/build_examples.mjs
node tools/save_reports.mjs      # needs GROQ_API_KEY in .env
```

**Demo page with the live button, locally:** put `GROQ_API_KEY` in `.env`, then `node tools/dev_server.mjs` and open http://localhost:8123. Server tests: `cd server && node --test`.

**Host the live server** (optional): deploy `server/` to Vercel, set `GROQ_API_KEY` in the project's environment variables, redeploy, and put the address ending in `/api/report` in `site/config.js`.

**Full system with the language model:** see [`RUN.md`](RUN.md). You need your own free Groq key.

```bash
pip install -r requirements.txt
python webapp.py            # http://localhost:8000
python -m pytest -q
```

## Engineering evidence

[`docs/evidence/`](docs/evidence/README.md) records eight real defects found while building Recall, each with the measurement that found it and why the fix is the right one. These show the system was tested hard as software. They are not evidence that students learn more with it.

## Layout

```
site/             the demo page (works without a server or key)
server/           the small live-report server for the demo page
tools/            simulation, data export, memory demo builders
webapp.py         the full app: quiz, report, teacher dashboard, memory demo
app/flow.py       the run's states and the rules, in code
app/report.py     the report agent (draft, check, redraft)
app/bank.py       the question bank, with the misunderstanding behind each wrong option
slice/            the agent kit's durable store, budget and callback
frontend_flutter/ the mobile app
docs/             evidence, design notes, the original Agent-a-thon README
tests/            the test suite
```

## What it deliberately does not do

- Grade students or choose an intervention without a teacher.
- Describe a person. Findings describe the work, and a finding phrased as "doesn't understand X" is rejected.
- Treat one mistake as a pattern.
- Invent evidence. Every citation must match an answer the student gave.

## Team

Team Mavericks: Navin V, Barathkumar M P and Jasper (GitHub: 404jaspernotfound). First prize, CEG ASTRA Agent-a-thon 2026. The original event README is in [`docs/agentathon-readme.md`](docs/agentathon-readme.md).
