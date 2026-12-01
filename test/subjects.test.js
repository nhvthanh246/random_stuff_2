import test from "node:test";
import assert from "node:assert/strict";
import { assignSubject, groupExams, subjectOf, subjects } from "../src/subjects.js";

test("a new workspace and legacy exams share the built-in Chung folder", () => {
  const exam = { id: "old", title: "Đề cũ" };
  const data = { "exam:old": exam, "attempt:1": { examId: "old" } };
  assert.deepEqual(groupExams(data, [exam]), [{ id: "chung", name: "Chung", exams: [exam] }]);
  assert.deepEqual(Object.keys(data), ["exam:old", "attempt:1"]);
});

test("equivalent Vietnamese names resolve to one subject across imports", () => {
  const data = {};
  const first = assignSubject(data, "a", "", "  Giải   Phẫu  ");
  const next = assignSubject(data, "b", "", "GIẢI PHẪU".normalize("NFD"));
  assert.deepEqual(first, next);
  assert.deepEqual(subjects(data).map((s) => s.name), ["Chung", "Giải Phẫu"]);
  assert.equal(subjectOf(data, "b"), first.id);
  assert.throws(() => assignSubject(data, "b", "", "   "));
  assert.equal(subjectOf(data, "b"), first.id);
});

test("moving an exam preserves its file, history and empty source folder", () => {
  const exam = { id: "one", title: "Đề 1" };
  const data = { "exam:one": exam, "attempt:1": { examId: exam.id } };
  const first = assignSubject(data, exam.id, "", "Răng / Hàm & Mặt");
  assignSubject(data, exam.id, "chung");
  const groups = groupExams(data, [exam]);
  assert.deepEqual(groups.map((s) => [s.id, s.exams.length]), [["chung", 1], [first.id, 0]]);
  assert.equal(data["exam:one"], exam);
  assert.deepEqual(data["attempt:1"], { examId: "one" });
  assert.deepEqual(assignSubject(data, "two", "", "CHUNG"), { id: "chung", name: "Chung" });
  assert.throws(() => assignSubject(data, "two", "missing"));
});
