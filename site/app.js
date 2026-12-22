"use strict";
// Recall static demo. Runs the same rule as the full system in code:
// one wrong answer is a first signal; the same wrong answer in two separate
// sittings is recurring, and the claim must cite the earlier answer.

const $ = (sel, el = document) => el.querySelector(sel);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
};
const one = (x) => Number(x).toFixed(1);
const pct = (x) => (x == null ? "n/a" : Math.round(x * 100) + "%");
const getJSON = (p) => fetch(p).then((r) => (r.ok ? r.json() : null)).catch(() => null);

let BANK = null;
const STORE = "recall-demo-v1";
const load = () => { try { return JSON.parse(localStorage.getItem(STORE) || "null"); } catch { return null; } };
const state = load() || { dept: null, size: "short", sittings: [], current: null };
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* no storage: keep going in memory */ } };
const forget = () => { try { localStorage.removeItem(STORE); } catch { /* ignore */ } };

function questionsFor(dept, size) {
  const all = BANK[dept].questions;
  if (size === "full") return all;
  // short: the first two questions of topics 1 to 4, eight in all
  return all.filter((q) => /_t[1-4]_q[12]$/.test(q.id));
}
const correctKey = (q) => q.options.find((o) => o.correct).key;
const optionOf = (q, k) => q.options.find((o) => o.key === k);
const qById = (id) => BANK[state.dept].questions.find((q) => q.id === id);

// ------------------------------------------------------------------ the register
// A mark is one answer in the book: the letter, and in words whether it was right.
function mark(q, key, repeat = false) {
  if (!key) return h("span", { class: "mark kept" }, "none");
  const right = key === correctKey(q);
  return h("span", { class: "mark " + (repeat ? "repeat" : right ? "right" : "wrong") },
    h("b", {}, key), h("small", {}, right ? "right" : "wrong"));
}
const entry = (marks, body, cls = "") =>
  h("div", { class: `entry ${cls}` }, h("div", { class: "marks" }, marks), h("div", { class: "body" }, body));
const headRow = (cols, what) => entry(cols.map(([a, b]) => h("span", {}, a, b ? h("small", {}, b) : null)), what, "head");
function register(cols, what, rows) {
  const el = h("div", { class: "register" }, headRow(cols, what), rows);
  el.style.setProperty("--n", cols.length);
  return el;
}
const sentence = (s) => "You " + s.replace(/\.$/, "") + ".";

function finding(kind, tag, marks, { q, text, cite, review }) {
  return entry(marks, [
    q ? h("p", { class: "q" }, q) : null,
    h("div", { class: "tag" }, h("span", {}, tag)),
    h("p", { class: "claim" }, text),
    cite ? h("div", { class: "cite" }, cite) : null,
    review || null,
  ], `finding ${kind}`);
}

function reviewRow() {
  const status = h("span", { class: "note", role: "status" }, "Waiting for the teacher. The student does not see this claim until it is confirmed.");
  return h("div", { class: "review" },
    h("span", { class: "who" }, "Teacher's step (demo)"),
    h("button", { class: "btn small", onclick: () => { status.textContent = "Confirmed by the teacher. The student now sees this as a pattern."; } }, "Teacher: confirm"),
    h("button", { class: "btn small", onclick: () => { status.textContent = "Rejected by the teacher. Recall drops the claim."; } }, "Teacher: reject"),
    status);
}

// ------------------------------------------------------------------ quiz app
const sittingCols = (n) => Array.from({ length: n }, (_, i) =>
  [`Sitting ${i + 1}`, i ? "3 weeks on, simulated" : null]);

