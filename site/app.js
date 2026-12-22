"use strict";
// Recall static demo. Runs the same rule as the full system in code:
// wrong once could be a slip; the same wrong answer in two separate attempts
// is flagged, and the claim must cite the earlier answer.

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

const SHORT = ["rb_t1_q2", "rb_t3_q3", "rb_t4_q3", "cs_t1_q2", "cs_t1_q4", "cs_t4_q1"];
function questionsFor(dept, size) {
  const all = BANK[dept].questions;
  if (size === "full") return all;
  // short: three questions that are quick to read
  return all.filter((q) => SHORT.includes(q.id));
}
const correctKey = (q) => q.options.find((o) => o.correct).key;
const optionOf = (q, k) => q.options.find((o) => o.key === k);
const qIn = (dept, id) => BANK[dept].questions.find((q) => q.id === id);
const qById = (id) => qIn(state.dept, id);
const count = (n, one_, many) => `${n} ${n === 1 ? one_ : many}`;

// ------------------------------------------------------------- answer columns
// One answer: the letter, and in words whether it was right.
function mark(q, key, repeat = false) {
  if (!key) return h("span", { class: "mark kept" }, "none");
  const right = key === correctKey(q);
  return h("span", { class: "mark " + (repeat ? "repeat" : right ? "right" : "wrong") },
    h("b", {}, key), h("small", {}, right ? "✓ Right" : "Wrong"));
}
const entry = (marks, body, cls = "") =>
  h("div", { class: `entry ${cls}` }, h("div", { class: "marks" }, marks), h("div", { class: "body" }, body));
const headRow = (cols, what) => entry(cols.map(([a, b]) => h("span", {}, a, b ? h("small", {}, b) : null)), what, "head");
function register(cols, what, rows) {
  const el = h("div", { class: "register" }, headRow(cols, what), rows);
  el.style.setProperty("--n", cols.length);
  return el;
}
const sentence = (s, who = "You") => `${who} ${s.replace(/\.$/, "")}.`;

const KINDS = {
  recurring: "Same mistake again",
  changed: "Wrong twice, different wrong answers",
  first: "Wrong once: could be a slip",
  fixed: "Fixed: right this time",
  right: "Right both times",
};

function finding(kind, marks, { q, text, cite, review }) {
  return entry(marks, [
    q ? h("p", { class: "q" }, q) : null,
    h("div", { class: "tag" }, h("span", {}, KINDS[kind])),
    text ? h("p", { class: "claim" }, text) : null,
    cite ? h("div", { class: "cite" }, cite) : null,
    review || null,
  ], `finding ${kind}`);
}

// the teacher's step: a box of its own, with a clear result and a way back
function reviewRow() {
  const box = h("div", { class: "review" });
  const status = h("p", { class: "note", role: "status" });
  const set = (choice, moved = true) => {
    box.dataset.choice = choice;
    box.closest(".finding")?.classList.toggle("rejected", choice === "rejected");
    const button = (label, value, cls = "") => h("button", { class: "btn " + cls, onclick: () => set(value) }, label);
    status.textContent = choice === "confirmed" ? "Confirmed. The student now sees this."
      : choice === "rejected" ? "Rejected. The student is not told, and the claim is dropped."
      : "The student sees nothing until you decide.";
    box.replaceChildren(
      h("p", { class: "who" }, choice ? "Teacher's step (demo)" : "Now you're the teacher. Show this to the student?"),
      h("div", { class: "choices" }, choice ? button("Undo", "", "small")
        : [button("Teacher: confirm", "confirmed", "primary"), button("Teacher: reject", "rejected")]),
      status,
      ...(choice ? [] : [h("p", { class: "demo" }, "Demo: in real use only the teacher gets this step.")]));
    if (moved) $("button", box).focus({ preventScroll: true });
  };
  set("", false);
  return box;
}

const nextLine = (text) => h("p", { class: "next" }, h("strong", {}, "Next: "), text);
const attemptCols = (n, example = false) => Array.from({ length: n }, (_, i) =>
  [`Attempt ${i + 1}`, example ? (i ? "simulated" : "real") : i ? "3 weeks later, simulated" : null]);

