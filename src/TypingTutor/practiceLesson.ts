import type { ExerciseZones, Lesson } from './TypingTypes'
import { lessonSentences } from './sentencePool'

/** The practice lesson's parts are as long as the parts of the regular lessons (counted in items). */
const PAIRS = 36
const WORDS = 20
const MIXED = 40

const HOME_ROW = [...'שדגכעיחלךף']
/** A drill of the home keys, in the lessons' word parts but not a word. */
const NOT_WORDS = new Set(['שדגכ'])

/** Every character of the lesson's exercise, without spaces. */
export function lessonLetters(lesson: Lesson): string {
  const z = lesson.exercise_zones
  return [z?.zone_a, z?.zone_b, z?.zone_c, lesson.exercise, ...lessonSentences(lesson)].join('').replace(/\s/g, '')
}

function shuffled<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * The words of all the lessons (their word parts, not the letter pairs) that hold a
 * target and only learned characters; those with the most targets first.
 * A word keeps its punctuation only when that is what is practised.
 */
function practiceWords(lessons: Lesson[], targets: string[], learned: Set<string>): string[] {
  const marks = targets.filter((ch) => !/[א-ת]/.test(ch))
  const words = new Set<string>()
  for (const lesson of lessons) {
    const z = lesson.exercise_zones
    const text = [z?.zone_b ?? '', z?.zone_c ?? '', ...lessonSentences(lesson)].join(' ')
    for (const item of text.split(/\s+/)) {
      const bare = item.replace(/^[^א-ת]+|[^א-ת]+$/g, '')
      if (!/^[א-ת]{2,}$/.test(bare) || NOT_WORDS.has(bare)) continue
      const word = marks.some((m) => item.includes(m)) ? item : bare
      if ([...word].every((ch) => learned.has(ch))) words.add(word)
    }
  }
  const score = (w: string) => targets.filter((t) => w.includes(t)).length
  return shuffled([...words]).filter((w) => score(w) > 0).sort((a, b) => score(b) - score(a))
}

/** Up to `count` items; a short list is repeated once, in a new order. */
function fill(items: string[], count: number): string[] {
  return [...shuffled(items), ...shuffled(items)].slice(0, count)
}

/**
 * An exercise for the given characters, built like every other lesson: letter pairs,
 * then real words, then those words mixed with more.
 */
export function buildPracticeZones(lessons: Lesson[], targets: string[], learned: Set<string>): ExerciseZones {
  // The pairs of the targets take turns, so each target gets its share.
  const home = HOME_ROW.filter((ch) => learned.has(ch))
  const partners = targets.map((t) => shuffled(home.filter((ch) => ch !== t)))
  const pairs: string[] = []
  for (let i = 0; i < home.length && pairs.length < PAIRS; i++) {
    targets.forEach((t, n) => {
      const p = partners[n][i]
      if (p) pairs.push(t + p, p + t)
    })
  }

  // Each target takes its words in turn too: a rare letter is not crowded out by a common one.
  const words = practiceWords(lessons, targets, learned)
  const queues = targets.map((t) => words.filter((w) => w.includes(t)))
  const chosen = new Set<string>()
  for (let i = 0; chosen.size < MIXED && queues.some((q) => i < q.length); i++) {
    for (const q of queues) if (i < q.length && chosen.size < MIXED) chosen.add(q[i])
  }
  const list = [...chosen]

  return {
    zone_a: fill(pairs, PAIRS).join(' '),
    zone_b: list.length ? fill(list.slice(0, WORDS), WORDS).join(' ') : null,
    zone_c: list.length ? fill(list, MIXED).join(' ') : null,
  }
}
