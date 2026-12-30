import sentenceSets from './sentences.json'
import type { Lesson } from './TypingTypes'

/** Everyday sentences by the punctuation they practise; a lesson says how many it takes of each. */
export type SentenceSet = keyof typeof sentenceSets

/** Every sentence the lesson may show. */
export function lessonSentences(lesson: Lesson): string[] {
  return Object.keys(lesson.sentences ?? {}).flatMap((set) => sentenceSets[set as SentenceSet])
}

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

/** The set's sentences not shown yet to this user; when too few are left, the whole set starts again. */
function takeUnseen(set: SentenceSet, count: number, storageKey: string): string[] {
  const all: string[] = sentenceSets[set]
  let seen: number[] = []
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (Array.isArray(saved)) seen = saved
  } catch { /* a damaged list: start again */ }
  const seenNow = new Set(seen)
  const unseen = shuffle([...all.keys()].filter((i) => !seenNow.has(i)))
  const taken = unseen.slice(0, count)
  if (taken.length < count) {
    const rest = shuffle([...all.keys()].filter((i) => !taken.includes(i)))
    taken.push(...rest.slice(0, count - taken.length))
    seen = []
  }
  localStorage.setItem(storageKey, JSON.stringify([...seen, ...taken]))
  return taken.map((i) => all[i])
}

/**
 * Typing from memory needs text the user does not know by heart: each time such a lesson
 * starts, its text is made of other sentences. Any other lesson is returned as it is.
 */
export function withFreshSentences(lesson: Lesson, userKey: (key: string) => string): Lesson {
  if (!lesson.sentences) return lesson
  const picked = Object.entries(lesson.sentences).flatMap(([set, count]) =>
    takeUnseen(set as SentenceSet, count, userKey(`sentences:${set}`)))
  return { ...lesson, exercise_zones: { zone_a: null, zone_b: null, ...lesson.exercise_zones, zone_c: shuffle(picked).join(' ') } }
}