// sorts the latest attempt by what the one before it shows
function sortAnswers(dept, attempts) {
  const [first, second] = attempts.slice(-2);
  const rows = { recurring: [], changed: [], first: [], fixed: [], right: [] };
  for (const id of Object.keys(second)) {
    const right = correctKey(qIn(dept, id));
    const a = first[id], b = second[id];
    if (b !== right && a === b) rows.recurring.push(id);
    else if (b !== right && a !== right) rows.changed.push(id);
    else if (b !== right) rows.first.push(id);
    else if (a !== right) rows.fixed.push(id);
    else rows.right.push(id);
  }
  return rows;
}

function headline(rows) {
  const back = rows.recurring.length, fixed = rows.fixed.length;
  const fixedText = fixed ? ` ${fixed} ${fixed === 1 ? "was" : "were"} fixed.` : "";
  if (back) return `${count(back, "mistake", "mistakes")} came back.${fixedText}`;
  if (fixed) return `No mistake came back.${fixedText}`;
  if (rows.changed.length || rows.first.length) return "No mistake was repeated.";
  return "All right, both times.";
}

function advice(rows, example) {
  if (rows.recurring.length) {
    return example ? "the teacher decides whether the student is told. Use the teacher box in this report."
      : "play the teacher, and decide whether to show the repeated mistake.";
  }
  if (rows.changed.length || rows.first.length) return "look again at the questions you got wrong, then try once more.";
  if (rows.fixed.length) return "nothing to chase. Try again later to check it stays fixed.";
  return "start over and get one wrong on purpose, to see what Recall does with it.";
}

// the report on two or more attempts: repeated mistakes in full, the rest short
function laterReport(dept, attempts, { example = false, actions = null } = {}) {
  const n = attempts.length;
  const [first, second] = attempts.slice(-2);
  const rows = sortAnswers(dept, attempts);
  const ids = Object.keys(second);
  const wrongNow = ids.filter((id) => second[id] !== correctKey(qIn(dept, id))).length;
  const marks = (id, repeat) => attempts.map((s, i) => mark(qIn(dept, id), s[id], repeat && i >= n - 2));
  const full = rows.recurring.map((id) => {
    const q = qIn(dept, id), o = optionOf(q, second[id]);
    return finding("recurring", marks(id, true), {
      q: q.prompt,
      text: sentence(o.misconception, example ? "This student" : "You"),
      cite: `Same answer on attempt ${n - 1} and attempt ${n}: ${o.key}, “${o.text}”.`,
      review: reviewRow(),
    });
  });
  const short = ["changed", "first", "fixed", "right"].flatMap((kind) =>
    rows[kind].map((id) => finding(kind, marks(id), { q: qIn(dept, id).prompt })));
  short.forEach((el) => el.classList.add("short"));
  const next = advice(rows, example);
  return h("div", { class: "report" },
    h("div", { class: "summary" },
      h("h2", { tabindex: "-1", "data-focus": "" }, headline(rows)),
      h("p", {}, `Attempt ${n}: ${ids.length - wrongNow} of ${ids.length} right. A normal quiz would list ${count(wrongNow, "weak spot", "weak spots")} and forget attempt ${n - 1}.`),
      nextLine(next)),
    register(attemptCols(n, example), "Question and what Recall says", [full, short]),
    h("div", { class: "report-end" }, nextLine(next), actions));
}

// ------------------------------------------------------------------ quiz app
function renderQuiz(moved = false) {
  const root = $("#quiz-app");
  root.replaceChildren();
  const asking = state.dept && state.current;
  const done = state.dept && !state.current && state.sittings.length;
  $("#try").classList.toggle("start", !asking && !done);
  if (asking) root.append(askQuestion());
  else if (done && state.sittings.length === 1) root.append(reportOne());
  else if (done) {
    root.append(laterReport(state.dept, state.sittings, {
      actions: h("div", { class: "actions" },
        h("button", { class: "btn", onclick: sitAgain }, state.sittings.length === 2 ? "Try a third time" : "Try again"),
        resetButton()),
    }));
  } else root.append(chooser());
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
    h("h3", {}, "Or try it yourself"),
    h("p", {}, "Answer, then answer the same questions again. Repeat a mistake and see what happens."),
    h("div", { class: "actions sizes", role: "group", "aria-label": "Quiz length" }, size("short", "3 questions"), size("full", "20 questions")),
    h("div", { class: "actions" },
      h("button", { class: "btn", onclick: pick("robotics") }, "Start Robotics quiz"),
      h("button", { class: "btn", onclick: pick("computer_science") }, "Start Computer science quiz")),
    h("p", { class: "note" }, "No account. Your answers stay in this browser."));
}

