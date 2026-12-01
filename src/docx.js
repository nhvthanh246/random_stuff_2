import { unzipSync, strFromU8 } from "fflate";

const ns = {
  word: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  drawing: "http://schemas.openxmlformats.org/drawingml/2006/main",
  rel: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
};
const section = /^PHẦN\s+(IV|III|II|I)\s*[.:–-]/i;
const fail = (message) => {
  throw new Error(message);
};

function readRubric(keys, header) {
  const line = keys.find((p) => /^Cách chấm/i.test(p.text))?.text;
  if (!line) {
    const perQuestion = header.join(" ").match(/Thang điểm\s*:\s*mỗi câu\s+(\d+(?:[,.]\d+)?)\s*điểm/i);
    if (!perQuestion) fail("Chưa tìm thấy cách chấm hoặc thang điểm trong đề Word.");
    const points = Number(perQuestion[1].replace(",", "."));
    const partial = header.some((s) => /chỉ tính điểm khi chọn đủ và chính xác tất cả/i.test(s)) ? 0 : undefined;
    return { uniform: { points, partial, unit: "câu" } };
  }
  const weights = {};
  for (const rule of line.split(/(?=Phần\s+[IV]+\s*:)/i)) {
    const m = rule.match(
      /^Phần\s+([IV]+)\s*:\s*(\d+(?:[,.]\d+)?)\s*điểm\s*\/\s*(câu hỏi nhỏ|câu|case)/i,
    );
    if (!m) continue;
    const partial = rule.match(
      /(?:sai hoặc thiếu|thừa hoặc thiếu)\s+(?:1|một) phương án được\s*(\d+(?:[,.]\d+)?)\s*điểm/i,
    );
    weights[m[1].toUpperCase()] = {
      points: Number(m[2].replace(",", ".")),
      unit: m[3].toLowerCase(),
      partial: partial ? Number(partial[1].replace(",", ".")) : undefined,
    };
  }
  return weights;
}

function sectionType(heading) {
  if (/chọn\s+(1|một)\s+đáp án/i.test(heading)) return "single";
  if (/chọn\s+nhiều\s+đáp án/i.test(heading)) return "multi";
  if (/điền\s+(từ|vào chỗ trống)/i.test(heading)) return "fill";
  if (/(case|ca) lâm sàng/i.test(heading)) return "case";
  fail("Chưa nhận diện được dạng câu hỏi trong “" + heading + "”.");
}

function missingNumbers(start, end, numbers) {
  const gaps = [];
  let next = start;
  for (const number of numbers) {
    if (number < next || number > end) continue;
    if (number > next)
      gaps.push(number === next + 1 ? String(next) : next + "–" + (number - 1));
    next = number + 1;
  }
  if (next <= end) gaps.push(next === end ? String(next) : next + "–" + end);
  return gaps;
}

function paragraphs(buffer) {
  const files = unzipSync(new Uint8Array(buffer), {
    filter: (file) =>
      /^word\/(document\.xml|_rels\/document\.xml\.rels|media\/)/.test(
        file.name,
      ),
  });
  function xml(key) {
    if (!files[key]) fail("Tệp chưa có cấu trúc của đề Word .docx.");
    const doc = new DOMParser().parseFromString(
      strFromU8(files[key]),
      "application/xml",
    );
    if (doc.getElementsByTagName("parsererror").length)
      fail("Không đọc được nội dung XML trong tệp Word.");
    return doc;
  }
  const doc = xml("word/document.xml");
  const rels = new Map(
    Array.from(xml("word/_rels/document.xml.rels").documentElement.children)
      .filter((r) => r.getAttribute("TargetMode") !== "External")
      .map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]),
  );
  return Array.from(doc.getElementsByTagNameNS(ns.word, "p"), (p) => {
    const text = Array.from(
      p.getElementsByTagNameNS(ns.word, "t"),
      (t) => t.textContent,
    )
      .join("")
      .trim();
    const images = Array.from(
      p.getElementsByTagNameNS(ns.drawing, "blip"),
      (img) => {
        const path = new URL(
          rels.get(img.getAttributeNS(ns.rel, "embed")) || "",
          "https://document.local/word/",
        ).pathname.slice(1);
        const bytes = files[path];
        const mime = {
          jpg: "jpeg",
          jpeg: "jpeg",
          png: "png",
          gif: "gif",
          webp: "webp",
        }[path.split(".").pop().toLowerCase()];
        if (!bytes || !mime)
          fail(
            "Không đọc được hình nhúng trong đề. Hãy dùng hình JPEG, PNG, GIF hoặc WebP.",
          );
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 16384)
          binary += String.fromCharCode(
            ...bytes.subarray(offset, offset + 16384),
          );
        return {
          url: "data:image/" + mime + ";base64," + btoa(binary),
          caption: "",
        };
      },
    );
    return { text, images };
  });
}