function renderQuiz(moved = false) {
  const root = $("#quiz-app");
  root.replaceChildren();
  const asking = state.dept && state.current;
  const done = state.dept && !state.current && state.sittings.length;
  $("#try").classList.toggle("start", !asking && !done);
  if (asking) root.append(askQuestion());
  else if (done && state.sittings.length === 1) root.append(reportOne());
  else if (done) root.append(reportLater());
  else root.append(chooser());
  // after an answer, keep keyboard and screen reader users where the new content is
  if (moved) {
    const target = $("[data-focus]", root);
    if (target) target.focus({ preventScroll: true });
    if (done || (asking && root.getBoundingClientRect().top < 0)) scrollTo(0, 0);
  }
}

function chooser() {
  const pick = (dept) => () => {
    Object.assign(state, { dept, sittings: [], current: null });
    state.current = newSitting(dept);
    save(); renderQuiz(true);
  };
  const size = (value, label) => h("button", {
    class: "btn small", "aria-pressed": String(state.size === value),
    onclick: () => { state.size = value; save(); renderQuiz(); $(`#quiz-app [aria-pressed="true"]`).focus(); },
  }, label);
  return h("div", { class: "chooser" },
    h("h3", {}, "Try it as a student"),
    h("p", {}, "Answer the quiz, then answer it again as if three weeks had passed. Get a few wrong on purpose, and repeat some of them."),
    h("div", { class: "actions sizes", role: "group", "aria-label": "Quiz length" }, size("short", "Short: 8 questions"), size("full", "Full: 20 questions")),
    h("div", { class: "actions" },
      h("button", { class: "btn primary", onclick: pick("robotics") }, "Robotics"),
      h("button", { class: "btn primary", onclick: pick("computer_science") }, "Computer science")),
    h("p", { class: "note" }, "No account. Your answers stay in this browser."));
}

function newSitting(dept) {
  const qs = questionsFor(dept, state.size).map((q) => q.id);
  // shuffle the order for the second sitting so it is not a memory test
  if (state.sittings.length) qs.sort(() => Math.random() - 0.5);
  return { order: qs, answers: {}, i: 0 };
}

const sitAgain = () => { state.current = newSitting(state.dept); save(); renderQuiz(true); };
function resetButton(small = false) {
  return h("button", { class: "btn" + (small ? " small" : ""), onclick: () => { forget(); Object.assign(state, { dept: null, sittings: [], current: null }); renderQuiz(); scrollTo(0, 0); } }, "Start over");
}

// the student's own page of the book, filling in as they answer
function page(cur) {
  const n = state.sittings.length + 1;
  const ids = BANK[state.dept].questions.map((q) => q.id).filter((id) => cur.order.includes(id));
  const table = h("table", {}, h("tr", {}, h("th", {}, "Question"),
    Array.from({ length: n }, (_, i) => h("th", { class: "col" }, `Sit ${i + 1}`))));
  for (const id of ids) {
    const at = id === cur.order[cur.i];
    table.append(h("tr", { class: at ? "now" : "", "aria-current": at ? "true" : null },
      h("td", { title: qById(id).prompt }, qById(id).prompt),
      state.sittings.map(() => h("td", { class: "kept" }, "kept")),
      h("td", { class: "answer" }, cur.answers[id] || "")));
  }
  return h("aside", { class: "page", "aria-label": "Your answers so far" },
    h("h3", {}, "Your page in the mark book"), table,
    n > 1 ? h("p", { class: "note" }, "Earlier answers are kept, and hidden while you answer.") : null);
}

function askQuestion() {
  const cur = state.current;
  const q = qById(cur.order[cur.i]);
  const n = state.sittings.length + 1;
  const opts = h("div", { class: "opts" });
  for (const o of q.options) {
    opts.append(h("button", {
      class: "opt",
      onclick: () => {
        cur.answers[q.id] = o.key;
        cur.i += 1;
        if (cur.i >= cur.order.length) { state.sittings.push(cur.answers); state.current = null; }
        save(); renderQuiz(true);
      },
    }, h("span", { class: "k" }, o.key), h("span", {}, o.text)));
  }
  return h("div", { class: "ask" },
    h("div", {},
      h("div", { class: "where" },
        h("strong", {}, `Sitting ${n}${n > 1 ? ", three weeks later (simulated)" : ""}`),
        h("span", {}, `${BANK[state.dept].label}, question ${cur.i + 1} of ${cur.order.length}`)),
      h("p", { class: "q-prompt", tabindex: "-1", "data-focus": "" }, q.prompt),
      opts,
      h("p", { class: "note" }, "No right or wrong is shown until the end of the sitting."),
      h("div", { class: "actions" }, resetButton(true))),
    page(cur));
}