// a later attempt has the same questions in the same order, so a mistake can be repeated
function newSitting(dept) {
  const order = state.sittings.length ? Object.keys(state.sittings[0]) : questionsFor(dept, state.size).map((q) => q.id);
  return { order, answers: {}, i: 0 };
}

const sitAgain = () => { state.current = newSitting(state.dept); save(); renderQuiz(true); };
function resetButton(small = false) {
  return h("button", {
    class: "btn" + (small ? " small" : ""),
    onclick: () => {
      const answered = state.sittings.length || Object.keys(state.current?.answers || {}).length;
      if (answered && !confirm("Start over? This erases your answers.")) return;
      forget(); Object.assign(state, { dept: null, sittings: [], current: null }); renderQuiz(); scrollTo(0, 0);
    },
  }, "Start over");
}

// the answers so far, beside the question on wide screens
function page(cur) {
  const n = state.sittings.length + 1;
  const table = h("table", {}, h("tr", {}, h("th", {}, "Question"),
    Array.from({ length: n }, (_, i) => h("th", { class: "col" }, `Attempt ${i + 1}`))));
  cur.order.forEach((id, i) => {
    const at = i === cur.i;
    table.append(h("tr", { class: at ? "now" : "", "aria-current": at ? "true" : null },
      h("td", { title: qById(id).prompt }, qById(id).prompt),
      state.sittings.map(() => h("td", { class: "kept" }, "hidden")),
      h("td", { class: "answer" }, cur.answers[id] || "")));
  });
  return h("aside", { class: "page", "aria-label": "Your answers" },
    h("h3", {}, "Your answers"), table,
    n > 1 ? h("p", { class: "note" }, "Earlier answers are saved, and hidden while you answer.") : null);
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
        h("strong", {}, `Question ${cur.i + 1} of ${cur.order.length}`),
        h("span", {}, `${BANK[state.dept].label}, attempt ${n}${n > 1 ? ", three weeks later (simulated)" : ""}`)),
      n > 1 ? h("p", { class: "hint" }, "Same questions, same order. Repeat a mistake to see what Recall does.") : null,
      h("p", { class: "q-prompt", tabindex: "-1", "data-focus": "" }, q.prompt),
      opts,
      h("p", { class: "note" }, "You see what was right after the last question."),
      h("div", { class: "actions" }, resetButton(true))),
    page(cur));
}

function reportOne() {
  const answers = state.sittings[0];
  const ids = Object.keys(answers);
  const isWrong = (id) => answers[id] !== correctKey(qById(id));
  const wrong = ids.filter(isWrong);
  const rows = [...wrong, ...ids.filter((id) => !isWrong(id))].map((id) => {
    const q = qById(id), o = optionOf(q, answers[id]);
    const row = isWrong(id)
      ? finding("first", [mark(q, o.key)], { q: q.prompt, cite: `You chose ${o.key}, “${o.text}”.` })
      : entry([mark(q, o.key)], [h("p", { class: "q" }, q.prompt), h("div", { class: "tag" }, h("span", {}, "Right"))], "right");
    row.classList.add("short");
    return row;
  });
  const next = wrong.length
    ? "answer the same questions again. Repeat a mistake to see what happens."
    : "nothing is wrong yet. Start over and get one wrong on purpose.";
  const again = () => h("button", { class: "btn primary", onclick: sitAgain }, "Sit it again, three weeks later");
  return h("div", { class: "report" },
    h("div", { class: "summary" },
      h("h2", { tabindex: "-1", "data-focus": "" }, wrong.length
        ? `${count(wrong.length, "wrong answer", "wrong answers")}. Too early to tell why.`
        : `All ${ids.length} right.`),
      h("p", {}, "After one attempt, a slip and a misunderstanding look the same."),
      nextLine(next),
      h("div", { class: "actions" }, again())),
    register(attemptCols(1), "Question and what Recall says", rows),
    h("div", { class: "report-end" }, nextLine(next), h("div", { class: "actions" }, again(), resetButton())));
}

