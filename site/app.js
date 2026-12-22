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
  for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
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

// ------------------------------------------------------------------ quiz app
function renderQuiz() {
  const root = $("#quiz-app");
  root.innerHTML = "";
  if (!state.dept) return root.append(chooseDept());
  if (state.current) return root.append(askQuestion());
  if (state.sittings.length === 1) return root.append(reportOne(), againButton());
  if (state.sittings.length >= 2) return root.append(reportTwo());
  root.append(chooseDept());
}

function chooseDept() {
  const pick = (dept) => () => {
    Object.assign(state, { dept, sittings: [], current: newSitting(dept) });
    save(); renderQuiz();
  };
  return h("div", {},
    h("p", {}, "Pick a subject. The questions are the ones the real students answered."),
    h("div", { class: "tabs" },
      h("button", { class: "btn" + (state.size === "short" ? " on" : ""), onclick: () => { state.size = "short"; save(); renderQuiz(); } }, "Short: 8 questions"),
      h("button", { class: "btn" + (state.size === "full" ? " on" : ""), onclick: () => { state.size = "full"; save(); renderQuiz(); } }, "Full: 20 questions")),
    h("div", { class: "cta" },
      h("button", { class: "btn primary", onclick: pick("robotics") }, "Robotics"),
      h("button", { class: "btn primary", onclick: pick("computer_science") }, "Computer science")));
}

function newSitting(dept) {
  const qs = questionsFor(dept, state.size).map((q) => q.id);
  // shuffle the order for the second sitting so it is not a memory test
  if (state.sittings.length) qs.sort(() => Math.random() - 0.5);
  return { order: qs, answers: {}, i: 0 };
}

function askQuestion() {
  const cur = state.current;
  const q = qById(cur.order[cur.i]);
  const n = state.sittings.length + 1;
  const box = h("div", {},
    h("span", { class: "pill" }, `Sitting ${n}${n > 1 ? " (pretend it is three weeks later)" : ""}`),
    h("span", { class: "pill" }, `Question ${cur.i + 1} of ${cur.order.length}`),
    h("div", { class: "progress" }, h("div", { style: `width:${(cur.i / cur.order.length) * 100}%` })),
    h("p", { class: "q-prompt" }, q.prompt));
  const opts = h("div", { class: "opts" });
  for (const o of q.options) {
    opts.append(h("button", {
      class: "opt",
      onclick: () => {
        cur.answers[q.id] = o.key;
        cur.i += 1;
        if (cur.i >= cur.order.length) { state.sittings.push(cur.answers); state.current = null; }
        save(); renderQuiz();
      },
    }, h("span", { class: "k" }, o.key), o.text));
  }
  box.append(opts, h("p", { class: "note" }, "No feedback until the end."));
  return box;
}

function againButton() {
  return h("div", { class: "cta" },
    h("button", { class: "btn primary", onclick: () => { state.current = newSitting(state.dept); save(); renderQuiz(); } }, "Sit it again, three weeks later"),
    resetButton());
}
function resetButton() {
  return h("button", { class: "btn", onclick: () => { forget(); Object.assign(state, { dept: null, sittings: [], current: null }); renderQuiz(); } }, "Start over");
}

function finding(kind, tag, text, cite, review) {
  return h("div", { class: `finding ${kind}` }, h("div", { class: "tag" }, tag), h("div", {}, text), cite ? h("div", { class: "cite" }, cite) : null, review || null);
}

function reviewRow() {
  const status = h("span", { class: "note" }, "Waiting for the teacher. The student does not see this claim until it is confirmed.");
  return h("div", { class: "review" },
    h("button", { class: "btn small", onclick: () => { status.textContent = "Confirmed by the teacher. The student now sees this as a pattern."; } }, "Teacher: confirm"),
    h("button", { class: "btn small", onclick: () => { status.textContent = "Rejected by the teacher. Recall drops the claim."; } }, "Teacher: reject"),
    status);
}

