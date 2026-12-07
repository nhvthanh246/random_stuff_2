import "./style.css";
import { flagKey, noteKey, saveNote } from "./annotations.js";
import { importExam } from "./docx.js";
import { catalogView, mountNetwork, sizeNetwork, subjectForm } from "./catalog.js";
import { assignSubject, subjects } from "./subjects.js";
import { fetchCatalog, fetchWord, refreshInterval, savedCatalog, sourceUrl } from "./sheet.js";
import { sampleAliases } from "./grading.js";
import { cloud, createLink, currentLink, legacyOwner, openLink, Workspace } from "./sync.js";
import { studyDay, studyStreak } from "./streak.js";
import {
  startAttempt,
  attemptKey,
  elapsed,
  endPause,
  visit,
  confirmCase,
  acceptPracticePart,
  submitQuestion,
  finish,
} from "./study.js";
import {
  header,
  library,
  streakCard,
  run,
  wrong,
  esc,
  clock,
  btn,
  sampleUrl,
} from "./views.js";
const app = document.querySelector("#app"),
  dialog = document.querySelector("#dialog"),
  upload = document.querySelector("#upload");
let ws,
  sample,
  selected,
  mode = "practice",
  minutes,
  photo,
  timer,
  flashTimer;
let queue = Promise.resolve(),
  lastRoute = "";
let graphZoom = 1, dialogRoute;
let sheetEntries = savedCatalog(), sheetChecked = 0, sheetRequest, sheetIssue = "";
let openingWord, openIssue = "";
const tab = crypto.randomUUID();
function notice(message) {
  const out = document.querySelector("#flash");
  out.textContent = message;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => (out.textContent = ""), 6500);
}
function job(fn) {
  const result = queue.then(fn);
  queue = result.catch((err) => {
    console.error(err);
    notice(err.message || "Không hoàn tất được thao tác.");
  });
  return queue;
}
function route() {
  const [page, id, encodedFolder] = location.hash.slice(1).split("/");
  let folder;
  if (page === "manage" && encodedFolder) {
    try { folder = decodeURIComponent(encodedFolder); } catch { folder = undefined; }
  }
  return { page: page || "library", id, folder };
}
const exams = () => [
  sample,
  ...Object.entries(ws.data)
    .filter(([k, e]) => k.startsWith("exam:") && e.id !== sample.id)
    .map(([, e]) => e),
  ...sheetEntries.filter((entry) => !examBy(ws.data["sheet-file:" + entry.driveId])),
];
const examBy = (id) => (id === sample.id ? sample : ws.data["exam:" + id]);
const attempts = () =>
  Object.entries(ws.data)
    .filter(([k]) => k.startsWith("attempt:"))
    .map(([, v]) => v)
    .sort((a, b) => b.started - a.started);
const bank = () =>
  Object.entries(ws.data)
    .filter(([k]) => k.startsWith("wrong:"))
    .map(([, v]) => v);
const current = () => ws?.data[attemptKey(route().id)];
const selectedExam = () => examBy(selected) || sample;
const acceptedTerms = (ex) =>
  ws.data["aliases:" + ex.id] ?? (ex.builtin ? sampleAliases(ex) : {});

function refreshSheet(force = false) {
  if (sheetRequest) return sheetRequest;
  if (!force && Date.now() - sheetChecked < refreshInterval) return;
  sheetChecked = Date.now();
  const before = sheetEntries, oldIssue = sheetIssue;
  sheetRequest = fetchCatalog().then((entries) => {
    sheetEntries = entries;
    sheetIssue = "";
  }).catch(() => {
    sheetIssue = "Chưa cập nhật được danh sách từ Google Sheets.";
  }).finally(() => {
    sheetRequest = null;
    if ((oldIssue !== sheetIssue || JSON.stringify(before) !== JSON.stringify(sheetEntries)) &&
        ["library", "manage", "sheet"].includes(route().page)) draw();
  });
  return sheetRequest;
}

