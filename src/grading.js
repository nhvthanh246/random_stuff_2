export const types = {
  single: "Chọn một đáp án",
  multi: "Chọn nhiều đáp án",
  case: "Ca lâm sàng",
  fill: "Điền từ",
};

export function normalize(text) {
  return String(text ?? "")
    .normalize("NFC")
    .toLocaleLowerCase("vi")
    .trim()
    .replace(/(\d),(?=\d)/g, "$1.")
    .replace(/\s*[-–—]\s*/g, "-")
    .replace(/\s+/g, " ");
}

export function alternatives(text) {
  return text
    .split("|")
    .flatMap((value) => {
      const match = value.trim().match(/^(.+?)\s+\(([^()]+)\)$/);
      return match ? [match[1], match[2]] : [value.trim()];
    })
    .filter(Boolean);
}

// Equivalents for the supplied template. New documents use their own key
// and any equivalents the learner enters before starting an attempt.
export function sampleAliases(exam) {
  const terms = {
    "thẳng góc": ["vuông góc"],
    "trục răng": ["trục của răng"],
    "sau cùng": ["cuối cùng"],
    quay: ["xoay"],
    "phía trên": ["ở trên"],
    "ở trên": ["phía trên"],
    "nghách lợi": ["ngách lợi"],
  };
  const result = {};
  for (const q of exam.questions.filter((q) => q.type === "fill")) {
    q.key.forEach((answer, i) => {
      const options = terms[normalize(answer)];
      if (options) result[q.id + "/" + i] = options;
    });
  }
  return result;
}

export function grade(q, response = {}, overrides = {}, acceptedParts = []) {
  const chosen = response.choices || [];
  let fraction, units;
  if (q.type === "single" || q.type === "multi") {
    const diff = [...new Set([...chosen, ...q.key])].filter(
      (k) => chosen.includes(k) !== q.key.includes(k),
    ).length;
    fraction =
      diff === 0
        ? 1
        : q.type === "multi" && chosen.length && diff === 1
          ? (q.partialPoints ?? q.points / 2) / q.points
          : 0;
  } else {
    units = q.parts.map((p, i) => {
      const answer = normalize(response.text?.[i]);
      if (!answer) return false;
      if (q.type === "case") return !!response.marks?.[i];
      if (acceptedParts.includes(i)) return true;
      const accepted = [
        ...alternatives(q.key[i]),
        ...(overrides[q.id + "/" + i] || []),
      ];
      return accepted.some((s) => normalize(s) === answer);
    });
    fraction = units.filter(Boolean).length / units.length;
  }
  return { fraction, points: fraction * q.points, units };
}

export function practicePoints(points, elapsedMs) {
  return points * (1 + 60 / (60 + Math.max(0, elapsedMs) / 1000));
}
