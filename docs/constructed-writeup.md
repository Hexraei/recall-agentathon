# Recall: a quiz that remembers your last mistake

ConstructEd 2026 project write-up. Tracks: App/Software Development, Machine Learning/AI Workflow. Theme: Understand and Diagnose.

Demo: https://hexraei.github.io/recall-agentathon/ (no account, no API key)
Code: https://github.com/Hexraei/recall-agentathon
Video: https://hexraei.github.io/recall-agentathon/media/recall-launch-take2.mp4

## The problem

A quiz marks an answer wrong and then forgets it. Next week's quiz starts from nothing.

So a student who slipped once and a student who holds a wrong idea get the same red mark and the same advice to "revise this topic". They need different help. The slip needs nothing. The wrong idea needs a teacher to notice it and take it apart, and it won't go away with more practice questions.

Teachers can tell the two apart when they know a student well. In a second-year engineering class of sixty, run partly by teaching assistants, nobody remembers which wrong answer a student chose three weeks ago. The information was collected and then thrown away.

**Who it is for:** college teachers and teaching assistants running weekly or fortnightly quizzes, and the students who take them. We started with second-year robotics and computer science because those are the subjects we study.

## What Recall does

Recall is a quiz that keeps every answer a student gives and compares each new answer with that student's own earlier ones.

1. Every wrong option on every question is written up in advance as the misunderstanding it shows. For example, on a robot arm question, one wrong option means "required a sensor for something the geometry already answers".
2. After one sitting, a wrong answer is a first signal. Recall says so and makes no claim about the student.
3. When the same wrong answer comes back in a later, separate sitting, Recall calls it recurring and cites the earlier answer that proves it.
4. Before the student is told "you keep making this mistake", the teacher confirms or rejects the claim.
5. If the student got it wrong before and right now, Recall records it as fixed and stops mentioning it.

## Try it in two minutes

1. Open the demo and press "See an example student's report". It shows a mistake that came back and one that was fixed, with the teacher's confirm step. The example's second attempt is simulated and labelled.
2. Or take it yourself: pick robotics or computer science and answer 3 questions, getting one or two wrong on purpose.
3. Press "Sit it again, three weeks later". Repeat one of your mistakes exactly.
4. The report leads with what came back, what was fixed, and what was only wrong once.

## How we built it

- **Fixed question bank** with 40 questions across two subjects, each wrong option tagged with the misunderstanding behind it. Fixing the diagnosis in advance means a wrong report can be traced to the question or to the system, not argued about.
- **Append-only storage.** Each sitting is a separate record in SQLite that is never edited, enforced by database triggers. A later sitting reads all earlier ones.
- **Rules in code, wording by a model.** The full system uses a language model to draft the report a student reads. Counts, the two-sitting rule and every citation are checked in code. A draft that cites an answer the student didn't give is sent back.
- **Teacher in the loop.** A recurring claim pauses the run until the teacher decides. The process can stop and resume later.
- **Static demo.** On the ConstructEd demo page, your own quiz runs the same two-sitting rule in the browser with no model and no key, so anyone can try it.
- **Reports on simulated timelines.** A smaller, one-call version of the report step: code sorts the answers, a model writes the wording, and code checks it and attaches the citations. The page shows saved reports, and a "Run it live" button asks a small server for a fresh one. If the server is asleep or over its limit, the saved report stays. Testing it turned up two overclaims ("consistently", "in each sitting") that our checks had let through; both are now blocked.

Stack: Python, FastAPI, SQLite, Groq-hosted models for the full system; plain HTML and JavaScript for the demo; a Flutter app for teachers.

## Evaluation

**What is real.** 31 students (17 robotics, 14 computer science) sat the quiz once at the CEG ASTRA Agent-a-thon in September 2026. Their answer counts are on the demo page. They got 81% (robotics) and 75% (computer science) of answers right. The most common wrong answer in robotics, chosen by 7 of 17, was that working out joint angles from a hand position is "the same calculation, run backwards". In computer science, 6 of 14 thought `b = a` makes a copy of a list.

**What is not yet tested.** Recall's main claim is about following one student over several sittings. None of these students sat it twice, so that claim has not been tested on real repeat students.

**What we simulated, and how.** We took each student's real first sitting and simulated two more, three weeks apart. For each real wrong answer, the simulation decides whether it was a held misunderstanding or a slip. Held ones come back as the same wrong answer 90% of the time unless the student fixes them; slips happen at random at each student's own rate. Nobody knows how many of these students' mistakes were held, so we swept that share from 25% to 75%, with and without students fixing mistakes between sittings. We compared Recall's rule with a normal quiz report that flags every wrong answer.

With half of the real wrong answers treated as held, and 30% of mistakes fixed between sittings, at the third sitting:

| | Normal quiz report | Recall's rule |
|---|---|---|
| Slips wrongly flagged, per student | 2.0 | 0.3 |
| Flags that were still-held mistakes | 34% | 74% |
| Still-held mistakes found | 100% | 91% |

Across all six settings, Recall's flags were right 45% to 97% of the time, against 15% to 80% for the quiz report. Recall missed about 9% of held mistakes, mostly where a student gave a different wrong answer for the same idea. That is the cost of refusing to call something a pattern without the same answer twice. (200 random runs per setting.)

**Why this is a best case, not proof.** The simulation assumes a held misunderstanding gives the same wrong answer again, which is close to the rule Recall uses. It doesn't model students picking up new misunderstandings, and it reuses the same questions. It shows the rule does what it is meant to do under those assumptions. It can't show the assumptions are true.

**Engineering testing.** While building the full system we measured and fixed eight real defects, each written up with the measurement that found it. One example: the step that compares a new answer with old ones was wrong 9 times in 10 on a fixed input, because of a bias in a prompt we wrote. These are in the repository's docs/evidence folder.

## Challenges

- **The comparison step was wrong far more often than it was right.** On a fixed input it failed 9 times in 10. We had assumed the model was just inconsistent; measuring the same input ten times showed the bias was in a prompt we wrote.
- **Reports that passed every check could still overclaim.** The model wrote that a student answered "differently in each sitting" when two of the three answers matched. We added a check for that kind of phrase.
- **Saying only what one mistake can support.** Refusing to call a single wrong answer a pattern costs something: in simulation Recall misses some held misunderstandings. We kept the rule and report the cost.
- **No repeat data.** Our real answers come from one sitting each, so the main claim can only be simulated for now.

## What's next

1. **A real retest.** One class sits the quiz three times over a term. Their teacher marks, without seeing Recall's output, which mistakes they believe are held. We compare Recall's calls and a normal report against the teacher's judgement.
2. **Questions that vary.** Reusing the same questions risks students remembering answers. Each misunderstanding needs two or three differently worded questions.
3. **More subjects,** written with teachers of those subjects, since the value is in how well each wrong option is described.

## Team and credit

Team Mavericks: Navin V, Barathkumar M P and Jasper. Recall was built at the CEG ASTRA Agent-a-thon 2026 (first prize). For ConstructEd we added the static demo, the labelled simulation, the reports on simulated timelines, and removed student names from the current files of the repository.

AI use: we used AI coding assistants while building Recall and this entry, and the full system uses a language model to draft reports.