// ------------------------------------------------------------ the examples
// Attempt 1 is a real student's answers; attempt 2 is simulated.
function exampleAttempts(sim) {
  const sittings = sim?.examples?.[0]?.sittings;
  const ids = SHORT.filter((id) => id.startsWith("rb_"));
  return sittings && [0, 1].map((i) => Object.fromEntries(ids.map((id) => [id, sittings[i][id]])));
}

function renderExample(sim) {
  const attempts = exampleAttempts(sim);
  if (!attempts) { $("#example-report").textContent = "The example is not loaded."; return; }
  const rows = sortAnswers("robotics", attempts);
  const row = (kind, id) => finding(kind, attempts.map((s) => mark(qIn("robotics", id), s[id], kind === "recurring")),
    { q: qIn("robotics", id).prompt });
  $("#preview").append(
    h("h3", {}, "Example: one student, two attempts"),
    register([["Attempt 1", "real"], ["Attempt 2", "simulated"]], "What Recall says",
      [row("recurring", rows.recurring[0]), row("fixed", rows.fixed[0])]),
    h("p", { class: "after" }, "A normal quiz would show only attempt 1: two wrong marks, treated the same."));
  $("#example-report").append(
    h("p", { class: "label" }, h("span", { class: "tag-sim" }, "Example, simulated"),
      "A real student's answers to 3 of the 20 Robotics questions, then a simulated second attempt."),
    laterReport("robotics", attempts, {
      example: true,
      actions: h("div", { class: "actions" }, h("button", { class: "btn primary", onclick: () => { location.hash = "try"; } }, "Try it yourself")),
    }));
}

// ------------------------------------------------------------- class view
const DEPTS = ["robotics", "computer_science"];
const TOP = 5;
function renderClass(data) {
  const root = $("#class-view");
  if (!data) { root.append(h("p", { class: "note" }, "The class data file is not loaded.")); return; }
  const total = Object.values(data).reduce((n, d) => n + d.students, 0);
  document.querySelectorAll("[data-students]").forEach((el) => (el.textContent = total));
  root.append(h("div", { class: "switch" }, DEPTS.map((d) =>
    h("a", { href: `#class/${d}`, "data-dept-tab": d }, `${BANK[d].label} (${data[d].students} students)`))),
    h("p", { class: "key" }, "Each number is how many students picked that answer. ✓ is the right answer. Black is the most picked wrong one."));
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
      h("th", {}, "Likely misunderstanding")));
    const extra = [];
    lines.forEach(({ q, counts, top, n }, i) => {
      const tr = h("tr", {},
        h("td", { class: "qcol" }, q.prompt),
        ["A", "B", "C", "D"].map((k) => {
          const o = optionOf(q, k), c = counts[k] || 0;
          const cls = o.correct ? "" : o === top ? " top-wrong" : c ? " wrong" : " none";
          return h("td", { class: "count" + cls, "data-label": k }, String(c), o.correct ? h("small", {}, "✓ Right") : null);
        }),
        h("td", { class: "means" }, top
          ? `${n} of ${block.students} chose “${top.text}”: ${top.misconception}.`
          : "No one chose a wrong answer."));
      if (i >= TOP) { tr.hidden = true; extra.push(tr); }
      table.append(tr);
    });
    const more = h("button", {
      class: "btn more", "aria-expanded": "false",
      onclick: () => {
        const show = extra[0].hidden;
        extra.forEach((tr) => (tr.hidden = !show));
        more.setAttribute("aria-expanded", String(show));
        more.textContent = show ? `Show top ${TOP}` : `Show all ${lines.length}`;
      },
    }, `Show all ${lines.length}`);
    root.append(h("div", { "data-dept": dept }, table, more));
  }
}

// ------------------------------------------------------------- AI reports
let FACTS = null;
let SAVED = null;
const LIVE_API = window.RECALL_LIVE_API || "";
const LIVE_WAIT_MS = 20000;