function rightRows(ids, sittings) {
  return ids.map((id) => entry(sittings.map((s) => mark(qById(id), s[id])), qById(id).prompt, "quiet"));
}

function reportOne() {
  const answers = state.sittings[0];
  const ids = Object.keys(answers);
  const wrong = ids.filter((id) => answers[id] !== correctKey(qById(id)));
  const rows = wrong.map((id) => {
    const q = qById(id), o = optionOf(q, answers[id]);
    return finding("first", "First signal", [mark(q, o.key)], { q: q.prompt, text: sentence(o.misconception), cite: `You chose ${o.key}: ${o.text}` });
  });
  return h("div", {},
    h("div", { class: "summary" },
      h("h2", { tabindex: "-1", "data-focus": "" }, `Sitting 1: ${ids.length - wrong.length} of ${ids.length} right`),
      h("p", {}, wrong.length
        ? "Each wrong answer is a first signal. With one sitting Recall can't tell a slip from a misunderstanding, so it makes no claim yet."
        : "Nothing to diagnose. Start over and get one or two wrong on purpose to see what Recall does with them."),
      h("div", { class: "actions" },
        h("button", { class: "btn primary", onclick: sitAgain }, "Sit it again, three weeks later"),
        resetButton())),
    register(sittingCols(1), "Question and what Recall says", [rows, rightRows(ids.filter((id) => !wrong.includes(id)), [answers])]));
}

function reportLater() {
  const [first, second] = state.sittings.slice(-2);
  const n = state.sittings.length;
  const ids = Object.keys(second);
  const rows = { recurring: [], changed: [], first: [], fixed: [] };
  for (const id of ids) {
    const q = qById(id), right = correctKey(q);
    const a = first[id], b = second[id];
    if (b !== right && a === b) rows.recurring.push(id);
    else if (b !== right && a !== right) rows.changed.push(id);
    else if (b !== right) rows.first.push(id);
    else if (a !== right) rows.fixed.push(id);
  }
  const score = ids.filter((id) => second[id] === correctKey(qById(id))).length;
  const marks = (id, repeat) => state.sittings.map((s, i) => mark(qById(id), s[id], repeat && i >= n - 2));
  const out = [];
  for (const id of rows.recurring) {
    const q = qById(id), o = optionOf(q, second[id]);
    out.push(finding("recurring", "Recurring, same wrong answer twice", marks(id, true), {
      q: q.prompt,
      text: `${sentence(o.misconception)} You did the same three weeks ago.`,
      cite: `Evidence: sitting ${n - 1} and sitting ${n}, both times answer ${o.key}: ${o.text}`,
      review: reviewRow(),
    }));
  }
  for (const id of rows.changed) {
    out.push(finding("changed", "Wrong twice, different wrong answers", marks(id), {
      q: qById(id).prompt,
      text: "Both answers were wrong, but not the same wrong answer. Recall makes no claim of a pattern.",
      cite: `Sitting ${n - 1}: ${first[id]}. Sitting ${n}: ${second[id]}.`,
    }));
  }
  for (const id of rows.first) {
    const q = qById(id), o = optionOf(q, second[id]);
    out.push(finding("first", "First signal", marks(id), {
      q: q.prompt, text: `${sentence(o.misconception)} You got this right three weeks ago, so this may be a slip.`,
    }));
  }
  for (const id of rows.fixed) {
    out.push(finding("fixed", "Fixed", marks(id), {
      q: qById(id).prompt, text: "You were wrong three weeks ago and right now. Recall does not hold the old mistake against you.",
    }));
  }
  const flagged = Object.values(rows).flat();
  const wrongNow = ids.length - score;
  return h("div", {},
    h("div", { class: "summary" },
      h("h2", { tabindex: "-1", "data-focus": "" }, `Sitting ${n}: ${score} of ${ids.length} right`),
      h("p", {}, `A normal quiz report would list ${wrongNow} weak spot${wrongNow === 1 ? "" : "s"}. Recall sorts your answers by what the earlier ones show.`)),
    register(sittingCols(n), "Question and what Recall says", [out, rightRows(ids.filter((id) => !flagged.includes(id)), state.sittings)]),
    h("div", { class: "actions" },
      n === 2 ? h("button", { class: "btn", onclick: sitAgain }, "Sit it a third time")
        : h("button", { class: "btn", onclick: sitAgain }, "Sit it again"),
      resetButton()));
}

