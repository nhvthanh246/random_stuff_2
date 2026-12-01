import test from "node:test";
import assert from "node:assert/strict";
import { assignSubject, groupExams, subjectOf, subjects } from "../src/subjects.js";

test("sheet tabs and local subjects share a folder without writing to the workspace", () => {
  const data = { "subject:dược lý": "Dược lý", "exam-subject:local": "dược lý" };
  const snapshot = structuredClone(data);
  const groups = groupExams(data, [
    { id: "local", title: "Bài 1" },
    { id: "sheet-a", title: "Bài 2", sourceSubject: "  DƯỢC LÝ  " },
    { id: "sheet-b", title: "Bài 3", sourceSubject: "THNK3 " },
  ]);
  assert.deepEqual(groups.map((g) => [g.name, g.exams.length]), [["Chung", 0], ["Dược lý", 2], ["THNK3", 1]]);
  assert.deepEqual(data, snapshot);
});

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
