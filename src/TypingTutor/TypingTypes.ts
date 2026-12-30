import type { SentenceSet } from './sentencePool'

export interface ExerciseZones {
  zone_a: string | null
  zone_b: string | null
  zone_c: string | null
}

export interface Lesson {
  lesson_id?: string
  title: string
  text: string
  exercise?: string
  phase_label?: string
  salthouse_target?: string
  exercise_mode?: ExerciseMode
  session_guidance?: string
  exercise_zones?: ExerciseZones
  /** Not needed to finish the stage, and "next" passes over it: opened from the main menu. */
  optional?: boolean
  /** Instead of a fixed last part: how many sentences to take from each set (sentencePool.ts). */
  sentences?: Partial<Record<SentenceSet, number>>
  ayin_check?: boolean
}

export interface Stage {
  stage_id: string
  stage_title: string
  stage_subtitle?: string
  description: string
  phase_context?: string
  high_frequency_anchor_words?: string[]
  lessons: Lesson[]
}

export type ExerciseMode = 'copy' | 'recall' | 'free'
export type ZoneKey = 'zone_a' | 'zone_b' | 'zone_c'
