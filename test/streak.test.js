import assert from "node:assert/strict";
import test from "node:test";
import { studyStreak } from "../src/streak.js";
import { submitQuestion, confirmCase } from "../src/study.js";

const time = local => Date.parse(local + "+07:00");
function practice(local, mode = "practice") {
  return {
    mode,
    locked: { 1: true },
    answers: { 1: { choices: ["A"] } },
    results: { 1: { fraction: 0, gradedAt: time(local) } },
  };
}
function counts(history, local) {
  const { current, longest, studiedToday } = studyStreak(history, time(local));
  return [current, longest, studiedToday];
}

test("days cross at Vietnamese midnight, combine across modes, and expire after a missed day", () => {
  const history = [
    practice("2026-12-31T23:59:59"),
    practice("2027-01-01T00:00:00", "retry"),
    practice("2027-01-01T12:00:00"),
  ];
  assert.deepEqual(counts(history, "2027-01-01T20:00:00"), [2, 2, true]);
  assert.deepEqual(counts(history, "2027-01-02T23:59:59"), [2, 2, false]);
  assert.deepEqual(counts(history, "2027-01-03T00:00:00"), [0, 2, false]);
  history.push(practice("2027-01-03T08:00:00"));
  assert.deepEqual(counts(history, "2027-01-03T10:00:00"), [1, 2, true]);
});

test("a draft or empty submission earns no day, including an expired blank exam", () => {
  const local = "2026-11-24T23:00:00";
  const blank = practice(local);
  blank.answers[1] = { text: [null, "  "], choices: [] };
  const draft = practice(local);
  draft.locked = {};
  const exam = { ...draft, mode: "exam", status: "active" };
  const emptyExam = { ...blank, mode: "exam", status: "submitted", finished: time(local) };
  assert.deepEqual(counts([blank, draft, exam, emptyExam], local), [0, 0, false]);
});

test("an answered exam counts once at hand-in or deadline even if reopened or graded later", () => {
  const exam = {
    ...practice("2026-11-29T07:00:00"), mode: "exam", status: "submitted",
    deadline: time("2026-11-24T23:59:59"), finished: time("2026-11-25T08:00:00"),
  };
  assert.deepEqual(counts([exam], "2026-11-25T12:00:00"), [1, 1, false]);
  exam.finished = time("2026-11-23T20:00:00");
  assert.deepEqual(counts([exam], "2026-11-25T12:00:00"), [0, 1, false]);
});

test("a case earns its day on submission, including before self-grading, and only once", () => {
  const a = {
    mode: "practice", status: "active", current: 1, locked: {}, spent: {}, results: {},
    answers: { 1: { text: ["Câu trả lời"] } }, examId: "sample",
  };
  const q = { id: 1, type: "case", parts: [{}], points: 10 };
  submitQuestion({}, a, q);
  const first = a.answers[1].submittedAt;
  assert.ok(Number.isFinite(first));
  assert.equal(studyStreak([a], first).studiedToday, true);
  submitQuestion({}, a, q);
  assert.equal(a.answers[1].submittedAt, first);
  a.answers[1].marks = [false];
  confirmCase({}, a, q);
  a.results[1].gradedAt = first + 86400000;
  const following = studyStreak([a], a.results[1].gradedAt);
  assert.equal(following.current, 1);
  assert.equal(following.studiedToday, false);
});