export async function importExam(buffer) {
  const lines = paragraphs(buffer);
  const end = lines.findIndex((p) => /^ĐÁP ÁN VÀ GIẢI THÍCH/i.test(p.text));
  if (end < 0) fail("Thiếu mục “ĐÁP ÁN VÀ GIẢI THÍCH” theo mẫu.");
  const first = lines.findIndex((p) => section.test(p.text));
  if (first < 0) fail("Thiếu tiêu đề phần câu hỏi theo mẫu.");
  const header = lines
    .slice(0, first)
    .map((p) => p.text)
    .filter(Boolean);
  const keys = lines.slice(end + 1);
  const weights = readRubric(keys, header);
  const title =
    keys
      .find((p) => /^Đề(?: thi)?(?: \d+)?\s*:/i.test(p.text))
      ?.text.replace(/^Đề(?: thi)?(?: \d+)?\s*:\s*/i, "") ||
    header[1] ||
    header[0];
  const minutes = Number(
    header.join(" ").match(/Thời gian làm bài\s*:\s*(\d+)\s*phút/i)?.[1],
  );
  const byNumber = new Map();
  const cases = {};
  const ranges = [];
  let type, rubric, parent, caseGroup, q;
  for (const { text, images } of lines.slice(first, end)) {
    const heading = text.match(section);
    if (heading) {
      type = sectionType(text);
      rubric = weights[heading[1].toUpperCase()] || weights.uniform;
      const range = text.match(/\(\s*câu\s+(\d+)\s*[-–—]\s*(\d+)\s*\)/i);
      if (range)
        ranges.push({
          section: heading[1].toUpperCase(),
          start: Number(range[1]),
          end: Number(range[2]),
        });
      parent = null;
      caseGroup = null;
      q = null;
      continue;
    }
    const caseHeading = type === "case" && text.match(/^(?:CASE|CA)\s+(\d+)\s*[—–:-]\s*.+/i);
    if (caseHeading) {
      caseGroup = "case-" + caseHeading[1];
      cases[caseGroup] = { title: text, body: [], images: [...images] };
      q = null;
      continue;
    }
    const child = text.match(/^(?:Câu\s+)?(\d+\.\d+)\s*[.:]\s*(.+)/i);
    const start = child || text.match(/^Câu\s+(\d+)\s*[.:]\s*(.+)/i);
    if (start) {
      const number = start[1];
      if (byNumber.has(number)) fail("Trùng số câu " + number + ".");
      if (!(rubric?.points > 0))
        fail("Chưa đọc được điểm mỗi câu của phần chứa câu " + number + ".");
      if (child && (type !== "case" || parent?.number !== number.split(".")[0]))
        fail("Không tìm thấy tình huống lâm sàng cho câu " + number + ".");
      if (child && rubric.unit === "case")
        fail(
          "Cần ghi điểm mỗi câu hỏi nhỏ trong cách chấm cho câu " +
            number +
            ".",
        );
      q = {
        number,
        type: caseGroup && /\(chọn (?:tất cả|nhiều)/i.test(text) ? "multi" :
          child || (caseGroup && /\(chọn (?:một|1)/i.test(text)) ? "single" : type,
        prompt: start[2],
        body: [],
        images: [],
        choices: [],
        parts: [],
        key: [],
        explanation: [],
        points: rubric.points,
      };
      if (caseGroup) q.caseId = caseGroup;
      if (child) {
        cases[parent.number] ??= {
          title: parent.prompt,
          body: parent.body,
          images: parent.images,
        };
        q.caseId = parent.number;
      } else parent = type === "case" ? q : null;
      if (q.type === "multi") {
        if (!(rubric.partial >= 0 && rubric.partial <= q.points))
          fail("Chưa đọc được điểm khi sai hoặc thiếu một phương án.");
        q.partialPoints = rubric.partial;
      }
      byNumber.set(number, q);
    }
    if (!q) {
      if (caseGroup) {
        if (text) cases[caseGroup].body.push(text);
        cases[caseGroup].images.push(...images);
      }
      continue;
    }
    q.images.push(...images);
    if (start || !text || /^[—–-]+\s*HẾT/i.test(text)) continue;
    if (/^Hình\s+[A-Z]?\d+[.:]/i.test(text) && q.images.length) {
      q.images.at(-1).caption = text;
      continue;
    }
    const choice = text.match(/^([A-Z])[.)]\s*(.+)/);
    const part = text.match(/^([a-z])\)\s*(.+)/);
    if (choice && ["single", "multi"].includes(q.type))
      q.choices.push({ label: choice[1], text: choice[2] });
    else if (part && q.type === "case")
      q.parts.push({ label: part[1], text: part[2] });
    else if (!/^[. _…]+$/.test(text)) q.body.push(text);
  }
  q = null;
  for (const { text } of keys) {
    if (!text) continue;
    if (section.test(text) || /^Câu\s+\d+\s+(?:Case|Ca)\s+\d+/i.test(text)) {
      q = null;
      continue;
    }
    const start = text.match(
      /^(?:Câu\s+)?(\d+(?:\.\d+)?)\s*[.:]?\s*Đáp án(.*)$/i,
    );
    if (start) {
      q = byNumber.get(start[1]);
      if (!q) fail("Đáp án không khớp câu " + start[1] + ".");
      const key = start[2]
        .replace(/^\s*:\s*/, "")
        .replace(/\s*\(?Độ khó\s*:.*$/i, "")
        .trim();
      if (q.type === "fill") {
        const entries = [
          ...key.matchAll(/\((\d+)\)\s*(.*?)(?=\s*;?\s*\(\d+\)|$)/g),
        ];
        const blanks = [
          ...[q.prompt, ...q.body].join(" ").matchAll(/\((\d+)\)\s*(?:_{2,}|…+|\.{3,})/g),
        ];
        q.parts = blanks.map((m) => ({ label: m[1] }));
        q.key = q.parts.map((p) =>
          entries.find((m) => m[1] === p.label)?.[2].trim(),
        );
      } else if (q.type !== "case")
        q.key = key.split(/[,;\s]+/).filter(Boolean);
      continue;
    }
    if (!q) continue;
    if (q.type === "case") {
      const part = text.match(/^([a-z])\)\s*(.+)/);
      if (part) {
        const i = q.parts.findIndex((p) => p.label === part[1]);
        if (i >= 0) q.key[i] = part[2];
        continue;
      }
    }
    if (!/^Giải thích\s*:\s*$/i.test(text)) q.explanation.push(text);
  }
  const questions = [...byNumber.values()].filter(
    (q) => !Object.hasOwn(cases, q.number),
  );
  if (!questions.length) fail("Không tìm thấy câu hỏi trong đề.");
  // Attempts use integer IDs. Keep ordinary Word numbers and allocate IDs
  // above them for subquestions, retaining their printed labels (e.g. 61.10).
  let nextId =
    questions.reduce(
      (max, q) => (q.number.includes(".") ? max : Math.max(max, Number(q.number))),
      0,
    ) + 1;
  for (const item of questions) {
    item.id = item.number.includes(".") ? nextId++ : Number(item.number);
    const choice = ["single", "multi"].includes(item.type);
    const valid = choice
      ? item.choices.length >= 2 &&
        item.key.length &&
        item.key.every((k) => item.choices.some((c) => c.label === k)) &&
        (item.type !== "single" || item.key.length === 1)
      : item.parts.length && item.parts.every((p, i) => item.key[i]);
    if (!valid)
      fail(
        "Câu " +
          item.number +
          " thiếu lựa chọn, ý trả lời hoặc đáp án. Kiểm tra lại theo đề mẫu.",
      );
  }
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const id = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const points = questions.reduce((sum, q) => sum + q.points, 0);
  const notes = [];
  const numbers = [...byNumber.keys()]
    .filter((n) => !n.includes("."))
    .map(Number)
    .sort((a, b) => a - b);
  for (const range of ranges) {
    const missing = missingNumbers(range.start, range.end, numbers);
    if (missing.length)
      notes.push(
        `Phần ${range.section} ghi câu ${range.start}–${range.end}. Tệp thiếu câu ${missing.join(", ")}.`,
      );
  }
  const declared = header
    .join(" ")
    .match(/Tổng điểm\s*:\s*(\d+(?:[,.]\d+)?)\s*điểm/i);
  if (
    declared &&
    Math.abs(points - Number(declared[1].replace(",", "."))) > 0.000001
  )
    notes.push(
      `Đầu đề ghi ${declared[1]} điểm. Các câu đã nhập cộng lại được ${points.toLocaleString("vi-VN")} điểm.`,
    );
  return {
    id,
    title,
    minutes: minutes || null,
    questions,
    cases,
    points,
    notes,
  };
}
