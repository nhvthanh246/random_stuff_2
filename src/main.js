import "./style.css";
import { importExam } from "./docx.js";
import { sampleAliases } from "./grading.js";
import { cloud, openedLoginLink, Workspace } from "./sync.js";
import { studyDay, studyStreak } from "./streak.js";
import {
  startAttempt,
  attemptKey,
  elapsed,
  endPause,
  visit,
  confirmCase,
  submitQuestion,
  rebuildWrongList,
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
  session,
  sample,
  selected,
  mode = "practice",
  minutes,
  photo,
  timer,
  flashTimer;
let queue = Promise.resolve(),
  lastRoute = "",
  refreshing = false;
const tab = crypto.randomUUID();
function notice(message) {
  const out = document.querySelector("#flash");
  out.textContent = message;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => (out.textContent = ""), 6500);
}
function signedInMessage(user) {
  return user.email ? `Đã đăng nhập bằng ${user.email}.` : "Đã đăng nhập thành công.";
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
  const [page, id] = location.hash.slice(1).split("/");
  return { page: page || "library", id };
}
const exams = () => [
  sample,
  ...Object.entries(ws.data)
    .filter(([k, e]) => k.startsWith("exam:") && e.id !== sample.id)
    .map(([, e]) => e),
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
function dialogBox(title, body, cls = "") {
  if (dialog.open) dialog.close();
  dialog.className = cls;
  dialog.innerHTML = `<div class="dialoghead"><h2>${esc(title)}</h2>${btn("Đóng", "close")}</div>${body}`;
  dialog.showModal();
}
async function syncNow() {
  const store = ws;
  if (!store || store.owner === "guest" || refreshing) return;
  refreshing = true;
  try {
    const old = store.data;
    await store.sync();
    if (ws !== store) return;
    // Compare only when a remote change could affect the visible view.
    if (
      route().page === "account" &&
      !document.activeElement?.matches("input") &&
      !dialog.open
    )
      draw();
    else if (JSON.stringify(old) !== JSON.stringify(store.data)) {
      if (!dialog.open && !document.activeElement?.matches("input,textarea,select")) draw();
      else refreshStreak(true);
    }
    const status = document.querySelector(".syncstatus");
    if (status) status.textContent = ws.status;
    if (store.conflicts.length && !document.querySelector("#conflict-banner"))
      draw();
  } finally {
    refreshing = false;
  }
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
  const state = `<p class="syncstatus" role="status">${esc(ws.status)}</p>`;
  const login = cloud
    ? `<form id="login"><label class="field">Email<input type="email" name="email" autocomplete="email" required></label><button class="primary" type="submit">Gửi liên kết đăng nhập</button></form>`
    : "<p>Đang lưu đề và bài làm trên trình duyệt này. Quản trị viên cần cấu hình Supabase để bật đồng bộ giữa các thiết bị.</p>";
  return `<div class="pagehead"><h1>Tài khoản</h1></div><section class="card narrow"><h2>${session ? "Đồng bộ tài khoản" : "Học trên nhiều thiết bị"}</h2>${session ? `<p>${esc(session.user.email)}</p>${state}<div class="buttons">${btn("Đồng bộ ngay", "sync", "", "primary")}${btn("Đăng xuất", "logout")}</div><div class="divider">${btn("Chép bài trên thiết bị vào tài khoản", "copy-guest")}</div>` : `<p>Đăng nhập cùng email trên máy tính và điện thoại để mở lại đề, bài đang làm và câu sai.</p>${login}`}</section>`;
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
  const { page, id } = route();
  document.querySelector("#header").innerHTML = header(page);
  const ex = selectedExam();
  let html;
  if (page === "account") html = account();
  else if (page === "wrong") html = wrong(bank(), exams());
  else if (page === "run") {
    const a = ws.data[attemptKey(id)],
      e = a && examBy(a.examId);
    html =
      a && e
        ? run(e, a)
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
  if (ws.conflicts.length)
    html =
      `<div class="warning" id="conflict-banner">Hai thiết bị đã sửa cùng dữ liệu. ${btn("Xem thay đổi", "conflict")}</div>` +
      html;
  app.innerHTML = html;
  document.title =
    (app.querySelector("h1,h2")?.textContent || "Thư viện đề") + " · Sổ ôn tập";
}
async function userChanged(value) {
  const owner = value?.user.id || "guest";
  session = value;
  if (ws?.owner === owner) return;
  if (dialog.open) dialog.close();
  photo = null;
  ws = new Workspace(owner);
  await ws.load();
  selected = sample.id;
  minutes = sample.minutes;
  await ws.sync();
  draw();
}
async function onRoute() {
  const old = lastRoute;
  lastRoute = location.hash;
  if (dialog.open) dialog.close();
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
  if (dialog.open && !photo) dialog.close();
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
        `<details class="divider"><summary>Câu ${q.id}</summary><p>${esc(q.prompt)}</p>${q.parts.map((p, i) => `<label class="field">Ô ${esc(p.label)} · ${esc(q.key[i])}<input data-alias="${q.id}/${i}" value="${esc((all[q.id + "/" + i] || []).join(" | "))}"></label>`).join("")}</details>`,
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
async function click(el) {
  const action = el.dataset.action,
    qid = Number(el.dataset.q),
    ex = selectedExam(),
    a = current();
  if (action === "import") return upload.click();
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
    return draw();
  }
  if (action === "logout") {
    await syncNow();
    const pending = ws.status !== "Đã đồng bộ";
    const { error } = await cloud.auth.signOut({ scope: "local" });
    if (error) {
      const check = await cloud.auth.getSession();
      if (check.error || check.data.session)
        throw new Error("Đăng xuất chưa thành công. " + error.message);
    }
    await userChanged(null);
    const messages = ["Đã đăng xuất khỏi thiết bị này."];
    if (error) messages.push("Máy chủ chưa xác nhận việc kết thúc phiên.");
    if (pending) messages.push("Các thay đổi đang chờ đồng bộ vẫn được lưu cho tài khoản trên thiết bị này.");
    notice(messages.join(" "));
    return;
  }
  if (action === "copy-guest") {
    const guest = new Workspace();
    await guest.load();
    await edit((d) => {
      for (const [k, v] of Object.entries(guest.data))
        if (!Object.hasOwn(d, k)) d[k] = v;
      rebuildWrongList(d);
    });
    return notice("Đã chép các mục chưa có trong tài khoản.");
  }
  if (action === "conflict") {
    const names = ws.conflicts.map((k) => {
      const value = ws.data[k];
      return k.startsWith("attempt:")
        ? "Bài làm · " + (examBy(value?.examId)?.title || k.slice(8))
        : k.startsWith("wrong:")
          ? "Câu sai " + k.split(":").at(-1)
          : k.startsWith("aliases:")
            ? "Từ đồng nghĩa"
            : "Đề đã nhập";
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
  if (event.target.id === "exam-select") {
    selected = event.target.value;
    minutes = selectedExam().minutes;
    draw();
  }
  if (event.target === upload && upload.files[0]) {
    const file = upload.files[0];
    upload.value = "";
    job(async () => {
      if (!file.name.toLowerCase().endsWith(".docx"))
        throw new Error("Chọn tệp Word .docx theo mẫu.");
      const exam = await importExam(await file.arrayBuffer());
      if (exam.id !== sample.id)
        await edit((d) => {
          d["exam:" + exam.id] = exam;
        });
      selected = exam.id;
      minutes = exam.minutes;
      draw();
      notice(`Đã đọc ${exam.questions.length} câu từ đề Word.`);
    });
  }
});
document.addEventListener("submit", (event) => {
  if (event.target.id !== "login") return;
  event.preventDefault();
  const form = event.target;
  const button = form.querySelector("button[type=submit]");
  if (button.disabled) return;
  const email = new FormData(form).get("email").trim();
  button.disabled = true;
  button.textContent = "Đang gửi…";
  job(async () => {
    try {
      const { error } = await cloud.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: location.origin + "/" },
      });
      if (error?.status === 429) throw new Error("Bạn vừa yêu cầu liên kết. Hãy đợi một lát rồi gửi lại.");
      if (error) throw new Error("Chưa gửi được liên kết đăng nhập. " + error.message);
      notice(`Đã gửi liên kết đến ${email}. Mở email và bấm vào liên kết để đăng nhập.`);
    } finally {
      button.disabled = false;
      button.textContent = "Gửi liên kết đăng nhập";
    }
  });
});
addEventListener("hashchange", () => {
  if (ws) job(onRoute);
});
addEventListener("online", () => schedule());
addEventListener("focus", () => schedule());
document.addEventListener("visibilitychange", () => {
  if (document.hidden && photo && dialog.open) dialog.close();
});
async function init() {
  const res = await fetch(sampleUrl);
  if (!res.ok) throw new Error("Không tải được đề mẫu.");
  sample = await importExam(await res.arrayBuffer());
  sample.builtin = true;
  const callback = cloud && openedLoginLink;
  const callbackError = callback ? (await cloud.auth.initialize()).error : null;
  const auth = cloud ? await cloud.auth.getSession() : null;
  if (auth?.error && !callback) throw auth.error;
  const value = auth?.data?.session ?? null;
  let failedLink = false;
  if (callback) {
    const url = new URL(location.href);
    const hash = new URLSearchParams(url.hash.slice(1));
    // A code left in the URL was not exchanged (e.g. a missing PKCE verifier).
    failedLink = Boolean(callbackError || auth?.error || !value || url.searchParams.has("code") || hash.has("code"));
    for (const name of ["code", "access_token", "refresh_token", "expires_in", "expires_at", "token_type", "type", "error", "error_code", "error_description"]) url.searchParams.delete(name);
    if (failedLink) url.hash = "account";
    history.replaceState(history.state, "", url);
  }
  await userChanged(value);
  await onRoute();
  if (callback) {
    if (!failedLink) notice(signedInMessage(value.user));
    else if (callbackError?.details?.code === "otp_expired")
      notice("Liên kết đăng nhập đã hết hạn hoặc đã được dùng. Hãy yêu cầu liên kết mới.");
    else notice("Đăng nhập bằng liên kết chưa thành công. Hãy yêu cầu liên kết mới trong mục Tài khoản.");
  }
  if (cloud)
    cloud.auth.onAuthStateChange((event, next) => {
      setTimeout(() => job(async () => {
        const previous = session?.user.id;
        await userChanged(next);
        if (event === "SIGNED_IN" && next && next.user.id !== previous) notice(signedInMessage(next.user));
        if (event === "SIGNED_OUT" && previous) notice("Đã đăng xuất khỏi thiết bị này.");
      }), 0);
    });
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
init().catch((err) => {
  app.innerHTML = `<section class="card"><h2>Chưa mở được thư viện</h2><p>${esc(err.message)}</p><a href="">Tải lại trang</a></section>`;
});
