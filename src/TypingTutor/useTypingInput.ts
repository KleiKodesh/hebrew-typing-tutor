import { ref, watch, onUnmounted } from 'vue'
import type { Ref } from 'vue'
import type { Lesson, ExerciseMode } from './TypingTypes'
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
  currentTarget: Ref<string>,
  sessionExpired: Ref<boolean>,
  startSessionTimer: () => void,
) {
  const inputWarning = ref('')
  // Mistake log: each change counts only the characters it added (from the
  // first position that differs from the previous text), so a mistake is
  // logged once, wherever the caret was. Sync, so every change is seen.
  // Wrong-layout characters (Latin / Arabic) are stripped by onInput and
  // are not letter mistakes.
  let prevTyped = ''
  watch(typed, (v) => {
    // Free typing has no target to compare with.
    const target = exerciseMode.value === 'free' ? '' : currentTarget.value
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

  function onKeyDown(event: KeyboardEvent) {
    const target = event.target
    const keyByCode = HEBREW_KEY_BY_CODE[event.code]
    if (
      !keyByCode ||
      !(target instanceof HTMLTextAreaElement) ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.isComposing
    ) {
      heldKey.value = event.key
      return
    }

    event.preventDefault()
    const character = keyByCode[event.shiftKey ? 1 : 0]
    heldKey.value = character
    const selectionStart = target.selectionStart
    const selectionEnd = target.selectionEnd
    target.setRangeText(character, selectionStart, selectionEnd, 'end')
    target.dispatchEvent(new InputEvent('input', {
      bubbles: true,
      inputType: 'insertText',
      data: character,
    }))
  }
  function onKeyUp() { heldKey.value = '' }
  function clearHeldKey() { heldKey.value = '' }

  function onInput(e?: Event) {
    if (sessionExpired.value) return

    if (e) {
      const textarea = e.target as HTMLTextAreaElement
      if (ARABIC_CHARACTERS.test(textarea.value)) {
        const selectionStart = textarea.selectionStart
        const selectionEnd = textarea.selectionEnd
        const prefixLength = textarea.value.slice(0, selectionStart).replace(ARABIC_CHARACTERS_GLOBAL, '').length
        typed.value = textarea.value.replace(ARABIC_CHARACTERS_GLOBAL, '')
        textarea.value = typed.value
        textarea.setSelectionRange(prefixLength, prefixLength + (selectionEnd - selectionStart))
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

    if (currentLesson.value.ayin_check) {
      ayinCorrect.value = ayinC
      ayinTotal.value = ayinT
    }

    accuracy.value = typed.value.length === 0
      ? 100
      : Math.round((correct / typed.value.length) * 100)

    const elapsed = (new Date().getTime() - start.value!.getTime()) / 1000 / 60
    wpm.value = elapsed > 0 ? Math.round(typed.value.length / 5 / elapsed) : 0
    progress.value = Math.min(100, Math.round((typed.value.length / target.length) * 100))
    lastKey.value = typed.value.slice(-1)
  }

  onUnmounted(() => {
    if (inputWarningTimer) clearTimeout(inputWarningTimer)
    if (mistakeTimerId) clearTimeout(mistakeTimerId)
  })

  return {
    inputWarning,
    triggerMistake,
    onKeyDown,
    onKeyUp,
    clearHeldKey,
    onInput,
  }
}
