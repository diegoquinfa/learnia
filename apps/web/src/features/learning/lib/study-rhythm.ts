export type StudyEvent = { kind: 'lesson' | 'quiz'; at: string }

/** The API reports this many days of activity. */
export const RHYTHM_DAYS = 84

/** Activity per local calendar day, oldest first, ending today. */
export function studyRhythm(activity: StudyEvent[], now: Date, length = RHYTHM_DAYS) {
  const days = Array.from({ length }, (_, index) => ({
    date: new Date(now.getFullYear(), now.getMonth(), now.getDate() - (length - 1 - index)),
    lessons: 0,
    quizzes: 0,
  }))
  const byDate = new Map(days.map((day) => [day.date.toDateString(), day]))
  for (const event of activity) {
    const day = byDate.get(new Date(event.at).toDateString())
    if (day) day[event.kind === 'lesson' ? 'lessons' : 'quizzes'] += 1
  }
  return {
    days,
    lessons: days.reduce((sum, day) => sum + day.lessons, 0),
    quizzes: days.reduce((sum, day) => sum + day.quizzes, 0),
    activeDays: days.filter((day) => day.lessons + day.quizzes > 0).length,
    busiest: Math.max(...days.map((day) => day.lessons + day.quizzes)),
  }
}