function sheetPage(id) {
  const entry = sheetEntries.find((e) => e.driveId === id);
  return `<div class="pagehead"><h1>${esc(entry?.title || "Đề từ Google Sheets")}</h1></div>
    <section class="card narrow"><p role="status">${esc(openIssue || "Đang mở đề Word…")}</p>
    <div class="buttons">${openIssue ? btn("Thử lại", "retry-sheet-file") : ""}${entry ? `<a class="button" href="${esc(sourceUrl(entry))}" target="_blank" rel="noreferrer">Mở tệp gốc</a>` : ""}<a href="#manage">Về quản lý đề</a></div></section>`;
}

async function openSheetFile(id) {
  openingWord?.abort();
  const controller = new AbortController();
  openingWord = controller;
  const store = ws;
  const currentView = () => !controller.signal.aborted && store === ws && location.hash === "#sheet/" + id;
  const useExam = (exam) => {
    selected = exam.id;
    minutes = exam.minutes;
    location.replace("#library/" + exam.id);
  };
  openIssue = "";
  draw();
  try {
    const previous = examBy(store.data["sheet-file:" + id]);
    if (previous) return useExam(previous);
    if (!sheetEntries.some((e) => e.driveId === id)) await refreshSheet(true);
    if (!currentView()) return;
    const entry = sheetEntries.find((e) => e.driveId === id);
    if (!entry) throw new Error(sheetIssue || "Tệp này không còn trong bảng đề.");
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]);
    const exam = await importExam(await fetchWord(entry, signal));
    if (!currentView()) return;
    exam.fileName = entry.fileName;
    await store.edit((data) => {
      const key = "exam:" + exam.id;
      if (exam.id !== sample.id && !Object.hasOwn(data, key)) {
        data[key] = exam;
        assignSubject(data, exam.id, "", entry.sourceSubject);
      }
      data["sheet-file:" + id] = exam.id;
    });
    if (ws === store) schedule();
    if (currentView()) useExam(exam);
  } catch (error) {
    if (currentView()) {
      openIssue = error.name === "TimeoutError" ? "Tải tệp quá lâu. Hãy thử lại." : error.message;
      draw();
    }
  }
}

function dialogBox(title, body, cls = "") {
  if (dialog.open) dialog.close();
  dialogRoute = location.hash;
  dialog.className = cls;
  dialog.setAttribute("aria-labelledby", "dialog-title");
  dialog.innerHTML = `<div class="dialoghead"><h2 id="dialog-title">${esc(title)}</h2>${btn("Đóng", "close")}</div>${body}`;
  dialog.showModal();
}
async function syncNow() {
  const store = ws;
  if (!store?.token) return;
  const old = store.data;
  await store.sync();
  if (ws !== store) return;
  if (JSON.stringify(old) !== JSON.stringify(store.data)) {
    if (!dialog.open && !document.activeElement?.matches("input,textarea,select")) draw();
    else refreshStreak(true);
  }
  const status = document.querySelector(".syncstatus");
  if (status) status.textContent = store.status;
  if (store.conflicts.length && !document.querySelector("#conflict-banner")) draw();
}
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(() => syncNow().catch((e) => notice(e.message)), 700);
}
async function edit(fn) {
  await ws.edit(fn);
  schedule();
}
function account() {
  const description = ws.token
    ? "Mở link trên thiết bị khác để tiếp tục với cùng đề, bài làm và chuỗi ngày học."
    : "Lấy link để lưu các đề và bài làm hiện có vào tài khoản, rồi mở lại trên thiết bị khác.";
  return `<div class="pagehead"><h1>Tài khoản</h1></div><section class="card narrow"><h2>Đồng bộ giữa các thiết bị</h2><p>${description}</p>
    <p class="syncstatus" role="status">${esc(ws.status)}</p>
    ${cloud ? `<div class="buttons">${btn("Lấy link đồng bộ", "show-link", "", "primary")}${ws.token ? btn("Đồng bộ ngay", "sync") : ""}</div>` : "<p>Cần cấu hình Supabase để bật link đồng bộ.</p>"}
    ${ws.token && hasLocalStudy ? `<div class="divider">${btn("Chép bài trên thiết bị vào tài khoản", "copy-guest")}</div>` : ""}</section>`;
}
function refreshStreak(force = false) {
  const card = document.getElementById("study-streak");
  const now = Date.now();
  if (card && (force || Number(card.dataset.day) !== studyDay(now))) {
    card.outerHTML = streakCard(studyStreak(attempts(), now));
  }
}

