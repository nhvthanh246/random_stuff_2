const DAY = 24 * 60 * 60 * 1000;
const VIETNAM_OFFSET = 7 * 60 * 60 * 1000;

export function studyDay(timestamp) {
  return Math.floor((timestamp + VIETNAM_OFFSET) / DAY);
}

export function hasAnswer(response) {
  return Boolean(response?.choices?.length || response?.text?.some(value => value?.trim()));
}

export function studyStreak(attempts, now = Date.now()) {
  const today = studyDay(now);
  const days = new Set();
  function count(timestamp) {
    if (!Number.isFinite(timestamp) || timestamp <= 0) return;
    const day = studyDay(timestamp);
    if (day <= today) days.add(day);
  }

  for (const attempt of attempts) {
    const answers = attempt.answers ?? {};
    if (attempt.mode === "exam") {
      if (attempt.status === "submitted" && Object.values(answers).some(hasAnswer)) {
        // A closed tab can process the timeout well after the actual deadline.
        count(Math.min(attempt.finished, attempt.deadline ?? Infinity));
      }
      continue;
    }
    for (const [id, answer] of Object.entries(answers)) {
      if (!attempt.locked?.[id] || !hasAnswer(answer)) continue;
      // Older practice records stored grading time but not submission time.
      count(answer.submittedAt ?? attempt.results?.[id]?.gradedAt);
    }
  }

  let run = 0, longest = 0, previous;
  for (const day of [...days].sort((a, b) => a - b)) {
    run = day === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  return { today, current: previous >= today - 1 ? run : 0, longest, studiedToday: days.has(today) };
}
