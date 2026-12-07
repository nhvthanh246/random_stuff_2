import { grade, practicePoints } from "./grading.js";
import { hasAnswer } from "./streak.js";

export const attemptKey = (id) => "attempt:" + id;
export const wrongKey = (exam, q) => "wrong:" + exam + ":" + q;

export function startAttempt(exam, ids, mode, minutes, aliases) {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    examId: exam.id,
    mode,
    ids,
    current: ids[0],
    aliases,
    started: now,
    deadline: mode === "exam" ? now + minutes * 60000 : null,
    since: now,
    spent: {},
    answers: {},
    results: {},
    locked: {},
    status: "active",
  };
}

export function elapsed(a, id, now = Date.now()) {
  const end = a.pause?.start ?? now;
  return (
    (a.spent[id] || 0) +
    (a.current === id && a.since && !a.locked[id] && a.status === "active"
      ? Math.max(0, end - a.since)
      : 0)
  );
}

export function visit(a, id) {
  a.spent[a.current] = elapsed(a, a.current);
  a.current = id;
  a.since = Date.now();
}

export function endPause(a, end = Date.now()) {
  if (!a.pause) return;
  const duration = Math.max(0, end - a.pause.start);
  if (a.deadline) a.deadline += duration;
  if (a.since) a.since += duration;
  delete a.pause;
}

function score(data, a, q, gradedAt = Date.now()) {
  const response = a.answers[q.id];
  const accepted = a.mode === "practice" ? response?.acceptedParts : undefined;
  const { fraction, points } = grade(q, response, a.aliases, accepted);
  a.results[q.id] = {
    fraction,
    gradedAt,
    points:
      a.mode === "exam" ? points : practicePoints(points, a.spent[q.id] || 0),
  };
  const key = wrongKey(a.examId, q.id);
  if (fraction === 1) delete data[key];
  else data[key] = { examId: a.examId, q: q.id };
}

export function rebuildWrongList(data) {
  // Recreate the index after merging independent attempts or choosing one
  // version of a conflicting attempt, so grades and review items agree.
  const latest = new Map();
  for (const [key, a] of Object.entries(data)) {
    if (!key.startsWith("attempt:") || !a.results) continue;
    for (const [id, result] of Object.entries(a.results)) {
      const key = wrongKey(a.examId, id);
      const timestamp = result.gradedAt ?? a.finished ?? a.started;
      const previous = latest.get(key);
      if (
        !previous ||
        timestamp > previous.timestamp ||
        (timestamp === previous.timestamp && a.id > previous.id)
      ) {
        latest.set(key, {
          timestamp,
          id: a.id,
          entry:
            result.fraction < 1 ? { examId: a.examId, q: Number(id) } : null,
        });
      }
    }
  }
  for (const k of Object.keys(data))
    if (k.startsWith("wrong:") && !latest.has(k)) delete data[k];
  for (const [key, { entry }] of latest) {
    if (entry) data[key] = entry;
    else delete data[key];
  }
}

export function submitQuestion(data, a, q) {
  if (a.locked[q.id]) return;
  if (a.mode !== "exam") {
    const now = Date.now();
    a.spent[q.id] = elapsed(a, q.id, now);
    const response = a.answers[q.id];
    if (hasAnswer(response)) response.submittedAt = now;
  }
  a.locked[q.id] = true;
  const hasText = a.answers[q.id]?.text?.some((t) => t?.trim());
  if (q.type !== "case" || !hasText) score(data, a, q);
}

export function confirmCase(data, a, q) {
  if (!a.locked[q.id] || a.results[q.id]) return;
  const response = a.answers[q.id];
  if (
    q.parts.some(
      (_, i) =>
        response.text?.[i]?.trim() && typeof response.marks?.[i] !== "boolean",
    )
  )
    throw new Error("Hãy đối chiếu từng ý đã trả lời và chọn Đúng hoặc Sai.");
  score(data, a, q);
}

export function acceptPracticePart(data, a, q, part, checked) {
  if (a.mode !== "practice" || q?.type !== "fill" || !a.locked[q.id] || !a.results[q.id]) return;
  const response = a.answers[q.id];
  if (!Number.isInteger(part) || !q.parts[part] || !response?.text?.[part]?.trim()) return;
  if (grade(q, response, a.aliases).units[part]) return;
  const accepted = new Set(response.acceptedParts);
  if (accepted.has(part) === checked) return;
  if (checked) accepted.add(part);
  else accepted.delete(part);
  response.acceptedParts = [...accepted];
  const gradedAt = a.results[q.id].gradedAt ?? a.finished ?? a.started;
  score(data, a, q, gradedAt);
  rebuildWrongList(data);
}

export function finish(data, a, exam) {
  if (a.status !== "active") return;
  endPause(a);
  for (const q of exam.questions)
    if (a.ids.includes(q.id)) submitQuestion(data, a, q);
  a.status = "submitted";
  a.finished = Date.now();
}
