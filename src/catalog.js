import { btn, esc, icon } from "./views.js";
import { groupExams, subjectOf, subjects } from "./subjects.js";
import { sourceUrl } from "./sheet.js";

const folderLink = (id) => "#manage/folders/" + encodeURIComponent(id);
const examLink = (exam) => exam.driveId ? "#sheet/" + encodeURIComponent(exam.driveId) : "#library/" + encodeURIComponent(exam.id);
const examDetail = (exam) => exam.driveId ? "Google Sheets" : exam.questions.length + " câu";

export function subjectForm(data, exam, importing, suggested, available = subjects(data)) {
  const options = available.map(({ id, name }) =>
    `<option value="${esc(id)}" ${id === (suggested ?? subjectOf(data, exam.id)) ? "selected" : ""}>${esc(name)}</option>`
  ).join("");
  return `<p class="subject-exam">${icon("file")}${esc(exam.title)}</p>
    <form id="subject-form">
      <label class="field">Môn học<select name="subject">${options}<option value="">＋ Tạo môn mới…</option></select></label>
      <label class="field" id="new-subject-field" hidden>Tên môn mới<input name="newSubject" disabled autocomplete="off"></label>
      <div class="buttons">${btn("Hủy", "close")}<button class="primary" type="submit">${importing ? "Lưu đề" : "Lưu thay đổi"}</button></div>
    </form>`;
}

function folders(groups, current) {
  if (!current)
    return `<section class="card"><h2 class="catalog-subhead">Tất cả các môn</h2><div class="subject-grid">${groups.map((s) =>
      `<a class="subject-folder" href="${esc(folderLink(s.id))}">${icon("folder")}<span><strong>${esc(s.name)}</strong><small>${s.exams.length} đề</small></span></a>`
    ).join("")}</div></section>`;
  return `<section class="card"><nav class="folder-path" aria-label="Đường dẫn thư mục"><a href="#manage/folders">Tất cả các môn</a><span aria-hidden="true">›</span><strong>${esc(current.name)}</strong></nav>
    ${current.exams.length ? `<ul class="exam-files">${current.exams.map((exam) =>
      `<li><a href="${esc(examLink(exam))}">${icon("file")}<span><strong>${esc(exam.title)}</strong><small>${examDetail(exam)}${exam.fileName ? " · " + esc(exam.fileName) : ""}</small></span></a>${exam.driveId ? `<a class="button source-file" target="_blank" rel="noreferrer" href="${esc(sourceUrl(exam))}">Mở tệp gốc</a>` : btn("Chuyển môn", "move-exam", `data-exam="${esc(exam.id)}" aria-label="Chuyển môn cho ${esc(exam.title)}"`)}</li>`
    ).join("")}</ul>` : "<p>Môn này chưa có đề. Chọn <strong>Nhập đề Word</strong> để thêm đề.</p>"}</section>`;
}

