import assert from "node:assert/strict";
import test from "node:test";
import { acceptPracticePart, attemptKey, startAttempt, submitQuestion, wrongKey } from "../src/study.js";

const exam = { id: "sample" };
const q = { id: 1, type: "fill", points: 3, parts: [{}, {}, {}], key: ["A", "B", "C"] };
const wrong = wrongKey(exam.id, q.id);

function attempt(data, mode, text) {
  const a = startAttempt(exam, [q.id], mode, 30, {});
  data[attemptKey(a.id)] = a;
  a.answers[q.id] = { text };
  a.since = null;
  a.spent[q.id] = 60000;
  return a;
}

test("accepting individual equivalents updates partial and full credit and can be undone", () => {
  const data = {};
  const a = attempt(data, "practice", ["a", "another B", "another C"]);
  submitQuestion(data, a, q);
  const original = { ...a.results[q.id] };
  assert.equal(original.points, 1.5);
  acceptPracticePart(data, a, q, 1, true);
  assert.equal(a.results[q.id].points, 3);
  assert.ok(data[wrong]);
  acceptPracticePart(data, a, q, 2, true);
  assert.equal(a.results[q.id].points, 4.5);
  assert.equal(data[wrong], undefined);
  acceptPracticePart(data, a, q, 2, false);
  acceptPracticePart(data, a, q, 1, false);
  assert.deepEqual(a.results[q.id], original);
  assert.ok(data[wrong]);
});

test("manual credit is limited to submitted, answered, unmatched practice blanks", () => {
  for (const mode of ["practice", "exam", "retry"]) {
    const data = {};
    const a = attempt(data, mode, ["a", "  ", "other"]);
    acceptPracticePart(data, a, q, 2, true);
    assert.equal(a.answers[q.id].acceptedParts, undefined);
    submitQuestion(data, a, q);
    for (const i of mode === "practice" ? [0, 1, 3] : [0, 1, 2])
      acceptPracticePart(data, a, q, i, true);
    assert.equal(a.answers[q.id].acceptedParts, undefined);
    assert.equal(a.results[q.id].fraction, 1 / 3);
  }
});

test("correcting a past attempt preserves the latest attempt's review status", () => {
  const data = {};
  const old = attempt(data, "practice", ["A", "B", "other"]);
  submitQuestion(data, old, q);
  old.results[q.id].gradedAt = 1;
  old.status = "submitted";
  const recent = attempt(data, "practice", ["A", "B", "wrong"]);
  submitQuestion(data, recent, q);
  acceptPracticePart(data, old, q, 2, true);
  assert.equal(old.results[q.id].fraction, 1);
  assert.equal(old.results[q.id].gradedAt, 1);
  assert.ok(data[wrong]);
});