function draw() {
  if (!ws || !sample) return;
  const { page, id, folder } = route();
  const oldPanel = document.getElementById("navigator");
  document.querySelector("#header").innerHTML = header(page);
  const ex = selectedExam();
  let html;
  if (page === "account") html = account();
  else if (page === "sheet") html = sheetPage(id);
  else if (page === "manage") html = catalogView(ws.data, exams(), id, folder);
  else if (page === "wrong") html = wrong(bank(), exams());
  else if (page === "run") {
    const a = ws.data[attemptKey(id)],
      e = a && examBy(a.examId);
    html =
      a && e
        ? run(e, a, ws.data)
        : `<section class="card"><h2>Chưa thấy bài làm trên thiết bị này</h2><p>Kiểm tra tài khoản và trạng thái đồng bộ.</p><a href="#library">Về thư viện đề</a></section>`;
  } else {
    const history = attempts();
    html = library(
      exams(),
      ex,
      mode,
      minutes ?? ex.minutes,
      history.filter((a) => a.examId === ex.id),
      studyStreak(history),
    );
  }
  if (sheetIssue && ["library", "manage"].includes(page))
    html += `<div class="warning" role="status">${esc(sheetIssue)} ${btn("Thử lại", "refresh-sheet")}</div>`;
  if (ws.conflicts.length)
    html =
      `<div class="warning" id="conflict-banner">Hai thiết bị đã sửa cùng dữ liệu. ${btn("Xem thay đổi", "conflict")}</div>` +
      html;
  app.innerHTML = html;
  if (page === "run" && oldPanel?.dataset.attempt === id) {
    const panel = document.getElementById("navigator");
    if (panel) {
      panel.open = oldPanel.open;
      const filter = panel.querySelector(".flag-filter input");
      if (filter) filter.checked = !!oldPanel.querySelector(".flag-filter input:checked");
    }
  }
  if (page === "manage" && id === "graph") mountNetwork(graphZoom);
  document.title =
    (app.querySelector("h1,h2")?.textContent || "Thư viện đề") + " · Sổ ôn tập";
}
let hasLocalStudy = false;
async function useWorkspace(owner = "guest", token = null) {
  if (ws?.owner === owner && ws.token === token) return;
  if (dialog.open) dialog.close();
  photo = null;
  graphZoom = 1;
  ws = new Workspace(owner, token);
  await ws.load();
  selected = sample.id;
  minutes = sample.minutes;
  await ws.sync();
  if (token) {
    const guest = new Workspace();
    await guest.load();
    hasLocalStudy = Object.keys(guest.data).some((k) => !Object.hasOwn(ws.data, k));
  }
  draw();
}

async function enterLink(token, remembered) {
  try {
    if (ws?.token !== token) {
      const link = remembered?.token === token ? remembered : await openLink(token);
      await useWorkspace(link.owner, link.token);
    }
    history.replaceState(history.state, "", "#library");
    lastRoute = "";
    notice("Đã mở tài khoản từ link đồng bộ.");
  } catch (error) {
    history.replaceState(history.state, "", "#account");
    notice(error.message);
  }
}

async function showLink(button) {
  if (!ws.token) {
    button.disabled = true;
    button.textContent = "Đang lấy link…";
    try {
      const previous = ws.owner === "guest" ? await legacyOwner() : ws.owner;
      const link = await createLink(previous);
      await useWorkspace(link.owner, link.token);
    } finally {
      button.disabled = false;
      button.textContent = "Lấy link đồng bộ";
    }
  }
  const url = new URL(location.pathname, location.origin);
  url.hash = "sync/" + ws.token;
  dialogBox("Link đồng bộ", `<p>Ai có link này đều có thể xem và sửa đề, bài làm trong tài khoản. Hãy lưu link ở nơi riêng tư.</p>
    <label class="field">Link dùng lâu dài<input id="account-link" type="text" readonly spellcheck="false" value="${esc(url.href)}"></label>
    ${btn("Sao chép link", "copy-link", "", "primary")}<p id="copy-status" role="status"></p>`);
}