// ---------------------------------------------------- the first-screen example
function renderExample(facts) {
  const rec = facts?.[0]?.recurring?.[0], fix = facts?.[0]?.fixed?.[0];
  if (!rec || !fix) return;
  const qOf = (item) => BANK.robotics.questions.find((q) => q.id === item.question_id);
  const row = (item, repeat, tag, text, kind) => finding(kind, tag,
    item.history.slice(0, 2).map((a) => mark(qOf(item), a.key, repeat)),
    { q: item.prompt, text });
  const [r1] = rec.history, [f1, f2] = fix.history;
  $("#example").append(
    h("h3", {}, "One student, two wrong answers on the first day"),
    h("p", { class: "note" }, "Robotics. Sitting 1 is a real student's answers. Sitting 2 is simulated."),
    register([["Sitting 1", "real"], ["Sitting 2", "simulated"]], "Question and what Recall says", [
      row(rec, true, "Recurring", `“${r1.text}” both times. Recall cites sitting 1 and asks the teacher before telling the student.`, "recurring"),
      row(fix, false, "Fixed", `First “${f1.text}”, then “${f2.text}”, which is right. The old mistake is dropped.`, "fixed"),
    ]),
    h("p", { class: "after" }, "A normal quiz sees only the first column: two wrong marks, treated the same. After one sitting Recall calls both a first signal and claims nothing."));
}

// ------------------------------------------------------------- class view
const DEPTS = ["robotics", "computer_science"];
function renderClass(data) {
  const root = $("#class-view");
  if (!data) { root.append(h("p", { class: "note" }, "The class data file is not loaded.")); return; }
  const total = Object.values(data).reduce((n, d) => n + d.students, 0);
  document.querySelectorAll("[data-students]").forEach((el) => (el.textContent = total));
  root.append(h("div", { class: "switch" }, DEPTS.map((d) =>
    h("a", { href: `#class/${d}`, "data-dept-tab": d }, `${BANK[d].label} (${data[d].students} students)`))));
  for (const dept of DEPTS) {
    const block = data[dept];
    const lines = BANK[dept].questions.map((q) => {
      const counts = block.answers[q.id] || {};
      const top = q.options.filter((o) => !o.correct && counts[o.key]).sort((a, b) => counts[b.key] - counts[a.key])[0];
      return { q, counts, top, n: top ? counts[top.key] : 0 };
    }).sort((a, b) => b.n - a.n);
    const table = h("table", { class: "ruled tally stack" }, h("tr", { class: "cols" },
      h("th", {}, "Question, most shared mistake first"),
      ["A", "B", "C", "D"].map((k) => h("th", { class: "opt-col" }, k)),
      h("th", {}, "What the commonest wrong answer shows")));
    for (const { q, counts, top, n } of lines) {
      table.append(h("tr", {},
        h("td", { class: "qcol" }, q.prompt),
        ["A", "B", "C", "D"].map((k) => {
          const o = optionOf(q, k), c = counts[k] || 0;
          const cls = o.correct ? "" : o === top ? " top-wrong" : c ? " wrong" : " none";
          return h("td", { class: "count" + cls, "data-label": k }, String(c), o.correct ? h("small", {}, "right") : null);
        }),
        h("td", { class: "means" }, top
          ? `${n} of ${block.students} chose “${top.text}”: ${top.misconception}.`
          : "No one chose a wrong answer.")));
    }
    root.append(h("div", { "data-dept": dept }, table));
  }
}