function reportOne() {
  const answers = state.sittings[0];
  const ids = Object.keys(answers);
  const wrong = ids.filter((id) => answers[id] !== correctKey(qById(id)));
  const box = h("div", {}, h("h3", {}, `Sitting 1: ${ids.length - wrong.length} of ${ids.length} right`));
  if (!wrong.length) box.append(h("p", {}, "Nothing to diagnose. Get one or two wrong on purpose next time to see what Recall does with them."));
  else {
    box.append(h("p", {}, "Each wrong answer below is a first signal. With one sitting, Recall can't tell a slip from a misunderstanding, so it makes no claim yet."));
    for (const id of wrong) {
      const q = qById(id), o = optionOf(q, answers[id]);
      box.append(finding("first", "First signal", `On "${q.concept}", you ${o.misconception}.`, `Question: ${q.prompt} You chose ${o.key}: ${o.text}`));
    }
  }
  return box;
}

function reportTwo() {
  const [first, second] = state.sittings.slice(-2);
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
  const box = h("div", {}, h("h3", {}, `Sitting 2: ${score} of ${ids.length} right`));
  box.append(h("p", {}, `A normal quiz report would list ${ids.length - score} weak spot${ids.length - score === 1 ? "" : "s"}. Recall sorts them by what your earlier answers show.`));

  for (const id of rows.recurring) {
    const q = qById(id), o = optionOf(q, second[id]);
    const review = reviewRow();
    box.append(finding("recurring", "Recurring, same wrong answer twice",
      `On "${q.concept}", you ${o.misconception}. You did the same three weeks ago.`,
      `Evidence: sitting 1 and sitting 2, question "${q.prompt}", both times answer ${o.key}: ${o.text}`, review));
  }
  for (const id of rows.changed) {
    const q = qById(id);
    box.append(finding("changed", "Wrong twice, for different reasons",
      `On "${q.concept}", both answers were wrong but not the same wrong answer. Recall makes no claim of a pattern.`,
      `Sitting 1: ${first[id]}. Sitting 2: ${second[id]}.`));
  }
  for (const id of rows.first) {
    const q = qById(id), o = optionOf(q, second[id]);
    box.append(finding("first", "First signal", `On "${q.concept}", you ${o.misconception}. You got this right three weeks ago, so this may be a slip.`));
  }
  for (const id of rows.fixed) {
    const q = qById(id);
    box.append(finding("fixed", "Fixed", `On "${q.concept}", you were wrong three weeks ago and right now. Recall does not hold the old mistake against you.`));
  }
  box.append(h("div", { class: "cta" },
    h("button", { class: "btn", onclick: () => { state.current = newSitting(state.dept); save(); renderQuiz(); } }, "Sit it a third time"),
    resetButton()));
  return box;
}

// ------------------------------------------------------------- class view
function renderClass(data) {
  const root = $("#class-view");
  if (!data) { root.append(h("p", { class: "note" }, "The class data file is not loaded.")); return; }
  const total = Object.values(data).reduce((n, d) => n + d.students, 0);
  document.querySelectorAll("[data-students]").forEach((el) => (el.textContent = total));
  for (const [dept, block] of Object.entries(data)) {
    const qs = BANK[dept].questions;
    const wrongs = [];
    for (const q of qs) {
      const counts = block.answers[q.id] || {};
      for (const o of q.options) if (!o.correct && counts[o.key]) wrongs.push({ q, o, n: counts[o.key] });
    }
    wrongs.sort((a, b) => b.n - a.n);
    const table = h("table", {}, h("tr", {}, h("th", {}, "Students"), h("th", {}, "Wrong answer and what it shows"), h("th", {}, "Idea")));
    for (const w of wrongs.slice(0, 6)) {
      table.append(h("tr", {},
        h("td", { class: "num" }, h("span", { class: "bar", style: `width:${(w.n / block.students) * 80}px` }), ` ${w.n} of ${block.students}`),
        h("td", {}, `"${w.o.text}": ${w.o.misconception}`),
        h("td", {}, w.q.concept)));
    }
    root.append(h("h3", {}, `${BANK[dept].label}: ${block.students} students, most common wrong answers`), table);
  }
}

