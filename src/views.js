import { types, grade } from "./grading.js";
import { elapsed } from "./study.js";
import { flagKey, noteKey } from "./annotations.js";
import sampleUrl from "../sample/De_trac_nghiem_Ham_khung_28_cau.docx?url";

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fmt = (n) =>
  Number(n).toLocaleString("vi-VN", { maximumFractionDigits: 2 });
const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 60), s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
};
const art = {
  note: "M4 4h16v11l-5 5H4zM14 20v-6h6M8 9h8m-8 3h4",
  star: "m12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9z",
  book: "M3 4c4-1 7 0 9 2 2-2 5-3 9-2v15c-4-1-7 0-9 2-2-2-5-3-9-2zM12 6v15",
  wrong: "M5 3h14v18l-7-4-7 4z",
  user: "M4 21v-2a8 8 0 0116 0v2M16 7a4 4 0 11-8 0 4 4 0 018 0",
  down: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  up: "M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4",
  time: "M21 12a9 9 0 11-18 0 9 9 0 0118 0M12 7v5l3 2",
  list: "M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1",
  single: "M20 12a8 8 0 11-16 0 8 8 0 0116 0M15 12a3 3 0 11-6 0 3 3 0 016 0",
  multi: "M3 6l2 2 4-5M11 6h10M3 16l2 2 4-5M11 16h10",
  case: "M3 8h18v12H3zM8 8V4h8v4M9 13h6m-3-3v6",
  fill: "M4 20l5-1 12-12-4-4L5 15zM14 6l4 4",
  folder: "M3 7V5a1 1 0 011-1h5l2 3h9a1 1 0 011 1v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7z",
  file: "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h5",
  graph: "M8 11l7-5m-7 7 7 5M8 12a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zM20 5a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zM20 19a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z",
};
const icon = (name) =>
  `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${art[name]}"/></svg>`;
const btn = (name, action, extra = "", classes = "") =>
  `<button type="button" class="${classes}" data-action="${action}" ${extra}>${name}</button>`;
const header = (page) =>
  `<div class="bar"><a href="#library" class="brand"><img src="/book.svg" alt="">Sổ ôn tập</a><nav class="links" aria-label="Điều hướng chính">${[
    ["library", "book", "Thư viện đề"],
    ["manage", "folder", "Quản lý đề"],
    ["wrong", "wrong", "Câu sai"],
    ["account", "user", "Tài khoản"],
  ]
    .map(
      ([id, i, label]) =>
        `<a href="#${id}" ${page === id ? 'aria-current="page"' : ""}>${icon(i)}${label}</a>`,
    )
    .join("")}</nav></div>`;
export function streakCard({ today, current, longest, studiedToday }) {
  const status = studiedToday ? "Đã học hôm nay" : "Chưa học hôm nay";
  return `<section id="study-streak" class="card study-streak" data-day="${today}" aria-labelledby="streak-title">
    <div><h2 id="streak-title">Chuỗi ngày học</h2><small>${status}</small></div>
    <dl><div><dt>Hiện tại</dt><dd>${fmt(current)} ngày</dd></div><div><dt>Kỷ lục</dt><dd>${fmt(longest)} ngày</dd></div></dl>
  </section>`;
}