// ------------------------------------------------------------- AI reports
let FACTS = null;
let SAVED = null;
const LIVE_API = window.RECALL_LIVE_API || "";
const LIVE_WAIT_MS = 20000;
const TAGS = { recurring: "Recurring, same wrong answer twice", changed: "Wrong twice, different wrong answers", first: "First signal", fixed: "Fixed" };

function reportBody(entryData, facts, dept) {
  const r = entryData.report;
  const rows = [];
  for (const kind of Object.keys(TAGS)) {
    for (const row of r[kind] || []) {
      const item = facts[kind].find((x) => x.question_id === row.question_id);
      if (!item) continue;
      // the citation comes from the stored answers, never from the model
      const trail = item.history.map((a) => `sitting ${a.sitting}: ${a.key}${a.correct ? " (right)" : ""}`).join(", ");
      const q = BANK[dept].questions.find((x) => x.id === item.question_id);
      const cited = item.cites || [];
      rows.push(finding(kind, TAGS[kind],
        item.history.map((a) => mark(q, a.key, kind === "recurring" && (cited.includes(a.sitting) || a.sitting === item.history.length))),
        { text: row.text, cite: `"${item.prompt}" Simulated timeline, ${trail}.`, review: kind === "recurring" ? reviewRow() : null }));
    }
  }
  return h("div", {}, h("h4", {}, r.headline),
    register([["Sit 1", "real"], ["Sit 2", "simulated"], ["Sit 3", "simulated"]], "What the model wrote, with the citation added by code", rows),
    h("p", { class: "after" }, h("strong", {}, "Next step: "), r.next_step),
    h("p", { class: "note" }, `What this can't tell: ${r.uncertainty}`));
}

function aiReport(i, dept) {
  const facts = FACTS?.[i];
  const saved = SAVED?.reports?.[i];
  if (!facts || (!saved && !LIVE_API)) return null;
  const source = h("p", { class: "ai-source" });
  const body = h("div", { "aria-live": "polite" });
  const show = (data, label) => {
    source.textContent = `${label} Model: ${data.model}. Written about a simulated timeline; checked by code.`;
    body.replaceChildren(reportBody(data, facts, dept));
  };
  const showSaved = () => show(saved, `Saved AI report, made ${SAVED.generated}.`);
  if (saved) showSaved();

  const head = h("div", { class: "ai-head" }, h("h3", {}, h("span", { class: "tag-sim" }, "Simulated"), "AI report on this timeline"));
  const box = h("div", { class: "ai-report" }, head);
  if (LIVE_API) {
    const note = h("p", { class: "ai-note", role: "status" });
    const button = h("button", {
      class: "btn primary",
      onclick: async () => {
        button.disabled = true;
        note.textContent = "Asking the live model...";
        try {
          const res = await fetch(LIVE_API, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ example: i }),
            signal: AbortSignal.timeout(LIVE_WAIT_MS),
          });
          if (!res.ok) throw new Error(res.status === 429 ? "limit" : "down");
          const when = new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "medium" });
          show(await res.json(), `Live AI report, made just now, ${when}.`);
          note.textContent = "";
        } catch (e) {
          const why = e.message === "limit" ? "The live button has reached its limit for now." : "The live server is asleep or unavailable.";
          if (saved) showSaved();
          note.textContent = saved ? `${why} The saved report is shown instead.` : `${why} Try again later.`;
        }
        button.disabled = false;
      },
    }, "Run it live");
    head.append(button);
    box.append(note);
  }
  box.append(source, body);
  return box;
}

