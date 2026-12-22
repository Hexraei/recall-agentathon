<div align="center">

# Recall

**A quiz that remembers your last mistake, so a slip is not treated like a misunderstanding.**

[![Live demo](https://img.shields.io/badge/live_demo-open-111111?style=for-the-badge)](https://hexraei.github.io/recall-agentathon/)
[![Video](https://img.shields.io/badge/video-92_seconds-ffd60a?style=for-the-badge)](https://hexraei.github.io/recall-agentathon/media/recall-launch-take2.mp4)
[![Write-up](https://img.shields.io/badge/write--up-read-555555?style=for-the-badge)](docs/constructed-writeup.md)

[![Demo deploy](https://github.com/Hexraei/recall-agentathon/actions/workflows/pages.yml/badge.svg)](https://github.com/Hexraei/recall-agentathon/actions/workflows/pages.yml)
![ConstructEd 2026](https://img.shields.io/badge/ConstructEd-2026-6f42c1)
![Theme](https://img.shields.io/badge/theme-Understand_and_Diagnose-0a7ea4)
![Python](https://img.shields.io/badge/Python-FastAPI-3776ab?logo=python&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-no_framework-f7df1e?logo=javascript&logoColor=black)
![Flutter](https://img.shields.io/badge/Flutter-teacher_app-02569b?logo=flutter&logoColor=white)
![No key needed](https://img.shields.io/badge/demo-no_account_or_key-2ea44f)

![A report after two attempts: one mistake came back, one was fixed, and the teacher decides what the student sees](docs/screenshots/report.png)

</div>

## Contents

[The problem](#the-problem) · [How it works](#how-it-works) · [Try it](#try-it-in-two-minutes) · [Screenshots](#screenshots) · [Judging criteria](#judging-criteria) · [What is real](#what-is-real-and-what-is-simulated) · [Run it yourself](#run-it-yourself)

## The problem

A quiz marks an answer wrong and then forgets it.

A student who got a question wrong once may have slipped. A student who gives the **same wrong answer** three weeks later probably holds a wrong idea and needs different help. On a single quiz, both get the same red mark.

A teacher can tell them apart in a small group. In a class of sixty, nobody remembers who chose which wrong answer in week two.

**Who it is for:** college teachers and teaching assistants who run regular quizzes, and their students.

## How it works

```mermaid
flowchart LR
    A[Student answers] --> B[Every answer is kept]
    B --> C{Same wrong answer<br/>as an earlier attempt?}
    C -- No --> D[First signal:<br/>no claim about the student]
    C -- Yes --> E[Recurring:<br/>earlier answer cited]
    E --> F{Teacher confirms?}
    F -- Yes --> G[Student sees it]
    F -- No --> H[Not shown]
```

1. **Each wrong option means something.** Each one is written up in advance as the misunderstanding it shows.
2. **Nothing is forgotten.** Every attempt is stored separately and never edited.
3. **A pattern needs two attempts.** One wrong answer is never called a pattern.
4. **The teacher decides first.** A recurring claim waits for confirm or reject.
5. **Code checks the AI.** In the full system a language model drafts the wording. Counts come from the database, and a citation to an answer the student never gave is rejected.

## Try it in two minutes

Open the **[live demo](https://hexraei.github.io/recall-agentathon/)**.

1. Press **See an example student's report**.
2. Or start a quiz, answer three questions and get one or two wrong on purpose.
3. Press **Sit it again, three weeks later** and repeat one mistake.
4. Play the teacher: confirm or reject what Recall found.

## Screenshots

| Start | A question |
|---|---|
| ![Start screen with an example of two attempts](docs/screenshots/home.png) | ![A quiz question with four options](docs/screenshots/question.png) |

| Class answers (real) | Simulation (labelled) |
|---|---|
| ![What 31 students answered](docs/screenshots/class.png) | ![Simulated comparison with a normal quiz report](docs/screenshots/simulation.png) |

## Judging criteria

How this entry answers the four [ConstructEd 2026](https://constructed-2026.devpost.com/) criteria.

### Clarity and significance of the educational problem (30%)

| What we offer | Where to look |
|---|---|
| One concrete problem: a slip and a misunderstanding get the same mark | [The problem](#the-problem) |
| A named user: teachers and teaching assistants of large classes | [Write-up](docs/constructed-writeup.md#the-problem) |
| Real answers showing shared wrong ideas: 6 of 14 computer science students thought `b = a` copies a list | Demo, **Class** tab |

### Creativity and originality (25%)

| What we offer | Where to look |
|---|---|
| Compares a student with **their own** earlier answers, not with a class average | [`app/flow.py`](app/flow.py) |
| The diagnosis is written into each wrong option before anyone answers | [`app/bank.py`](app/bank.py) |
| Silence is a feature: one mistake produces no claim about the student | [How it works](#how-it-works) |
| "Fixed" is reported too, so progress is visible | Demo, example report |

### Quality of solution or prototype (25%)

| What we offer | Where to look |
|---|---|
| A working demo with no account and no key | [Live demo](https://hexraei.github.io/recall-agentathon/) |
| A full system: quiz, report, teacher dashboard and a Flutter app | [`webapp.py`](webapp.py), [`frontend_flutter/`](frontend_flutter/) |
| Code checks on every AI report, with a saved report if the live model is unavailable | [`server/`](server/) |
| Eight real defects, each found by measurement and written up | [`docs/evidence/`](docs/evidence/README.md) |

### Depth of evaluation and planning (20%)

| What we offer | Where to look |
|---|---|
| Real first attempts from 31 students, then a simulation across six settings | [`tools/simulate_sittings.py`](tools/simulate_sittings.py), demo **Simulation** tab |
| Trade-off reported openly: fewer false alarms, but about 9% of held mistakes missed | [Evaluation](docs/constructed-writeup.md#evaluation) |
| Limits stated: the simulation is a best case, not proof | [What is real](#what-is-real-and-what-is-simulated) |
| A next study with the teacher's judgement as the answer key | [What's next](docs/constructed-writeup.md#whats-next) |

## What is real and what is simulated

| | |
|---|---|
| **Real** | 31 students sat the quiz **once**, in September 2026. No names are stored here. |
| **Simulated** | Attempts 2 and 3. No student has sat the quiz twice. |
| **Not yet proven** | That Recall follows real students correctly over a term. |

With half of the real wrong answers treated as held misunderstandings, and 30% of mistakes fixed between attempts, at the third attempt (200 random runs):

| | Normal quiz report | Recall's rule |
|---|---|---|
| Slips wrongly flagged, per student | 2.0 | **0.3** |
| Flags that were still-held mistakes | 34% | **74%** |
| Still-held mistakes found | 100% | 91% |

The assumptions behind the simulation favour Recall. Treat these numbers as a best case.

## Run it yourself

**Static demo, no key needed:**

```bash
cd site && python -m http.server 8000
```

**Demo with the live AI button** (put your free Groq key in `.env` as `GROQ_API_KEY`):

```bash
node tools/dev_server.mjs        # http://localhost:8123
cd server && node --test         # server tests
```

**Full system** (details in [`RUN.md`](RUN.md)):

```bash
pip install -r requirements.txt
python webapp.py                 # http://localhost:8000
python -m pytest -q
```

<details>
<summary><b>Rebuild the demo data, or host the live server</b></summary>

From an anonymised export of the quiz database (students S01 to S31):

```bash
python tools/export_bank.py
python tools/simulate_sittings.py path/to/responses_anon.csv
node tools/build_examples.mjs
node tools/save_reports.mjs      # needs GROQ_API_KEY
```

To host the live server, deploy `server/` to Vercel, set `GROQ_API_KEY` in the project's environment variables, redeploy, and put the address ending in `/api/report` in `site/config.js`.

</details>

## Project layout

```
site/              demo page (no server or key needed)
server/            small live-report server for the demo
app/               question bank, rules, report agent
slice/             durable store, budget and callback
webapp.py          the full web app
frontend_flutter/  mobile app
tools/             simulation, data export, video
docs/              write-up, evidence, design notes
tests/             test suite
```

## What Recall will not do

- Grade a student or pick an intervention without a teacher.
- Describe a person. Findings describe the work.
- Call one mistake a pattern.
- Cite an answer the student did not give.

## Team and prior work

**Team Mavericks:** Navin V, Barathkumar M P and Jasper ([404jaspernotfound](https://github.com/404jaspernotfound)).

Recall was first built at the CEG ASTRA Agent-a-thon 2026, where it won first prize ([original README](docs/agentathon-readme.md)). For ConstructEd 2026 we added the static demo, the labelled simulation, AI reports on simulated timelines and the video. We used AI coding assistants while building it.