// ------------------------------------------------------------- AI reports
let FACTS = null;
let SAVED = null;
const LIVE_API = window.RECALL_LIVE_API || "";
const LIVE_WAIT_MS = 20000;
const TAGS = { recurring: "Recurring, same wrong answer twice", changed: "Wrong twice, for different reasons", first: "First signal", fixed: "Fixed" };

function reportBody(entry, facts) {
  const r = entry.report;
  const box = h("div", {}, h("h4", {}, r.headline));
  for (const kind of Object.keys(TAGS)) {
    for (const row of r[kind] || []) {
      const item = facts[kind].find((x) => x.question_id === row.question_id);
      if (!item) continue;
      // the citation comes from the stored answers, never from the model
      const trail = item.history.map((a) => `sitting ${a.sitting}: ${a.key}${a.correct ? " (right)" : ""}`).join(", ");
      box.append(finding(kind, TAGS[kind], row.text, `"${item.prompt}" Simulated timeline, ${trail}.`, kind === "recurring" ? reviewRow() : null));
    }
  }
  box.append(h("p", {}, h("strong", {}, "Next step: "), r.next_step),
    h("p", { class: "note" }, `What this can't tell: ${r.uncertainty}`));
  return box;
}

function aiReport(i) {
  const facts = FACTS?.[i];
  const saved = SAVED?.reports?.[i];
  if (!facts || (!saved && !LIVE_API)) return null;
  const source = h("p", { class: "ai-source" });
  const body = h("div", { "aria-live": "polite" });
  const show = (entry, label) => {
    source.textContent = `${label} Model: ${entry.model}. Written about a simulated timeline; checked by code.`;
    body.innerHTML = "";
    body.append(reportBody(entry, facts));
  };
  if (saved) show(saved, `Saved AI report, made ${SAVED.generated}.`);

  const box = h("div", { class: "ai-report" }, h("div", {}, h("span", { class: "pill sim" }, "Simulated"), h("strong", {}, "AI report on this timeline")), source, body);
  if (LIVE_API) {
    const note = h("span", { class: "note" });
    const button = h("button", {
      class: "btn small primary",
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
          show(await res.json(), "Live AI report, made just now.");
          note.textContent = "";
        } catch (e) {
          const why = e.message === "limit" ? "The live button has reached its limit for now." : "The live server is asleep or unavailable.";
          note.textContent = saved ? `${why} The saved report is shown instead.` : `${why} Try again later.`;
        }
        button.disabled = false;
      },
    }, "Run it live");
    box.append(h("div", { class: "review" }, button, note));
  }
  return box;
}