// ------------------------------------------------------------- simulation
function renderSim(sim) {
  const root = $("#sim-view");
  if (!sim) { root.append(h("p", { class: "note" }, "The simulation results file is not loaded.")); return; }
  const mid = sim.results.find((r) => r.hold === 0.5 && r.repair === 0.3) || sim.results[0];
  const line = (label, a, b) => h("tr", {}, h("td", {}, label), h("td", { class: "big quiz" }, a), h("td", { class: "big" }, b));
  root.append(h("div", { class: "sim-lead" },
    h("table", { class: "ruled headline-table" },
      h("tr", {}, h("th", {}, "At the third sitting, simulated"), h("th", {}, "Normal quiz report"), h("th", {}, "Recall's rule")),
      line("Slips wrongly called a weakness, per student", one(mid.quiz_report.false_alarms_per_student), one(mid.recall_rule.false_alarms_per_student)),
      line("Lasting misunderstandings it finds", pct(mid.quiz_report.recall), pct(mid.recall_rule.recall)),
      line("Flags that are right", pct(mid.quiz_report.precision), pct(mid.recall_rule.precision))),
    h("div", {},
      h("p", {}, h("strong", {}, "No student has sat the quiz twice. "), `Sitting 1 is the real answers of ${sim.students} students. Sittings 2 and 3 are simulated, three weeks apart.`),
      h("p", {}, h("strong", {}, "This is a best case, not proof. "), `A simulated lasting misunderstanding gives the same wrong answer again ${Math.round(sim.same_option_if_held * 100)}% of the time, which is close to the rule Recall uses.`),
      h("p", { class: "note" }, `Numbers shown for the middle setting: ${pct(mid.hold)} of real wrong answers are lasting misunderstandings, ${pct(mid.repair)} are fixed between sittings. A normal report treats every wrong answer as a weak spot. Recall counts one only if an earlier, separate sitting has the same wrong answer.`))));

  if (sim.examples?.length) {
    root.append(h("h3", {}, "Four simulated timelines"),
      h("div", { class: "switch" }, sim.examples.map((ex, i) =>
        h("a", { href: `#sim/${i + 1}`, "data-line-tab": String(i + 1) }, `${i + 1}. ${BANK[ex.department].label}`))));
    sim.examples.forEach((ex, i) => {
      const box = timeline(ex);
      const report = aiReport(i, ex.department);
      if (report) box.append(report);
      box.setAttribute("data-line", i + 1);
      root.append(box);
    });
  }

  const heads = ["Lasting, of real wrong answers", "Fixed between sittings", "Quiz report: flags that are right", "Recall: flags that are right", "Recall: lasting mistakes found", "False flags per student, quiz vs Recall"];
  const table = h("table", { class: "ruled settings stack" }, h("tr", { class: "cols" }, heads.map((t) => h("th", {}, t))));
  for (const r of sim.results) {
    const cells = [pct(r.hold), pct(r.repair), pct(r.quiz_report.precision), pct(r.recall_rule.precision), pct(r.recall_rule.recall),
      `${one(r.quiz_report.false_alarms_per_student)} vs ${one(r.recall_rule.false_alarms_per_student)}`];
    table.append(h("tr", {}, cells.map((c, i) => h("td", { "data-label": heads[i] }, c))));
  }
  root.append(h("h3", {}, "Every setting we tried, simulated"), table,
    h("p", { class: "note" }, `${sim.seeds} random runs per setting. Nobody knows the true share of lasting misunderstandings for these students, so we report a range.`),
    h("h3", {}, "What else the simulation assumes"),
    h("ul", { class: "assume" },
      h("li", {}, "Slips happen at random, at each student's own rate from their real sitting."),
      h("li", {}, "Students don't pick up new misunderstandings between sittings, and they see the same questions again."),
      h("li", {}, "The next step is the real test: a class sitting the quiz two or three times over a term, with the teacher's own judgement as the answer key.")));
}