function library(exams, exam, mode, minutes, attempts, streak) {
  const opts = exams
    .map(
      (e) =>
        `<option value="${esc(e.id)}" ${e.id === exam.id ? "selected" : ""}>${esc(e.title)} · ${e.driveId ? esc(e.sourceSubject) : esc(e.questions.length) + " câu"}</option>`,
    )
    .join("");
  const parts = Object.entries(types)
    .map(([t, name]) => {
      const count = exam.questions.filter(
        (q) => (q.caseId ? "case" : q.type) === t,
      ).length;
      return count
        ? `<div class="part"><span class="inline">${icon(t)}${name}</span><strong>${count} câu</strong></div>`
        : "";
    })
    .join("");
  return `<div class="pagehead"><div><h1>Thư viện đề</h1><p>Chọn đề để luyện từng câu hoặc thi thử.</p></div><div class="buttons"><a class="button" download="De_mau.docx" href="${sampleUrl}">${icon("down")}Tải đề mẫu</a>${btn(icon("up") + "Nhập đề Word", "import")}</div></div>
    ${streakCard(streak)}
    <div class="grid"><div class="stack"><section class="card"><div class="titleblock">${exams.length > 1 ? `<label class="field">Chọn đề<select id="exam-select">${opts}</select></label>` : ""}<div class="meta">${exam.builtin ? "Đề mẫu" : "Đề đã nhập"}</div><h2>${esc(exam.title)}</h2><p class="stats"><span>${icon("list")}${exam.questions.length} câu</span>${exam.minutes ? `<span>${icon("time")}${esc(exam.minutes)} phút</span>` : ""}<span>${fmt(exam.points)} điểm</span></p></div>${exam.notes?.length ? `<p class="warning" role="note">${exam.notes.map(esc).join(" ")}</p>` : ""}<h3 class="sectionhead">Cấu trúc đề</h3>${parts}${exam.questions.some((q) => q.type === "fill") ? `<div class="divider">${btn("Từ đồng nghĩa được chấp nhận", "aliases")}</div>` : ""}</section>
    ${attempts.length ? `<section class="card"><h2>Bài đã bắt đầu</h2>${attempts.map((a) => `<div class="entry"><div><strong>${a.mode === "exam" ? "Luyện thi" : a.mode === "retry" ? "Ôn câu sai" : "Luyện tập"}</strong><p class="meta">${esc(new Date(a.started).toLocaleString("vi-VN"))} · ${Object.keys(a.results).length}/${esc(a.ids.length)} câu đã chấm</p></div><a class="button" href="#run/${encodeURIComponent(a.id)}">${a.status === "active" ? "Tiếp tục" : "Xem kết quả"}</a></div>`).join("")}</section>` : ""}</div>
    <aside class="card"><h2>Làm đề này</h2>${[
      ["practice", "Luyện tập", "Nộp từng câu để xem đáp án."],
      ["exam", "Luyện thi", "Làm toàn đề và xem kết quả sau khi nộp."],
    ]
      .map(
        ([m, n, d]) =>
          `<button class="mode" data-action="mode" data-mode="${m}" aria-pressed="${mode === m}"><span class="dot"></span><span><strong>${n}</strong><small>${d}</small></span></button>`,
      )
      .join("")}
    ${mode === "exam" ? `<label class="field">Thời gian thi (phút)<input id="minutes" type="number" min="1" required step="1" value="${esc(minutes)}"></label>` : ""}
    ${btn(mode === "exam" ? "Bắt đầu luyện thi" : "Bắt đầu luyện tập", "start", "", "primary wide mt")}</aside></div>`;
}
function feedback(q, a) {
  const answer = a.answers[q.id] || {},
    result = a.results[q.id];
  const correct = result?.fraction === 1,
    exam = a.mode === "exam";
  const heading = result
    ? `<p class="${correct ? "ok" : "bad"}">${correct ? "Đúng toàn bộ" : result.fraction ? "Đúng một phần" : "Chưa đúng"} · ${fmt(result.points)} điểm${exam ? "" : " luyện tập"}</p>`
    : "<p><strong>Đối chiếu từng ý với đáp án mẫu</strong></p>";
  let key;
  if (q.type === "case")
    key =
      q.parts
        .map(
          (p, i) =>
            `<div class="divider"><p><strong>Ý ${esc(p.label)}</strong> · ${esc(q.key[i])}</p>${!result && answer.text?.[i]?.trim() ? `<div class="buttons">${[true, false].map((ok) => `<label class="ans"><input type="radio" name="mark-${esc(q.id)}-${i}" data-mark="${i}" data-q="${esc(q.id)}" value="${ok}" ${answer.marks?.[i] === ok ? "checked" : ""}>${ok ? "Đúng" : "Sai"}</label>`).join("")}</div>` : `<small>${answer.marks?.[i] ? "Đúng" : answer.text?.[i]?.trim() ? "Sai" : "Bỏ trống"}</small>`}</div>`,
        )
        .join("") +
      (!result
        ? btn(
            "Xác nhận điểm ca này",
            "confirm-case",
            `data-q="${esc(q.id)}"`,
            "primary mt",
          )
        : "");
  else if (q.type === "fill") {
    const units = grade(q, answer, a.aliases).units;
    key = q.parts
      .map((p, i) => {
        const canAccept = a.mode === "practice" && !units[i] && answer.text?.[i]?.trim();
        const accepted = canAccept && answer.acceptedParts?.includes(i);
        const status = units[i] ? "Đúng" : accepted ? "Đúng (tự xác nhận)" : "Sai";
        const toggle = canAccept
          ? `<label class="ans"><input type="checkbox" data-accept-part="${i}" data-q="${esc(q.id)}" ${accepted ? "checked" : ""}> Chấp nhận đáp án tương đương cho ô ${esc(p.label)}</label>`
          : "";
        return `<p><strong>Ô ${esc(p.label)} · ${status}</strong> — ${esc(q.key[i].replaceAll("|", " / "))}</p>${toggle}`;
      })
      .join("");
  } else
    key =
      "<p>Đáp án đúng <strong>" + q.key.map(esc).join(", ") + "</strong></p>";
  return `<section class="review">${heading}${key}${q.explanation.length ? `<details class="mt"><summary>Giải thích</summary>${q.explanation.map((l) => `<p>${esc(l)}</p>`).join("")}</details>` : ""}</section>`;
}
function figures(images, q, shared = false) {
  return images
    .map(
      (im, i) =>
        `<button class="figure" data-action="photo" data-q="${esc(q.id)}" data-image="${i}" ${shared ? "data-case-image" : ""} aria-label="Phóng to hình câu ${esc(q.number ?? q.id)}"><span><img src="${esc(im.url)}" alt="${esc(im.caption || "Hình minh họa")}"><small>${esc(im.caption || "Xem hình")}</small></span></button>`,
    )
    .join("");
}
function question(q, a, caseInfo, showCase, annotations) {
  const r = a.answers[q.id] || {},
    locked = a.locked[q.id],
    dis = locked ? "disabled" : "";
  const context = caseInfo
    ? `<details ${showCase ? "open" : ""}><summary>${esc(caseInfo.title)}</summary>${caseInfo.body.map((p) => `<p>${esc(p)}</p>`).join("")}${figures(caseInfo.images, q, true)}</details>`
    : "";
  const answers = ["single", "multi"].includes(q.type)
    ? `<div class="answers">${q.choices.map((c) => `<label class="ans"><input data-q="${esc(q.id)}" data-choice="${esc(c.label)}" type="${q.type === "single" ? "radio" : "checkbox"}" name="answer-${esc(q.id)}" ${(r.choices || []).includes(c.label) ? "checked" : ""} ${dis}><span><b>${esc(c.label)}.</b> ${esc(c.text)}</span></label>`).join("")}</div>`
    : q.parts
        .map(
          (p, i) =>
            `<label class="field">${q.type === "case" ? esc(p.label + ") " + p.text) : "Ô " + esc(p.label)}${q.type === "case" ? `<textarea data-q="${esc(q.id)}" data-part="${i}" ${dis}>${esc(r.text?.[i])}</textarea>` : `<input type="text" data-q="${esc(q.id)}" data-part="${i}" value="${esc(r.text?.[i])}" ${dis}>`}</label>`,
        )
        .join("");
  const flagged = annotations[flagKey(a.examId, q.id)] === true;
  const hasNote = Boolean(annotations[noteKey(a.examId, q.id)]?.length);
  const attrs = `data-q="${esc(q.id)}"`;
  return `<article class="card q" id="q-${esc(q.id)}"><div class="question-head"><div class="meta">Câu ${esc(q.number ?? q.id)} · ${esc(types[q.type])}</div>
    <div class="question-tools">${btn(icon("note") + (hasNote ? "Xem ghi chú" : "Ghi chú"), "question-note", attrs)}${btn(icon("star") + (flagged ? "Đã đánh dấu" : "Đánh dấu"), "question-flag", `${attrs} aria-pressed="${flagged}"`)}</div></div>
    ${context}<h2>${esc(q.prompt)}</h2>${q.body.map((p) => `<p>${esc(p)}</p>`).join("")}${figures(q.images, q)}${answers}${locked ? feedback(q, a) : ""}</article>`;
}
function run(exam, a, annotations) {
  const submitted = a.status === "submitted",
    single = a.mode !== "exam" && !submitted;
  const qs = a.ids.map((id) => exam.questions.find((q) => q.id === id));
  const active = qs.find((q) => q.id === a.current);
  const graded = Object.values(a.results),
    score = graded.reduce((s, r) => s + r.points, 0);
  const complete = graded.length === qs.length;
  const flaggedCount = qs.filter((q) => annotations[flagKey(exam.id, q.id)] === true).length;
  const nav = qs
    .map((q) => {
      const r = a.answers[q.id],
        has =
          a.locked[q.id] ||
          r?.choices?.length ||
          r?.text?.some((t) => t?.trim());
      const incorrect = (submitted || a.mode !== "exam") && a.results[q.id]?.fraction < 1;
      const flagged = annotations[flagKey(exam.id, q.id)] === true;
      const status = incorrect ? ", chưa đạt đủ điểm" : has ? ", đã làm" : "";
      return btn(
        esc(q.number ?? q.id),
        "go",
        `data-q="${esc(q.id)}" aria-label="Câu ${esc(q.number ?? q.id)}${status}${flagged ? ", đã đánh dấu" : ""}"`,
        [a.current === q.id ? "active" : "", has ? "filled" : "", incorrect ? "incorrect" : "", flagged ? "flagged" : ""].join(" "),
      );
    })
    .join("");
  const cursor = a.ids.indexOf(a.current) + 1;
  const ordered = a.ids.slice(cursor).concat(a.ids.slice(0, cursor));
  const next =
    ordered.find((id) => !a.locked[id]) ?? ordered.find((id) => !a.results[id]);
  return `<div class="pagehead"><div><p class="meta">${submitted ? "Kết quả" : a.mode === "exam" ? "Luyện thi" : a.mode === "retry" ? "Ôn câu sai" : "Luyện tập"}</p><h1>${esc(exam.title)}</h1></div></div>
    <div class="grid"><div class="stack">${submitted ? `<section class="card"><h2>${complete ? "Điểm bài làm" : "Điểm tạm tính"}</h2><div class="bigscore">${fmt(score)}${a.mode === "exam" ? " / " + fmt(qs.reduce((s, q) => s + q.points, 0)) : " điểm luyện tập"}</div>${!complete ? "<p>Đối chiếu các ca lâm sàng bên dưới để hoàn tất điểm.</p>" : ""}<a href="#wrong">Ôn lại câu sai</a></section>` : ""}
    ${(single ? [active] : qs).map((q, i, list) => question(q, a, exam.cases?.[q.caseId], i === 0 || list[i - 1].caseId !== q.caseId, annotations)).join("")}
    ${single ? (!a.locked[a.current] ? btn("Nộp câu", "submit-one", "", "primary") : a.results[a.current] ? (next ? btn("Câu tiếp theo", "go", `data-q="${esc(next)}"`, "primary") : btn("Xem kết quả", "finish", "", "primary")) : "") : ""}</div>
    <aside class="card navbar">${submitted ? "" : `<div class="meta">${single ? "Thời gian làm câu" : "Thời gian còn lại"}</div><div class="clock" id="clock">${clock(single ? elapsed(a, a.current) : Math.ceil((a.deadline - (a.pause?.start ?? Date.now())) / 1000) * 1000)}</div>`}
    <details class="mt" id="navigator" data-attempt="${esc(a.id)}" ${innerWidth > 760 ? "open" : ""}><summary>Bảng chọn câu (${qs.length})</summary>
      ${flaggedCount ? `<label class="flag-filter"><input type="checkbox"> Chỉ hiện câu đã đánh dấu (${flaggedCount})</label>` : ""}<div class="nums">${nav}</div></details>
    ${!single && !submitted ? btn("Nộp bài", "submit-exam", "", "primary wide mt") : ""}</aside></div>`;
}
function wrong(bank, exams) {
  const groups = exams
    .map((e) => [e, bank.filter((w) => w.examId === e.id)])
    .filter(([, items]) => items.length);
  return `<div class="pagehead"><div><h1>Câu sai</h1><p>${bank.length} câu cần ôn lại</p></div></div><div class="stack">${
    groups.length
      ? groups
          .map(
            ([e, items]) =>
              `<section class="card"><div class="entry"><h2>${esc(e.title)}</h2>${btn("Làm lại nhóm câu", "retry", `data-exam="${esc(e.id)}"`, "primary")}</div>${items
                .sort((a, b) => a.q - b.q)
                .map((w) => {
                  const q = e.questions.find((q) => q.id === w.q);
                  return `<div class="entry"><div><strong>Câu ${esc(q?.number ?? w.q)}</strong><p>${esc(q?.prompt)}</p></div>${btn("Làm lại", "retry", `data-exam="${esc(e.id)}" data-q="${esc(w.q)}"`)}</div>`;
                })
                .join("")}</section>`,
          )
          .join("")
      : '<section class="card empty"><h2>Chưa có câu cần ôn lại</h2><p>Câu bỏ trống và câu chưa đạt đủ điểm sẽ xuất hiện ở đây sau khi chấm.</p><a class="button" href="#library">Mở thư viện đề</a></section>'
  }</div>`;
}
export { esc, fmt, clock, btn, icon, header, library, run, wrong, sampleUrl };
