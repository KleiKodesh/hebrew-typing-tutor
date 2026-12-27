/**
 * Compares what was typed with the target when no mark shows a mistake (recall and
 * free lessons): a skipped or extra letter is one mistake, and does not make every
 * letter after it wrong.
 */
export interface Comparison {
  /** How much of the target the typed text covers. */
  end: number
  /** Wrong, skipped and extra characters. */
  mistakes: number
  /** The target's characters that were skipped or typed wrong. */
  missed: string[]
}

/** `whole`: what is missing at the end counts too (the user said they are done). */
export function compareTexts(typed: string, target: string, whole = false): Comparison {
  const n = typed.length, m = target.length, w = m + 1
  const cost = new Uint16Array((n + 1) * w)
  for (let j = 0; j <= m; j++) cost[j] = j
  for (let i = 1; i <= n; i++) {
    cost[i * w] = i
    for (let j = 1; j <= m; j++) {
      const at = i * w + j
      cost[at] = Math.min(
        cost[at - w - 1] + (typed[i - 1] === target[j - 1] ? 0 : 1),
        cost[at - w] + 1,
        cost[at - 1] + 1,
      )
    }
  }
  const last = n * w
  let end = m
  if (!whole) for (let j = m - 1; j >= 0; j--) if (cost[last + j] < cost[last + end]) end = j

  const missed: string[] = []
  for (let i = n, j = end; j > 0;) {
    const at = i * w + j
    const same = i > 0 && typed[i - 1] === target[j - 1]
    if (i > 0 && cost[at] === cost[at - w - 1] + (same ? 0 : 1)) {
      if (!same) missed.push(target[j - 1])
      i--; j--
    } else if (i > 0 && cost[at] === cost[at - w] + 1) i--
    else { missed.push(target[j - 1]); j-- }
  }
  return { end, mistakes: cost[last + end], missed }
}