function timeline(ex) {
  const qs = BANK[ex.department].questions;
  const wrongIds = qs.filter((q) => ex.sittings.some((s) => s[q.id] && s[q.id] !== correctKey(q))).map((q) => q.id);
  const flags = Object.keys(ex.recall_flags || {});
  const verdict = (label, text, flag) => h("span", {}, h("b", {}, label), h("span", { class: flag ? "flag" : "" }, text));
  const rows = wrongIds.map((id) => {
    const q = qs.find((x) => x.id === id);
    const flagged = flags.includes(id), last = ex.sittings.at(-1)[id];
    return entry(ex.sittings.map((s) => mark(q, s[id], flagged && s[id] === last)), [
      h("p", { class: "q" }, q.prompt),
      h("div", { class: "verdicts" },
        verdict("Quiz report", ex.quiz_flags.includes(id) ? "weak spot" : "not flagged"),
        verdict("Recall", flagged ? "recurring" : "not flagged", flagged),
        verdict("Lasting in the simulation", ex.held_at_end.includes(id) ? "yes" : "no")),
    ], "finding");
  });
  return h("div", { class: "timeline" },
    h("p", { class: "say" }, `Every question this student got wrong at least once. Seeded from anonymous student ${ex.seeded_from}.`),
    register([["Sitting 1", "real"], ["Sitting 2", "simulated"], ["Sitting 3", "simulated"]], "Question, and the verdicts at sitting 3", rows),
    h("p", { class: "sum" },
      `At sitting 3 a quiz report flags ${ex.quiz_flags.length}. Recall flags ${flags.length} as recurring` +
      (flags.length ? ", each citing the earlier sitting with the same answer." : ".") +
      ` Still lasting at the end in this simulation: ${ex.held_at_end.length}.`));
}

// ------------------------------------------------------------------ views
const VIEWS = ["try", "class", "sim", "how"];
function route() {
  const [name, sub] = location.hash.slice(1).split("/");
  const view = VIEWS.includes(name) ? name : "try";
  document.querySelectorAll("[data-view]").forEach((el) => (el.hidden = el.dataset.view !== view));
  const current = (sel, attr, value) => document.querySelectorAll(sel).forEach((el) => {
    if (el.getAttribute(attr) === value) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
  current("[data-tab]", "data-tab", view);
  const dept = view === "class" && DEPTS.includes(sub) ? sub : DEPTS[0];
  document.querySelectorAll("[data-dept]").forEach((el) => (el.hidden = el.dataset.dept !== dept));
  current("[data-dept-tab]", "data-dept-tab", dept);
  const lines = document.querySelectorAll("[data-line]");
  const n = view === "sim" && Number(sub) >= 1 && Number(sub) <= lines.length ? String(Number(sub)) : "1";
  lines.forEach((el) => (el.hidden = el.dataset.line !== n));
  current("[data-line-tab]", "data-line-tab", n);
}
let lastView = "";
addEventListener("hashchange", () => {
  route();
  const view = location.hash.slice(1).split("/")[0];
  if (view !== lastView) scrollTo(0, 0);
  lastView = view;
});

// ------------------------------------------------------------------ start
(async function start() {
  lastView = location.hash.slice(1).split("/")[0];
  route();
  BANK = await getJSON("data/bank.json");
  if (!BANK) { $("#quiz-app").textContent = "Could not load the questions."; return; }
  renderQuiz();
  renderClass(await getJSON("data/class.json"));
  route();
  [FACTS, SAVED] = await Promise.all([getJSON("data/examples.json"), getJSON("data/reports.json")]);
  renderExample(FACTS);
  renderSim(await getJSON("data/sim.json"));
  route();
})();
