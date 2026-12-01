export const general = "chung";
const subjectKey = (id) => "subject:" + id;
const placementKey = (id) => "exam-subject:" + id;
const collator = new Intl.Collator("vi", { numeric: true });

function cleanName(name) {
  return name.normalize("NFC").trim().replace(/\s+/gu, " ");
}

export function subjects(data, sourceNames = []) {
  const list = Object.entries(data)
    .filter(([key, name]) => key.startsWith("subject:") && typeof name === "string" && name.trim())
    .map(([key, name]) => ({ id: key.slice(8), name }))
    .filter((s) => s.id !== general);
  const byId = new Map(list.map((s) => [s.id, s]));
  for (const source of sourceNames) {
    if (!source) continue;
    const name = cleanName(source), id = name.toLocaleLowerCase("vi");
    if (id && id !== general && !byId.has(id)) byId.set(id, { id, name });
  }
  return [{ id: general, name: "Chung" }, ...[...byId.values()].sort((a, b) => collator.compare(a.name, b.name))];
}

export function subjectOf(data, examId) {
  const id = data[placementKey(examId)];
  return typeof id === "string" && Object.hasOwn(data, subjectKey(id)) ? id : general;
}

export function assignSubject(data, examId, existingId, newName = "") {
  let id = existingId;
  if (!id) {
    const name = cleanName(newName);
    if (!name) throw new Error("Hãy nhập tên môn.");
    id = name.toLocaleLowerCase("vi");
    if (id !== general && !Object.hasOwn(data, subjectKey(id))) data[subjectKey(id)] = name;
  } else if (id !== general && !Object.hasOwn(data, subjectKey(id))) {
    throw new Error("Môn này không còn trong tài khoản. Hãy chọn lại môn.");
  }
  if (id === general) delete data[placementKey(examId)];
  else data[placementKey(examId)] = id;
  return { id, name: id === general ? "Chung" : data[subjectKey(id)] };
}

export function groupExams(data, exams) {
  const groups = subjects(data, exams.map((e) => e.sourceSubject)).map((s) => ({ ...s, exams: [] }));
  const byId = new Map(groups.map((s) => [s.id, s]));
  for (const exam of exams) {
    const name = exam.sourceSubject && cleanName(exam.sourceSubject);
    const id = name ? name.toLocaleLowerCase("vi") : subjectOf(data, exam.id);
    (byId.get(id) || groups[0]).exams.push(exam);
  }
  for (const group of groups)
    group.exams.sort((a, b) => collator.compare(a.title, b.title));
  return groups;
}