async function onRoute() {
  openingWord?.abort();
  openIssue = "";
  const old = lastRoute;
  lastRoute = location.hash;
  if (dialog.open && dialogRoute !== lastRoute) dialog.close();
  const oldId = old.startsWith("#run/") ? old.slice(5) : null,
    prev = ws?.data[attemptKey(oldId)];
  if (prev?.status === "active" && prev.mode !== "exam" && old !== lastRoute) {
    await edit((d) => {
      const a = d[attemptKey(oldId)];
      if (a?.status === "active") {
        a.spent[a.current] = elapsed(a, a.current);
        a.since = null;
      }
    });
  }
  if (lastRoute.startsWith("#sync/")) {
    const token = lastRoute.slice(6);
    if (ws?.token && ws.token !== token) await ws.sync();
    await enterLink(token);
    lastRoute = location.hash;
  }
  const destination = route();
  if (destination.page === "sheet") void openSheetFile(destination.id);
  if (destination.page === "library" && destination.id && examBy(destination.id)) {
    selected = destination.id;
    minutes = selectedExam().minutes;
  }
  const a = current();
  if (a?.status === "active" && (a.pause || (!a.since && a.mode !== "exam"))) {
    await edit((d) => {
      const entry = d[attemptKey(a.id)];
      if (entry.pause) endPause(entry, entry.pause.last);
      if (!entry.since) entry.since = Date.now();
    });
  }
  await checkTimers();
  draw();
  if (current()?.status === "active" && a.mode === "exam" && a.current !== a.ids[0]) {
    document.querySelector("#q-" + a.current)?.scrollIntoView({ block: "start" });
  } else window.scrollTo(0, 0);
}
async function start(ex, ids, kind) {
  const mins = Number(minutes ?? ex.minutes);
  if (
    kind === "exam" &&
    (!Number.isSafeInteger(mins) ||
      mins < 1 ||
      !Number.isSafeInteger(Date.now() + mins * 60000))
  )
    throw new Error("Nhập thời gian thi theo số phút nguyên dương.");
  const a = startAttempt(ex, ids, kind, mins, acceptedTerms(ex));
  await edit((d) => {
    d[attemptKey(a.id)] = a;
  });
  location.hash = "run/" + a.id;
}
async function updateAttempt(id, fn, paint = true) {
  const key = attemptKey(id);
  let expired = false;
  await edit((d) => {
    const a = d[key];
    if (!a) throw new Error("Chưa tìm thấy bài làm.");
    const ex = examBy(a.examId);
    if (
      a.status === "active" &&
      a.mode === "exam" &&
      !a.pause &&
      Date.now() >= a.deadline
    ) {
      finish(d, a, ex);
      expired = true;
    } else fn(d, a, ex);
  });
  if (paint || expired) draw();
}
async function checkTimers() {
  const overdue = attempts().filter(
    (a) =>
      a.status === "active" &&
      a.mode === "exam" &&
      (!a.pause || Date.now() - a.pause.last > 10000) &&
      Date.now() >= a.deadline + (a.pause ? a.pause.last - a.pause.start : 0),
  );
  if (!overdue.length) return;
  await edit((d) => {
    for (const item of overdue) {
      const a = d[attemptKey(item.id)];
      if (a.status !== "active") continue;
      if (a.pause) endPause(a, a.pause.last);
      if (a.deadline <= Date.now()) finish(d, a, examBy(a.examId));
    }
  });
  if (dialog.open && !photo && !dialog.classList.contains("question-note")) dialog.close();
  draw();
  notice("Đã nộp bài khi hết giờ.");
}
function aliases() {
  const ex = selectedExam(),
    all = acceptedTerms(ex);
  const fields = ex.questions
    .filter((q) => q.type === "fill")
    .map(
      (q) =>
        `<details class="divider"><summary>Câu ${esc(q.id)}</summary><p>${esc(q.prompt)}</p>${q.parts.map((p, i) => `<label class="field">Ô ${esc(p.label)} · ${esc(q.key[i])}<input data-alias="${esc(q.id)}/${i}" value="${esc((all[q.id + "/" + i] || []).join(" | "))}"></label>`).join("")}</details>`,
    )
    .join("");
  dialogBox(
    "Từ đồng nghĩa",
    `<p>Nhập các cách diễn đạt được chấp nhận cho mỗi ô, cách nhau bằng dấu |. Danh sách áp dụng cho bài bắt đầu sau khi lưu.</p>${fields}${btn("Lưu từ đồng nghĩa", "save-alias", "", "primary mt")}`,
  );
}
async function closePhoto() {
  const shown = photo;
  photo = null;
  if (!shown || shown.ws !== ws) return;
  await edit((d) => {
    const a = d[attemptKey(shown.id)];
    if (a?.pause?.tab === tab) endPause(a);
  });
  draw();
}
function chooseSubject(exam, importing) {
  const store = ws;
  const { page, id, folder } = route();
  const available = subjects(ws.data, sheetEntries.map((e) => e.sourceSubject));
  const suggested = importing && !examBy(exam.id) && page === "manage" && id === "folders"
    ? available.find((s) => s.id === folder)?.id : undefined;
  dialogBox(importing ? "Lưu đề vào môn" : "Chuyển đề sang môn", subjectForm(ws.data, exam, importing, suggested, available));
  const form = dialog.querySelector("#subject-form");
  const { subject, newSubject } = form.elements;
  subject.addEventListener("change", () => {
    const creating = subject.value === "";
    newSubject.closest("label").hidden = !creating;
    newSubject.disabled = !creating;
    newSubject.required = creating;
    if (creating) newSubject.focus();
  });
  newSubject.addEventListener("input", () => newSubject.setCustomValidity(""));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!subject.value && !newSubject.value.trim()) {
      newSubject.setCustomValidity("Hãy nhập tên môn.");
      newSubject.reportValidity();
      return;
    }
    const name = subject.value ? available.find((s) => s.id === subject.value).name : newSubject.value;
    const save = form.querySelector('[type="submit"]');
    if (save.disabled) return;
    save.disabled = true;
    job(async () => {
      if (ws !== store || !dialog.open || !form.isConnected) return;
      try {
        let target;
        await edit((data) => {
          if (importing && exam.id !== sample.id && !Object.hasOwn(data, "exam:" + exam.id))
            data["exam:" + exam.id] = exam;
          target = assignSubject(data, exam.id, "", name);
        });
        dialog.close();
        if (importing) {
          selected = exam.id;
          minutes = exam.minutes;
          if (page === "library" && id) history.replaceState(history.state, "", "#library/" + exam.id);
        }
        if (page === "manage" && id !== "graph") location.hash = "manage/folders/" + encodeURIComponent(target.id);
        draw();
        notice(`${importing ? "Đã lưu đề vào" : "Đã chuyển đề sang"} môn ${target.name}.`);
      } finally {
        save.disabled = false;
      }
    });
  });
}

