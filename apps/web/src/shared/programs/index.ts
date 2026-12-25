type Groupable = { programId: string | null; position: number }

/** Programs keep the order in which their first course appears in `courses`. */
export function groupByProgram<T extends Groupable>(courses: T[]) {
  const programs = new Map<string, T[]>()
  const standalone: T[] = []
  for (const course of courses) {
    if (course.programId === null) standalone.push(course)
    else programs.set(course.programId, [...(programs.get(course.programId) ?? []), course])
  }
  return {
    programs: [...programs].map(([id, items]) => ({
      id,
      courses: items.toSorted((a, b) => a.position - b.position),
    })),
    standalone,
  }
}