// ------------------------------------------------------------- simulation
function renderSim(sim) {
  const root = $("#sim-view");
  if (!sim) { root.append(h("p", { class: "note" }, "The simulation results file is not loaded.")); return; }
  const mid = sim.results.find((r) => r.hold === 0.5 && r.repair === 0.3) || sim.results[0];
  root.append(
    h("p", {}, sim.label),
    h("h3", {}, "The question"),
    h("p", {}, "When a student gets something wrong, is it a slip or a misunderstanding they hold? One sitting can't tell. We compare two ways of reporting at the third sitting:"),
    h("ul", {},
      h("li", {}, h("strong", {}, "Normal quiz report: "), "every wrong answer is a weak spot."),
      h("li", {}, h("strong", {}, "Recall's rule: "), "only the same wrong answer in an earlier, separate sitting counts, with the earlier answer cited.")),
    h("h3", {}, "Result when half the real wrong answers are held misunderstandings"),
    h("p", {}, `A normal quiz report wrongly calls ${one(mid.quiz_report.false_alarms_per_student)} slips per student a weakness. Recall's rule wrongly flags ${one(mid.recall_rule.false_alarms_per_student)}, and still finds ${pct(mid.recall_rule.recall)} of the misunderstandings students actually hold.`));

  const table = h("table", {}, h("tr", {},
    h("th", {}, "Share of real wrong answers that are held"),
    h("th", {}, "Fixed between sittings"),
    h("th", {}, "Quiz report: right when it flags"),
    h("th", {}, "Recall: right when it flags"),
    h("th", {}, "Recall: held mistakes found"),
    h("th", {}, "False flags per student, quiz vs Recall")));
  for (const r of sim.results) {
    table.append(h("tr", {},
      h("td", { class: "num" }, pct(r.hold)),
      h("td", { class: "num" }, pct(r.repair)),
      h("td", { class: "num" }, pct(r.quiz_report.precision)),
      h("td", { class: "num" }, pct(r.recall_rule.precision)),
      h("td", { class: "num" }, pct(r.recall_rule.recall)),
      h("td", { class: "num" }, `${one(r.quiz_report.false_alarms_per_student)} vs ${one(r.recall_rule.false_alarms_per_student)}`)));
  }
  root.append(h("h3", {}, "Every setting we tried"), table,
    h("p", { class: "note" }, `${sim.students} real students, ${sim.seeds} random runs per setting. Nobody knows the true share of held misunderstandings for these students, so we report a range instead of one number.`));

  root.append(h("h3", {}, "What the simulation assumes, and why it is not proof"),
    h("ul", {},
      h("li", {}, `A held misunderstanding gives the same wrong answer again ${Math.round(sim.same_option_if_held * 100)}% of the time. That is close to the rule Recall uses, so these numbers are a best case for Recall, not an independent test.`),
      h("li", {}, "Slips happen at random, at each student's own rate from their real sitting."),
      h("li", {}, "Students don't pick up new misunderstandings between sittings, and they see the same questions again."),
      h("li", {}, "The real test is a class sitting the quiz two or three times over a term, with the teacher's own judgement as the answer key. That is the next step.")));

  if (sim.examples?.length) {
    root.append(h("h3", {}, "Example simulated timelines"),
      h("p", { class: "note" }, "Each one starts from one anonymous real student's answers. Sittings 2 and 3 are simulated. Red cells are wrong answers."));
    sim.examples.forEach((ex, i) => {
      const card = timeline(ex);
      const report = aiReport(i);
      if (report) card.append(report);
      root.append(card);
    });
  }
}

function timeline(ex) {
  const qs = BANK[ex.department].questions;
  const wrongIds = qs.filter((q) => ex.sittings.some((s) => s[q.id] && s[q.id] !== correctKey(q))).map((q) => q.id);
  const box = h("div", { class: "card", style: "margin:12px 0" },
    h("div", {}, h("span", { class: "pill" }, BANK[ex.department].label), h("span", { class: "pill" }, `Seeded from student ${ex.seeded_from}`)));
  const grid = h("div", { class: "timeline" },
    h("div", { class: "cell" }, h("strong", {}, "Sitting 1 (real)")),
    h("div", { class: "cell" }, h("strong", {}, "Sitting 2 (simulated)")),
    h("div", { class: "cell" }, h("strong", {}, "Sitting 3 (simulated)")));
  for (const id of wrongIds) {
    const q = qs.find((x) => x.id === id);
    for (const s of ex.sittings) {
      const k = s[id], bad = k && k !== correctKey(q);
      grid.append(h("div", { class: "cell" + (bad ? " wrong" : "") }, `${q.concept}: ${k}${bad ? "" : " (right)"}`));
    }
  }
  const flags = Object.keys(ex.recall_flags || {});
  box.append(grid, h("p", { class: "note" },
    `At sitting 3 a quiz report flags ${ex.quiz_flags.length}. Recall flags ${flags.length} as recurring` +
    (flags.length ? `, each citing the earlier sitting with the same answer.` : ".") +
    ` Truly held at the end in this simulation: ${ex.held_at_end.length}.`));
  return box;
}

// ------------------------------------------------------------------ start
(async function start() {
  BANK = await getJSON("data/bank.json");
  if (!BANK) { $("#quiz-app").textContent = "Could not load the questions."; return; }
  renderQuiz();
  renderClass(await getJSON("data/class.json"));
  [FACTS, SAVED] = await Promise.all([getJSON("data/examples.json"), getJSON("data/reports.json")]);
  renderSim(await getJSON("data/sim.json"));
})();