// Lay out subject hubs on either side of the library, reserving one row per
// exam so labels stay apart. On a phone the same links fit in one column.
function network(groups, compact) {
  const twoSides = !compact && groups.length > 1;
  const width = compact ? 334 : twoSides ? 960 : 580;
  const rootX = compact ? 42 : twoSides ? 480 : 72;
  const row = compact ? 64 : 69;
  const columns = twoSides ? [[], []] : [[]];
  const heights = columns.map(() => 0);
  for (const group of groups) {
    const side = twoSides && heights[1] < heights[0] ? 1 : 0;
    const size = Math.max(1, group.exams.length) * row + 32;
    columns[side].push({ group, size });
    heights[side] += size;
  }
  const height = Math.max(compact ? 225 : 270, Math.max(...heights) + 40);
  const root = { x: rootX, y: height / 2 - 14 };
  const edges = [], nodes = [];
  const edge = (a, b) => edges.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`);
  function node(kind, p, name, href, detail = "") {
    const chars = Array.from(name);
    const limit = compact ? 12 : 25;
    const label = chars.length <= limit ? name : chars.slice(0, limit - 1).join("") + "…";
    const fullName = detail ? name + " · " + detail : name;
    const contents = `<title>${esc(fullName)}</title><circle class="hit" r="22"/><circle class="dot" r="${kind === "exam" ? 7 : 11}"/><text y="29">${esc(label)}${detail ? `<tspan x="0" dy="15" class="node-detail">${esc(detail)}</tspan>` : ""}</text>`;
    const attrs = `class="network-node ${kind}" transform="translate(${p.x} ${p.y})"`;
    nodes.push(href ? `<a ${attrs} href="${esc(href)}" aria-label="${esc(fullName)}">${contents}</a>` : `<g ${attrs}>${contents}</g>`);
  }
  node("root", root, "Kho đề");
  columns.forEach((column, side) => {
    const dir = twoSides && side === 0 ? -1 : 1;
    let top = (height - heights[side]) / 2;
    const tilt = compact ? 0 : (twoSides ? dir : -1) * Math.min(45, top / 2);
    for (const { group, size } of column) {
      const hub = { x: rootX + dir * (compact ? 94 : 175), y: top + size / 2 - 14 + tilt };
      edge(root, hub);
      node("subject", hub, group.name, folderLink(group.id));
      group.exams.forEach((exam, i) => {
        const offset = i - (group.exams.length - 1) / 2;
        const leaf = { x: hub.x + dir * (compact ? 139 : 213), y: hub.y + offset * row - (group.exams.length === 1 ? tilt * 0.65 : 0) };
        edge(hub, leaf);
        node("exam", leaf, exam.title, examLink(exam), examDetail(exam));
      });
      top += size;
    }
  });
  return `<svg class="exam-network" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-label="Sơ đồ kho đề, môn học và đề thi"><g class="network-edges">${edges.join("")}</g>${nodes.join("")}</svg>`;
}

export function catalogView(data, exams, view, folder) {
  const groups = groupExams(data, exams);
  const graph = view === "graph";
  const current = groups.find((s) => s.id === folder);
  const switcher = [["folders", "folder", "Thư mục"], ["graph", "graph", "Mạng lưới"]].map(([id, glyph, name]) =>
    `<a href="#manage/${id}" ${(graph ? "graph" : "folders") === id ? 'aria-current="page"' : ""}>${icon(glyph)}${name}</a>`
  ).join("");
  return `<div class="pagehead"><div><h1>Quản lý đề</h1><p>${groups.length} môn · ${exams.length} đề</p></div>${btn(icon("up") + "Nhập đề Word", "import")}</div>
    <nav class="catalog-switch" aria-label="Cách xem kho đề">${switcher}</nav>
    ${graph ? `<section class="card network-card"><div class="network-tools"><div class="network-legend"><span>Môn học</span><span>Đề thi</span></div>
        <div class="network-zoom" role="group" aria-label="Thu phóng sơ đồ">${btn("−", "zoom-out", 'aria-label="Thu nhỏ"')}${btn("+", "zoom-in", 'aria-label="Phóng to"')}</div></div>
      <div class="network-viewport" tabindex="0" aria-label="Khung sơ đồ"><div class="network-sheet">${network(groups, matchMedia("(max-width: 640px)").matches)}</div></div></section>` : folders(groups, current)}`;
}

export function sizeNetwork(zoom) {
  const svg = document.querySelector(".exam-network");
  if (!svg) return;
  const frame = svg.closest(".network-viewport");
  const { width, height } = svg.viewBox.baseVal;
  const scale = Math.min(frame.clientWidth / width, 1.2) * zoom;
  const cx = (frame.scrollLeft + frame.clientWidth / 2) / frame.scrollWidth;
  const cy = (frame.scrollTop + frame.clientHeight / 2) / frame.scrollHeight;
  svg.style.width = width * scale + "px";
  svg.style.height = height * scale + "px";
  frame.scrollLeft = cx * frame.scrollWidth - frame.clientWidth / 2;
  frame.scrollTop = cy * frame.scrollHeight - frame.clientHeight / 2;
  document.querySelector('[data-action="zoom-out"]').disabled = zoom <= 0.5;
  document.querySelector('[data-action="zoom-in"]').disabled = zoom >= 3;
}

export function mountNetwork(zoom) {
  sizeNetwork(zoom);
  const frame = document.querySelector(".network-viewport");
  let start;
  frame.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0 || event.target.closest("a")) return;
    start = { x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop };
    frame.setPointerCapture(event.pointerId);
    frame.classList.add("dragging");
  });
  frame.addEventListener("pointermove", (event) => {
    if (!start) return;
    frame.scrollLeft = start.left + start.x - event.clientX;
    frame.scrollTop = start.top + start.y - event.clientY;
  });
  frame.addEventListener("lostpointercapture", () => {
    start = null;
    frame.classList.remove("dragging");
  });
}