async function click(el) {
  const action = el.dataset.action,
    qid = Number(el.dataset.q),
    ex = selectedExam(),
    a = current();
  if (action === "import") return upload.click();
  if (action === "retry-sheet-file") { void openSheetFile(route().id); return; }
  if (action === "refresh-sheet") { void refreshSheet(true); return; }
  if (action === "move-exam") {
    const exam = examBy(el.dataset.exam);
    if (exam) chooseSubject(exam, false);
    return;
  }
  if (action === "zoom-in" || action === "zoom-out") {
    graphZoom = Math.min(3, Math.max(0.5, graphZoom + (action === "zoom-in" ? 0.25 : -0.25)));
    return sizeNetwork(graphZoom);
  }
  if (action === "close") return dialog.close();
  if (action === "mode") {
    mode = el.dataset.mode;
    return draw();
  }
  if (action === "start")
    return start(
      ex,
      ex.questions.map((q) => q.id),
      mode,
    );
  if (action === "retry") {
    const e = examBy(el.dataset.exam);
    return start(
      e,
      qid
        ? [qid]
        : bank()
            .filter((w) => w.examId === e.id)
            .map((w) => w.q)
            .sort((x, y) => x - y),
      "retry",
    );
  }
  if (action === "aliases") return aliases();
  if (action === "save-alias") {
    const rows = [...dialog.querySelectorAll("[data-alias]")].map((i) => [
      i.dataset.alias,
      i.value
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean),
    ]);
    await edit((d) => {
      d["aliases:" + ex.id] = Object.fromEntries(
        rows.filter(([, values]) => values.length),
      );
    });
    dialog.close();
    return notice("Đã lưu từ đồng nghĩa.");
  }
  if (action === "sync") {
    await syncNow();
    return notice(ws.status);
  }
  if (action === "show-link") return showLink(el);
  if (action === "copy-link") {
    const input = dialog.querySelector("#account-link");
    const status = dialog.querySelector("#copy-status");
    try {
      await navigator.clipboard.writeText(input.value);
      status.textContent = "Đã sao chép link đồng bộ.";
    } catch {
      input.focus();
      input.select();
      status.textContent = "Đã chọn toàn bộ link. Bạn có thể sao chép thủ công.";
    }
    return;
  }
  if (action === "copy-guest") {
    const guest = new Workspace();
    await guest.load();
    await ws.copyFrom(guest);
    hasLocalStudy = false;
    draw();
    schedule();
    return notice("Đã chép các mục chưa có trong tài khoản.");
  }
  if (action === "conflict") {
    const names = ws.conflicts.map((k) => {
      const value = ws.data[k];
      if (/^(note|flag):/.test(k)) {
        const [kind, examId, questionId] = k.split(":");
        const exam = examBy(examId);
        const q = exam?.questions.find((q) => q.id === Number(questionId));
        return `${kind === "note" ? "Ghi chú" : "Đánh dấu"} câu ${q?.number ?? questionId} · ${exam?.title || "Đề đã nhập"}`;
      }
      return k.startsWith("attempt:")
        ? "Bài làm · " + (examBy(value?.examId)?.title || k.slice(8))
        : k.startsWith("wrong:")
          ? "Câu sai " + k.split(":").at(-1)
          : k.startsWith("aliases:")
            ? "Từ đồng nghĩa"
            : k.startsWith("exam-subject:")
              ? "Môn của đề · " + (examBy(k.slice("exam-subject:".length))?.title || "Đề đã nhập")
              : k.startsWith("subject:") ? "Tên môn · " + (value || k.slice(8)) : "Đề đã nhập";
    });
    return dialogBox(
      "Chọn bản cần giữ",
      `<p>${names.map(esc).join("<br>")}</p><p>Lựa chọn áp dụng cho các mục trên.</p><div class="buttons">${btn("Giữ bản thiết bị", "resolve-local")}${btn("Lấy bản tài khoản", "resolve-cloud")}</div>`,
    );
  }
  if (action.startsWith("resolve-")) {
    await ws.resolve(action === "resolve-cloud");
    dialog.close();
    draw();
    schedule();
    return;
  }
  if (!a) return;
  const e = examBy(a.examId);
  if (action === "question-note" || action === "question-flag") {
    const q = e?.questions.find((q) => q.id === qid);
    if (!q || !a.ids.includes(qid)) return;
    const focusButton = () => app.querySelector(`[data-action="${action}"][data-q="${qid}"]`)?.focus({ preventScroll: true });
    if (action === "question-flag") {
      const key = flagKey(e.id, qid);
      await edit((data) => {
        if (data[key] === true) delete data[key];
        else data[key] = true;
      });
      draw();
      focusButton();
      return;
    }
    const store = ws, key = noteKey(e.id, qid);
    const { noteForm, mountNoteEditor } = await import("./note-editor.js");
    if (store !== ws || current()?.id !== a.id) return;
    dialogBox("Ghi chú câu " + (q.number ?? q.id), noteForm, "question-note");
    const mounted = dialog.querySelector(".note-document");
    mountNoteEditor(dialog, q.prompt, store.data[key], async (expected, next) => {
      let result;
      await store.edit((data) => { result = saveNote(data, key, expected, next); });
      if (store === ws && result.saved) {
        schedule();
        if (dialog.open && mounted.isConnected && current()?.id === a.id) {
          dialog.close();
          draw();
          focusButton();
          notice(store.data[key] ? "Đã lưu ghi chú." : "Đã lưu. Câu này không có ghi chú.");
        }
      }
      return result;
    });
    return;
  }
  if (action === "photo") {
    const question = e.questions.find((q) => q.id === qid);
    const source = el.hasAttribute("data-case-image") ? e.cases[question.caseId] : question;
    const im = source.images[Number(el.dataset.image)];
    if (a.status === "active" && (a.mode === "exam" || !a.locked[a.current])) {
      await updateAttempt(
        a.id,
        (_, v) => {
          if (v.status === "active") {
            const now = Date.now();
            v.pause = { tab, start: now, last: now };
          }
        },
        false,
      );
      if (current()?.pause) {
        photo = { ws, id: a.id };
        draw();
      }
    }
    return dialogBox(
      im.caption || "Hình minh họa",
      `<img src="${esc(im.url)}" alt="${esc(im.caption || "Hình minh họa")}">${photo ? "<small>Đồng hồ tạm dừng khi xem hình.</small>" : ""}`,
      "photo",
    );
  }
  if (action === "go") {
    if (!a.ids.includes(qid)) return;
    if (a.mode === "exam" || a.status === "submitted") {
      const navigatorPanel = document.querySelector("#navigator");
      if (innerWidth <= 760 && navigatorPanel) navigatorPanel.open = false;
      if (a.status === "active")
        await updateAttempt(
          a.id,
          (_, v) => {
            v.current = qid;
          },
          false,
        );
      document.querySelector(".nums .active")?.classList.remove("active");
      document
        .querySelector(`.nums button[data-q="${qid}"]`)
        ?.classList.add("active");
      return document
        .querySelector("#q-" + qid)
        ?.scrollIntoView({ block: "start" });
    }
    await updateAttempt(a.id, (_, v) => visit(v, qid));
    return app.scrollIntoView();
  }
  if (action === "submit-exam")
    return dialogBox(
      "Nộp bài thi?",
      `<p>Các câu bỏ trống được tính 0 điểm và lưu vào danh sách câu sai.</p><div class="buttons">${btn("Quay lại làm bài", "close")}${btn("Nộp bài và xem kết quả", "finish", "", "primary")}</div>`,
    );
  if (action === "finish") {
    if (dialog.open) dialog.close();
    await updateAttempt(a.id, (d, v) => finish(d, v, e));
    return app.scrollIntoView();
  }
  if (action === "submit-one") {
    await updateAttempt(a.id, (d, v) => {
      if (v.status === "active")
        submitQuestion(
          d,
          v,
          e.questions.find((q) => q.id === v.current),
        );
    });
    return;
  }
  if (action === "confirm-case")
    await updateAttempt(a.id, (d, v) =>
      confirmCase(
        d,
        v,
        e.questions.find((q) => q.id === qid),
      ),
    );
}
document.addEventListener("click", (event) => {
  const el = event.target.closest("[data-action]");
  if (el) job(() => click(el));
});
dialog.addEventListener("close", () => {
  if (photo) job(closePhoto);
});
document.addEventListener("input", (event) => {
  const el = event.target;
  if (el.id === "minutes") {
    minutes = el.value;
    return;
  }
  if (!el.matches("[data-choice],[data-part],[data-mark]")) return;
  const { id } = route(),
    qid = Number(el.dataset.q),
    part = Number(el.dataset.part),
    mark = Number(el.dataset.mark),
    value = el.value;
  const choice = el.dataset.choice,
    checked = el.checked,
    single = el.type === "radio";
  job(async () => {
    await updateAttempt(
      id,
      (_, a) => {
        if (!a.ids.includes(qid)) return;
        const r = (a.answers[qid] ||= {});
        if (Number.isInteger(mark)) {
          if (!a.locked[qid] || a.results[qid]) return;
          (r.marks ||= [])[mark] = value === "true";
          return;
        }
        if (a.locked[qid] || a.status !== "active") return;
        if (a.mode === "exam") a.current = qid;
        if (choice) {
          const choices = new Set(r.choices || []);
          if (checked) choices.add(choice);
          else choices.delete(choice);
          r.choices = single ? [choice] : [...choices].sort();
        } else (r.text ||= [])[part] = value;
      },
      false,
    );
    const a = ws.data[attemptKey(id)];
    if (a.status === "submitted" && !document.querySelector(".bigscore"))
      draw();
    else
      document
        .querySelector(`.nums button[data-q="${qid}"]`)
        ?.classList.toggle(
          "filled",
          !!(
            a.locked[qid] ||
            a.answers[qid]?.choices?.length ||
            a.answers[qid]?.text?.some((t) => t?.trim())
          ),
        );
  });
});
document.addEventListener("change", (event) => {
  const el = event.target;
  if (el.matches("[data-accept-part]")) {
    const a = current();
    if (!a) return;
    const q = examBy(a.examId)?.questions.find((item) => item.id === Number(el.dataset.q));
    const part = Number(el.dataset.acceptPart), checked = el.checked;
    job(() => updateAttempt(a.id, (data, attempt) => acceptPracticePart(data, attempt, q, part, checked)));
    return;
  }
  if (event.target.id === "exam-select") {
    const entry = sheetEntries.find((e) => e.id === event.target.value);
    if (entry) { location.hash = "sheet/" + entry.driveId; return; }
    selected = event.target.value;
    minutes = selectedExam().minutes;
    if (route().id) history.replaceState(history.state, "", "#library/" + selected);
    draw();
  }
  if (event.target === upload && upload.files[0]) {
    const file = upload.files[0];
    const store = ws, from = location.hash;
    upload.value = "";
    job(async () => {
      if (!file.name.toLowerCase().endsWith(".docx"))
        throw new Error("Chọn tệp Word .docx theo mẫu.");
      const exam = await importExam(await file.arrayBuffer());
      exam.fileName = file.name;
      if (ws === store && location.hash === from) chooseSubject(exam, true);
    });
  }
});
addEventListener("hashchange", () => {
  if (ws) job(onRoute);
});
addEventListener("online", () => { schedule(); void refreshSheet(true); });
matchMedia("(max-width: 640px)").addEventListener("change", () => {
  if (route().page === "manage" && route().id === "graph") draw();
});
addEventListener("resize", () => sizeNetwork(graphZoom));
addEventListener("focus", () => schedule());
document.addEventListener("visibilitychange", () => {
  if (document.hidden && photo && dialog.open) dialog.close();
  if (!document.hidden && ws) void refreshSheet();
});
async function init() {
  const res = await fetch(sampleUrl);
  if (!res.ok) throw new Error("Không tải được đề mẫu.");
  sample = await importExam(await res.arrayBuffer());
  sample.builtin = true;
  const active = await currentLink();
  if (location.hash.startsWith("#sync/"))
    await enterLink(location.hash.slice(6), active);
  if (!ws && active) {
    await useWorkspace(active.owner, active.token);
  } else if (!ws) {
    let previous;
    try {
      previous = await legacyOwner();
      if (previous) {
        const link = await createLink(previous);
        await useWorkspace(link.owner, link.token);
      }
    } catch (error) {
      notice(error.message);
    }
    if (!ws) {
      await useWorkspace(previous || "guest");
      if (previous) ws.status = "Đã lưu trên thiết bị · Lấy link để tiếp tục đồng bộ";
    }
  }
  await onRoute();
  void refreshSheet();
  setInterval(() => { if (!document.hidden) void refreshSheet(true); }, refreshInterval);
  setInterval(() => {
    if (!document.hidden) schedule();
  }, 15000);
  let ticking = false;
  setInterval(() => {
    if (!ws || ticking) return;
    refreshStreak();
    const a = current(),
      node = document.querySelector("#clock"),
      now = Date.now();
    if (node && a)
      node.textContent = clock(
        a.mode === "exam"
          ? Math.ceil((a.deadline - (a.pause?.start ?? now)) / 1000) * 1000
          : elapsed(a, a.current),
      );
    ticking = true;
    job(async () => {
      if (photo && a?.pause?.tab === tab && now - a.pause.last >= 2400)
        await edit((d) => {
          const p = d[attemptKey(a.id)]?.pause;
          if (p?.tab === tab) p.last = Date.now();
        });
      await checkTimers();
    }).finally(() => {
      ticking = false;
    });
  }, 400);
}
queue = init().catch((err) => {
  app.innerHTML = `<section class="card"><h2>Chưa mở được thư viện</h2><p>${esc(err.message)}</p><a href="">Tải lại trang</a></section>`;
});
