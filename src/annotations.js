export const noteKey = (examId, questionId) => "note:" + examId + ":" + questionId;
export const flagKey = (examId, questionId) => "flag:" + examId + ":" + questionId;

// Keep only the rich-text operations supported by the question editor.
export function noteContent(ops) {
  if (!Array.isArray(ops)) return [];
  const result = [];
  let hasContent = false;
  for (const op of ops) {
    if (typeof op?.insert?.formula === "string" && op.insert.formula.trim()) {
      result.push({ insert: { formula: op.insert.formula } });
      hasContent = true;
    } else if (typeof op?.insert === "string" && op.insert) {
      const attributes = {};
      for (const key of ["bold", "italic", "underline"])
        if (op.attributes?.[key] === true) attributes[key] = true;
      if (["ordered", "bullet"].includes(op.attributes?.list)) attributes.list = op.attributes.list;
      result.push(Object.keys(attributes).length ? { insert: op.insert, attributes } : { insert: op.insert });
      if (op.insert.trim()) hasContent = true;
    }
  }
  return hasContent ? result : [];
}

export function saveNote(data, key, expected, next) {
  const current = noteContent(data[key]);
  const content = noteContent(next);
  const snapshot = JSON.stringify(current);
  if (snapshot !== JSON.stringify(expected) && snapshot !== JSON.stringify(content)) return { changed: current };
  if (content.length) data[key] = content;
  else delete data[key];
  return { saved: true };
}
