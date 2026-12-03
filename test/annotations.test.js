import test from "node:test";
import assert from "node:assert/strict";
import { flagKey, noteContent, noteKey, saveNote } from "../src/annotations.js";

test("notes retain supported formatting and formulas, and ignore unrelated embeds", () => {
  const text = { insert: "Nhớ kỹ", attributes: { bold: true, italic: true, underline: true } };
  const math = { insert: { formula: "a^2+b^2" } };
  const line = { insert: "\n", attributes: { list: "ordered" } };
  assert.deepEqual(noteContent([text, math, line, { insert: { image: "other" } }]), [text, math, line]);
  assert.deepEqual(noteContent([math]), [math]);
  assert.deepEqual(noteContent([{ insert: " \n", attributes: { list: "bullet" } }]), []);
});

test("clearing or changing a note preserves other questions, exams and flags", () => {
  const key = noteKey("a", 1), marked = flagKey("a", 1);
  const note = [{ insert: "Đọc lại\n" }];
  const data = { [marked]: true, [noteKey("a", 2)]: note, [noteKey("b", 1)]: note };
  assert.deepEqual(saveNote(data, key, [], note), { saved: true });
  assert.deepEqual(saveNote(data, key, note, []), { saved: true });
  assert.deepEqual(data, { [marked]: true, [noteKey("a", 2)]: note, [noteKey("b", 1)]: note });
});

test("an editor opened before a remote edit must resolve the newer note before overwriting it", () => {
  const key = noteKey("a", 1);
  const remote = [{ insert: "bản mới" }], local = [{ insert: "bản thiết bị" }];
  const data = { [key]: remote };
  assert.deepEqual(saveNote(data, key, [], local), { changed: remote });
  assert.deepEqual(data[key], remote);
  assert.deepEqual(saveNote(data, key, remote, local), { saved: true });
  assert.deepEqual(data[key], local);
});