function reportBody(entryData, facts, dept) {
  const r = entryData.report;
  const found = { recurring: [], changed: [], first: [], fixed: [], right: [] };
  const rows = [];
  for (const kind of ["recurring", "changed", "first", "fixed"]) {
    for (const row of r[kind] || []) {
      const item = facts[kind].find((x) => x.question_id === row.question_id);
      if (!item) continue;
      found[kind].push(item);
      // the citation comes from the stored answers, never from the model
      const trail = item.history.map((a) => `attempt ${a.sitting}: ${a.key}${a.correct ? " (right)" : ""}`).join(", ");
      const q = qIn(dept, item.question_id);
      const cited = item.cites || [];
      rows.push(finding(kind,
        item.history.map((a) => mark(q, a.key, kind === "recurring" && (cited.includes(a.sitting) || a.sitting === item.history.length))),
        { q: item.prompt, text: row.text, cite: `Simulated answers, ${trail}.`, review: kind === "recurring" ? reviewRow() : null }));
    }
  }
  return h("div", { class: "report" }, h("h4", {}, headline(found)),
    nextLine(r.next_step),
    register([["Attempt 1", "real"], ["Attempt 2", "simulated"], ["Attempt 3", "simulated"]], "What the model wrote, with the citation added by code", rows),
    h("div", { class: "report-end" }, nextLine(r.next_step),
      h("p", { class: "note" }, `What this can't tell: ${r.uncertainty}`)));
}

