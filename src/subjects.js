export const general = "chung";
const subjectKey = (id) => "subject:" + id;
const placementKey = (id) => "exam-subject:" + id;
const collator = new Intl.Collator("vi", { numeric: true });

function cleanName(name) {
  return name.normalize("NFC").trim().replace(/\s+/gu, " ");
}

export function subjects(data) {
  const list = Object.entries(data)
    .filter(([key, name]) => key.startsWith("subject:") && typeof name === "string" && name.trim())
    .map(([key, name]) => ({ id: key.slice(8), name }))
    .filter((s) => s.id !== general)
    .sort((a, b) => collator.compare(a.name, b.name));
  return [{ id: general, name: "Chung" }, ...list];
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
  const groups = subjects(data).map((s) => ({ ...s, exams: [] }));
  const byId = new Map(groups.map((s) => [s.id, s]));
  for (const exam of exams) (byId.get(subjectOf(data, exam.id)) || groups[0]).exams.push(exam);
  for (const group of groups)
    group.exams.sort((a, b) => collator.compare(a.title, b.title));
  return groups;
}
