/** Index of the correct option after removing one, or -1 when it was the removed one. */
export function correctIndexAfterRemoval(correct: number, removed: number): number {
  if (correct === removed) return -1
  return correct > removed ? correct - 1 : correct
}