function aiReport(i, dept) {
  const facts = FACTS?.[i];
  const saved = SAVED?.reports?.[i];
  if (!facts || (!saved && !LIVE_API)) return null;
  const source = h("p", { class: "ai-source" });
  const body = h("div", { "aria-live": "polite" });
  const show = (data, label) => {
    source.textContent = `${label} Model: ${data.model}. Written about simulated answers; checked by code.`;
    body.replaceChildren(reportBody(data, facts, dept));
  };
  const showSaved = () => show(saved, `Saved AI report, made ${SAVED.generated}.`);
  if (saved) showSaved();

  const box = h("div", { class: "ai-report" },
    h("h3", {}, h("span", { class: "tag-sim" }, "Simulated"), "AI report on this student"));
  if (LIVE_API) {
    const note = h("p", { class: "ai-note", role: "status" });
    const bar = h("progress", { max: LIVE_WAIT_MS / 1000, value: 0, "aria-label": "Waiting for the new report" });
    bar.hidden = true;
    const button = h("button", {
      class: "btn primary",
      onclick: async () => {
        button.disabled = true;
        let waited = 0;
        const tell = () => {
          bar.value = waited;
          note.textContent = `Writing a new report (${waited} s). The saved one stays until it is ready.`;
        };
        bar.hidden = false;
        tell();
        const timer = setInterval(() => { waited += 1; tell(); }, 1000);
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
          note.textContent = "Done. The new report is below.";
        } catch (e) {
          const why = e.message === "limit" ? "The live button has reached its limit for now." : "The live server is asleep or unavailable.";
          if (saved) showSaved();
          note.textContent = saved ? `${why} The saved report is shown instead.` : `${why} Try again later.`;
        }
        clearInterval(timer);
        bar.hidden = true;
        button.disabled = false;
      },
    }, "Run it live");
    box.append(h("div", { class: "live" }, button, h("p", {}, "A language model writes this report again, now. It usually takes a few seconds.")), bar, note);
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
  const toReport = h("button", {
    class: "btn primary",
    onclick: () => { const el = $("[data-line]:not([hidden]) .ai-report"); el?.scrollIntoView(); },
  }, "See an AI report on one simulated student");
  root.append(
    h("p", { class: "trade" }, "Recall misses some, but raises far fewer false alarms."),
    h("table", { class: "ruled headline-table" },
      h("tr", {}, h("th", {}, "Simulated third attempt"), h("th", {}, "Normal quiz"), h("th", {}, "Recall")),
      line("False alarms per student", one(mid.quiz_report.false_alarms_per_student), one(mid.recall_rule.false_alarms_per_student)),
      line("Lasting misunderstandings it catches", pct(mid.quiz_report.recall), pct(mid.recall_rule.recall)),
      line("Warnings that were correct", pct(mid.quiz_report.precision), pct(mid.recall_rule.precision))),
    h("p", { class: "honest" }, h("strong", {}, "This is a best case, not proof. "), "The simulated students repeat mistakes much as Recall expects. ",
      h("strong", {}, "No student has sat the quiz twice: "), `attempt 1 is real (${sim.students} students), the later ones are simulated.`),
    h("div", { class: "actions" }, toReport));

  if (sim.examples?.length) {
    root.append(h("h3", {}, "Four simulated students"),
      h("div", { class: "switch" }, sim.examples.map((ex, i) =>
        h("a", { href: `#sim/${i + 1}`, "data-line-tab": String(i + 1) }, `${i + 1}. ${BANK[ex.department].label}`))));
    sim.examples.forEach((ex, i) => {
      const box = h("div", { "data-line": i + 1 }, aiReport(i, ex.department),
        h("details", {}, h("summary", {}, "Show details: this student's answers"), timeline(ex)));
      root.append(box);
    });
  }

  const heads = ["Lasting misunderstandings, of wrong answers", "Fixed between attempts", "Normal quiz: warnings that were correct", "Recall: warnings that were correct", "Recall: lasting misunderstandings caught", "False alarms per student, quiz vs Recall"];
  const table = h("table", { class: "ruled settings stack" }, h("tr", { class: "cols" }, heads.map((t) => h("th", {}, t))));
  for (const r of sim.results) {
    const cells = [pct(r.hold), pct(r.repair), pct(r.quiz_report.precision), pct(r.recall_rule.precision), pct(r.recall_rule.recall),
      `${one(r.quiz_report.false_alarms_per_student)} vs ${one(r.recall_rule.false_alarms_per_student)}`];
    table.append(h("tr", {}, cells.map((c, i) => h("td", { "data-label": heads[i] }, c))));
  }
  root.append(h("details", {}, h("summary", {}, "Show details: method and every setting"),
    h("p", {}, `The table above is the middle setting: ${pct(mid.hold)} of real wrong answers are lasting misunderstandings, and ${pct(mid.repair)} are fixed between attempts. Attempts are three weeks apart. A normal quiz warns about every wrong answer. Recall warns only if an earlier attempt has the same wrong answer.`),
    h("h3", {}, "Every setting we tried, simulated"), table,
    h("p", { class: "note" }, `${sim.seeds} random runs per setting. Nobody knows the true share of lasting misunderstandings for these students, so we report a range.`),
    h("h3", {}, "What the simulation assumes"),
    h("ul", { class: "assume" },
      h("li", {}, `A lasting misunderstanding gives the same wrong answer again ${Math.round(sim.same_option_if_held * 100)}% of the time.`),
      h("li", {}, "Slips happen at random, at each student's own rate from their real attempt."),
      h("li", {}, "Students don't pick up new misunderstandings between attempts, and they see the same questions again."),
      h("li", {}, "The next step is the real test: a class taking the quiz two or three times over a term, with the teacher's own judgement as the answer key."))));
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
        verdict("Normal quiz", ex.quiz_flags.includes(id) ? "warns" : "no warning"),
        verdict("Recall", flagged ? "same mistake again" : "no warning", flagged),
        verdict("Lasting misunderstanding in the simulation", ex.held_at_end.includes(id) ? "yes" : "no")),
    ], "finding");
  });
  return h("div", { class: "timeline" },
    h("p", { class: "say" }, "Every question this student got wrong at least once, with the warnings at attempt 3."),
    register([["Attempt 1", "real"], ["Attempt 2", "simulated"], ["Attempt 3", "simulated"]], "Question and warnings", rows),
    h("p", { class: "sum" },
      `At attempt 3 a normal quiz gives ${count(ex.quiz_flags.length, "warning", "warnings")}. Recall gives ${flags.length}` +
      (flags.length ? ", each citing the earlier attempt with the same answer." : ".") +
      ` Lasting misunderstandings left in this simulation: ${ex.held_at_end.length}.`));
}

// ------------------------------------------------------------------ views
const VIEWS = ["try", "example", "class", "sim", "how"];
function route() {
  const [name, sub] = location.hash.slice(1).split("/");
  const view = VIEWS.includes(name) ? name : "try";
  document.querySelectorAll("[data-view]").forEach((el) => (el.hidden = el.dataset.view !== view));
  const current = (sel, attr, value) => document.querySelectorAll(sel).forEach((el) => {
    if (el.getAttribute(attr) === value) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
  current("[data-tab]", "data-tab", view === "example" ? "try" : view);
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
  const sim = await getJSON("data/sim.json");
  renderExample(sim);
  renderSim(sim);
  route();
})();
