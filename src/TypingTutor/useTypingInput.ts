import { ref, watch, onUnmounted } from 'vue'
import type { Ref } from 'vue'
import type { Lesson, ExerciseMode } from './TypingTypes'
import type { Comparison } from './compareTexts'
import { AYIN, HEBREW_KEY_BY_CODE } from '../KeyboardDisplay/HebrewKeyboard'

const ARABIC_CHARACTERS = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/
const ARABIC_CHARACTERS_GLOBAL = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/g

export function useTypingInput(
  typed: Ref<string>,
  accuracy: Ref<number>,
  wpm: Ref<number>,
  progress: Ref<number>,
  start: Ref<Date | null>,
  lastKey: Ref<string>,
  heldKey: Ref<string>,
  mistakeKey: Ref<string>,
  weak: Ref<Record<string, number>>,
  ayinCorrect: Ref<number>,
  ayinTotal: Ref<number>,
  currentLesson: Ref<Lesson>,
  exerciseMode: Ref<ExerciseMode>,
  unmarked: Ref<boolean>,
  currentTarget: Ref<string>,
  isZoneDone: Ref<boolean>,
  comparison: Ref<Comparison | null>,
  sessionExpired: Ref<boolean>,
  startSessionTimer: () => void,
) {
  const inputWarning = ref('')
  /** Of the text typed now: characters, how many are scored, the correct ones, and the minutes up to the last. */
  const counts = { typed: 0, scored: 0, correct: 0, minutes: 0 }
  // Mistake log: each change counts only the characters it added (from the
  // first position that differs from the previous text), so a mistake is
  // logged once, wherever the caret was. Sync, so every change is seen.
  // Wrong-layout characters (Latin / Arabic) are stripped by onInput and
  // are not letter mistakes.
  let prevTyped = ''
  watch(typed, (v) => {
    // Without marks (recall, free, hidden text) the mistakes are counted when the text is done.
    const target = unmarked.value ? '' : currentTarget.value
    let p = 0
    while (p < v.length && p < prevTyped.length && v[p] === prevTyped[p]) p++
    // Common suffix too, so text after a mid-text insert is not re-counted.
    let s = 0
    while (s < v.length - p && s < prevTyped.length - p &&
      v[v.length - 1 - s] === prevTyped[prevTyped.length - 1 - s]) s++
    for (let i = p; i < v.length - s; i++) {
      const expected = target[i], actual = v[i]
      if (expected === undefined || actual === expected) continue
      if (/[a-zA-Z\u0600-\u06ff]/.test(actual)) continue
      weak.value[expected] = (weak.value[expected] ?? 0) + 1
    }
    prevTyped = v
  }, { flush: 'sync' })

  let inputWarningTimer: ReturnType<typeof setTimeout> | null = null
  function triggerInputWarning(message: string) {
    inputWarning.value = message
    if (inputWarningTimer) clearTimeout(inputWarningTimer)
    inputWarningTimer = setTimeout(() => {
      inputWarning.value = ''
      inputWarningTimer = null
    }, 1400)
  }

  let mistakeTimerId: ReturnType<typeof setTimeout> | null = null
  function triggerMistake(key: string) {
    mistakeKey.value = key
    if (mistakeTimerId) clearTimeout(mistakeTimerId)
    mistakeTimerId = setTimeout(() => {
      mistakeKey.value = ''
      mistakeTimerId = null
    }, 360)
  }

  /**
   * A key pressed anywhere on the page: letters and Backspace always work at the end
   * of the text, wherever the focus is.
   */
  function onKeyDown(event: KeyboardEvent) {
    if (event.isComposing || event.altKey || event.metaKey) return
    // The exercises have one line; on a button Enter still presses it.
    if (event.key === 'Enter' && event.target instanceof HTMLTextAreaElement) event.preventDefault()
    if (event.key === 'Backspace') {
      event.preventDefault()
      heldKey.value = event.key
      if (!typed.value || isTextDone()) return
      // Ctrl+Backspace: the last word, as in any text box.
      typed.value = event.ctrlKey ? typed.value.replace(/\S*\s*$/, '') : typed.value.slice(0, -1)
      onInput()
      return
    }
    const keyByCode = HEBREW_KEY_BY_CODE[event.code]
    if (!keyByCode || event.ctrlKey) return
    event.preventDefault()
    const character = keyByCode[event.shiftKey ? 1 : 0]
    heldKey.value = character
    if (isTextDone()) return
    typed.value += character
    onInput()
  }
  /** Between the last letter and the next part: keys pressed too fast change nothing. */
  function isTextDone() { return isZoneDone.value }
  function onKeyUp() { heldKey.value = '' }
  function clearHeldKey() { heldKey.value = '' }

  function onInput(e?: Event) {
    if (sessionExpired.value) return

    if (e) {
      const textarea = e.target as HTMLTextAreaElement
      if (ARABIC_CHARACTERS.test(textarea.value)) {
        typed.value = textarea.value.replace(ARABIC_CHARACTERS_GLOBAL, '')
        textarea.value = typed.value
        triggerInputWarning('מקלדת ערבית — עבור לעברית')
      }

      if (exerciseMode.value !== 'free') {
        const lastChar = textarea.value.slice(-1)
        if (lastChar && /[a-zA-Z]/.test(lastChar)) {
          typed.value = textarea.value.slice(0, -1)
          textarea.value = typed.value
          triggerInputWarning('הקלדה באנגלית — עבור לעברית')
          return
        }
      }
    }

    if (!start.value) {
      start.value = new Date()
      startSessionTimer()
    }

    const target = currentTarget.value
    let correct = 0, ayinC = 0, ayinT = 0

    for (let i = 0; i < typed.value.length; i++) {
      const expected = target[i], actual = typed.value[i]
      if (actual === expected) {
        correct++
        if (expected === AYIN) ayinC++
      }
      if (expected === AYIN) ayinT++
    }
    let reached = typed.value.length, scored = typed.value.length
    if (comparison.value) {
      const { end, mistakes, missed } = comparison.value
      reached = end
      scored = Math.max(typed.value.length, end)
      correct = scored - mistakes
      ayinT = target.slice(0, end).split(AYIN).length - 1
      ayinC = ayinT - missed.filter((ch) => ch === AYIN).length
    }

    if (currentLesson.value.ayin_check) {
      ayinCorrect.value = ayinC
      ayinTotal.value = ayinT
    }

    accuracy.value = scored === 0 ? 100 : Math.round((correct / scored) * 100)

    const elapsed = (new Date().getTime() - start.value!.getTime()) / 1000 / 60
    counts.typed = typed.value.length; counts.scored = scored; counts.correct = correct; counts.minutes = elapsed
    wpm.value = elapsed > 0 ? Math.round(typed.value.length / 5 / elapsed) : 0
    progress.value = Math.min(100, Math.round((reached / target.length) * 100))
    lastKey.value = typed.value.slice(-1)
  }

  onUnmounted(() => {
    if (inputWarningTimer) clearTimeout(inputWarningTimer)
    if (mistakeTimerId) clearTimeout(mistakeTimerId)
  })

  return {
    inputWarning,
    counts,
    triggerMistake,
    onKeyDown,
    onKeyUp,
    clearHeldKey,
    onInput,
  }
}
