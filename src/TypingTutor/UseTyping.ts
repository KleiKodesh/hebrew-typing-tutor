export type { ExerciseZones, Lesson, Stage, ExerciseMode, ZoneKey } from './TypingTypes'
export { getZoneName } from './useZoneProgress'

import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import type { Ref } from 'vue'
import type { Lesson, Stage, ExerciseMode } from './TypingTypes'
import { stages as bundledStages } from 'virtual:stages'
import { fireConfetti } from '../composables/useConfetti'
import { AYIN } from '../KeyboardDisplay/HebrewKeyboard'
import { useSessionTimer } from './useSessionTimer'
import { useZoneProgress } from './useZoneProgress'
import { useLessonNavigation } from './useLessonNavigation'
import { useTypingInput } from './useTypingInput'
import { compareTexts } from './compareTexts'
import { withFreshSentences } from './sentencePool'
import { buildPracticeZones, lessonLetters } from './practiceLesson'
import { useUserProfile } from '../composables/useUserProfile'
import { usePersistence } from '../composables/usePersistence'
import { useUiLanguage } from '../composables/useUiLanguage'

export function useTyping(initialLesson: Lesson, userName?: Ref<string>) {
  const { language } = useUiLanguage()
  // ── Core state ──────────────────────────────────────────────────────────────
  const currentLesson = ref<Lesson>(initialLesson)
  const currentStage = ref<Stage | null>(null)
  const allStages = ref<Stage[]>([])
  const typed = ref('')
  const accuracy = ref(100)
  const wpm = ref(0)
  const progress = ref(0)
  const start = ref<Date | null>(null)
  const lastKey = ref('')
  const heldKey = ref('')
  const mistakeKey = ref('')
  const weak = ref<Record<string, number>>({})
  const exerciseMode = ref<ExerciseMode>('copy')
  // The user's own choice to hide the text of copy lessons (idea and design: zevisvei, #5);
  // it stays on for this user, and "show again" shows the text until the next part.
  const hideText = ref(false)
  const hideTextPeek = ref(false)
  /** No marks show the mistakes: the text is compared as a whole. */
  const unmarked = computed(() => exerciseMode.value !== 'copy' || hideText.value)

  // ── Per-user key helpers ────────────────────────────────────────────────────
  function userPrefix(): string {
    const name = userName?.value?.trim()
    return name ? `user:${name}:` : ''
  }
  function userKey(key: string): string { return `${userPrefix()}${key}` }

  function loadHideText() { hideText.value = localStorage.getItem(userKey('hideText')) === '1' }
  loadHideText()

  // ── Persistence ────────────────────────────────────────────────────────────
  const persistence = usePersistence()

  // ── Lesson completion tracking ──────────────────────────────────────────────
  const userProfile = useUserProfile()
  const { isLessonCompleted, markLessonCompleted, resetLessonCompleted, getLessonStats } = userProfile

  // ── Completion tracking (per-stage, managed by persistence) ──────────────────
  const stageCompletions = ref<Record<string, any>>({})

  function getStageCompletion(stageId: string) {
    if (!userName?.value) return { completed: false, lessons: [] }
    if (!stageCompletions.value[stageId]) {
      stageCompletions.value[stageId] = persistence.loadStageCompletion(userName.value, stageId)
    }
    return stageCompletions.value[stageId]
  }

  function isStageCompleted(stageId: string): boolean {
    return getStageCompletion(stageId).completed ?? false
  }

  function markZoneCompleted(stageId: string, lessonId: string, zoneIndex: number) {
    const completion = getStageCompletion(stageId)
    let lessonObj = completion.lessons.find((l: any) => l.id === lessonId)
    
    if (!lessonObj) {
      lessonObj = { id: lessonId, zones: [] }
      completion.lessons.push(lessonObj)
    }
    
    if (!lessonObj.zones.includes(zoneIndex)) {
      lessonObj.zones.push(zoneIndex)
    }
    
    if (userName?.value) {
      persistence.saveStageCompletion(userName.value, stageId, completion)
    }
  }

  function isZoneCompleted(stageId: string, lessonId: string, zoneIndex: number): boolean {
    const completion = getStageCompletion(stageId)
    const lessonObj = completion.lessons.find((l: any) => l.id === lessonId)
    return lessonObj?.zones.includes(zoneIndex) ?? false
  }

  function markLessonCompletedLocal(stageId: string, lessonId: string) {
    const completion = getStageCompletion(stageId)
    const exists = completion.lessons.some((l: any) => l.id === lessonId)
    
    if (!exists) {
      completion.lessons.push({ id: lessonId, zones: [] })
    }
    
    if (userName?.value) {
      persistence.saveStageCompletion(userName.value, stageId, completion)
    }
  }

  function isLessonCompletedLocal(stageId: string, lessonId: string): boolean {
    const completion = getStageCompletion(stageId)
    return completion.lessons.some((l: any) => l.id === lessonId) ?? false
  }

  function markStageCompleted(stageId: string) {
    const completion = getStageCompletion(stageId)
    completion.completed = true
    if (userName?.value) {
      persistence.saveStageCompletion(userName.value, stageId, completion)
    }
  }

  function resetStageCompletion(stageId: string) {
    const completion = getStageCompletion(stageId)
    completion.completed = false
    completion.lessons = []
    if (userName?.value) {
      persistence.saveStageCompletion(userName.value, stageId, completion)
    }
  }
  
  // ── Sub-composables ─────────────────────────────────────────────────────────
  const session = useSessionTimer(userKey)

  const ayinCorrect = ref(0)
  const ayinTotal = ref(0)
  const ayinAccuracy = computed(() =>
    ayinTotal.value === 0 ? null : Math.round((ayinCorrect.value / ayinTotal.value) * 100)
  )

  const showSummary = ref(false)
  const summaryData = ref<{
    accuracy: number; wpm: number; ayinAccuracy: number | null
    timeUsedMs: number; hasAyinCheck: boolean; missedLetters: string[]
  } | null>(null)

  // Practice lesson built from the user's mistakes (#451): not part of any
  // stage; finishing it returns to the lesson the user came from.
  const PRACTICE_ID = 'practice'
  const isPractice = computed(() => currentLesson.value.lesson_id === PRACTICE_ID)
  let practiceReturn: { lesson: Lesson; stage: Stage | null; zoneIndex: number } | null = null

  const showRedoConfirm = ref(false)
  const pendingRedoLesson = ref<Lesson | null>(null)
  const pendingRedoStage = ref<Stage | null>(null)
  const redoSummaryData = ref<ReturnType<typeof getLessonStats>>(null)

  // ── Mistakes made in the current lesson (diff of `weak` since it started) ──
  let weakAtLessonStart: Record<string, number> = {}
  function lessonMissedLetters(): string[] {
    return Object.entries(weak.value)
      .map(([ch, n]) => [ch, n - (weakAtLessonStart[ch] ?? 0)] as const)
      .filter(([ch, n]) => n > 0 && ch.trim() !== '')
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([ch]) => ch)
  }

  // ── Results of the lesson's parts, so its summary covers the whole lesson ──
  type PartResult = { typed: number; scored: number; correct: number; minutes: number; ayinCorrect: number; ayinTotal: number }
  let partResults: Record<number, PartResult> = {}
  function savePartResult() {
    const result = { ...input.counts, ayinCorrect: ayinCorrect.value, ayinTotal: ayinTotal.value }
    if (unmarked.value) {
      // The whole target counts: what was left out is a mistake too.
      const target = zone.currentTarget.value
      const { mistakes, missed } = compareTexts(typed.value, target, true)
      result.scored = Math.max(typed.value.length, target.length)
      result.correct = result.scored - mistakes
      result.ayinTotal = target.split(AYIN).length - 1
      result.ayinCorrect = result.ayinTotal - missed.filter((ch) => ch === AYIN).length
      for (const ch of missed) weak.value[ch] = (weak.value[ch] ?? 0) + 1
    }
    partResults[zone.currentZoneIndex.value] = result
  }
  function lessonResult() {
    const sum = (key: keyof PartResult) => Object.values(partResults).reduce((n, p) => n + p[key], 0)
    const typedCount = sum('typed'), scored = sum('scored'), minutes = sum('minutes'), ayin = sum('ayinTotal')
    return {
      accuracy: scored ? Math.round((sum('correct') / scored) * 100) : 100,
      wpm: minutes > 0 ? Math.round(typedCount / 5 / minutes) : 0,
      ayinAccuracy: currentLesson.value.ayin_check && ayin ? Math.round((sum('ayinCorrect') / ayin) * 100) : null,
      timeUsedMs: session.sessionElapsedMs.value,
      hasAyinCheck: currentLesson.value.ayin_check ?? false,
    }
  }

  function triggerLessonComplete() {
    savePartResult()
    const result = lessonResult()
    const missedLetters = lessonMissedLetters()
    if (isPractice.value) {
      // A practice lesson is never marked complete; its summary leads back.
      summaryData.value = { ...result, ayinAccuracy: null, hasAyinCheck: false, missedLetters }
      showSummary.value = true
      return
    }
    const lessonId = currentLesson.value.lesson_id ?? currentLesson.value.title
    // A lesson finished again (e.g. reopened after leaving the app) still gets
    // its summary, so the user can move on to the next lesson; confetti only
    // the first time.
    // Saved stats stay those of the first full run.
    const firstFinish = !isLessonCompleted(lessonId)
    if (firstFinish) fireConfetti()
    summaryData.value = { ...result, missedLetters }
    showSummary.value = true
    if (firstFinish) markLessonCompleted(lessonId, result)
    
    // Mark lesson completed in hierarchical structure
    if (currentStage.value) {
      const stageId = currentStage.value.stage_id
      markLessonCompletedLocal(stageId, lessonId)
      
      // Check if all lessons in this stage (but optional ones) are completed, if so mark stage as completed
      const allLessonsInStage = currentStage.value.lessons.filter((l) => !l.optional).map((l) => l.lesson_id ?? l.title)
      const allCompleted = allLessonsInStage.every((id) => isLessonCompletedLocal(stageId, id))
      if (allCompleted) {
        markStageCompleted(stageId)
      }
    }
  }

  const zone = useZoneProgress(
    currentLesson, unmarked, typed,
    () => savePartResult(),
    () => resetZone(),
    () => triggerLessonComplete(),
  )

  // ── Display ─────────────────────────────────────────────────────────────────
  const textHidden = computed(() => exerciseMode.value === 'recall'
    ? zone.recallHidden.value
    : exerciseMode.value === 'copy' && hideText.value && !hideTextPeek.value)

  const displayText = computed(() => {
    if (exerciseMode.value === 'free') return ''
    if (textHidden.value) return ''
    const target = zone.currentTarget.value
    let html = ''
    for (let i = 0; i < target.length; i++) {
      // The mark keeps numbers in a row in right-to-left order, as in the typing box.
      const c = target[i] === ' ' ? '\u00a0\u200f' : target[i]
      if (zone.comparison.value) {
        html += i === zone.comparison.value.end ? `<span class="current">${c}</span>` : c
        continue
      }
      if (i < typed.value.length) {
        html += typed.value[i] === target[i]
          ? `<span class="correct">${c}</span>`
          : `<span class="wrong">${c}</span>`
      } else if (i === typed.value.length) {
        html += `<span class="current">${c}</span>`
      } else {
        html += c
      }
    }
    return html
  })

  const nextKey = computed(() => {
    // From memory: lighting the next key would give the text away.
    if (exerciseMode.value === 'recall') return ''
    const t = zone.currentTarget.value
    return t[zone.comparison.value?.end ?? typed.value.length] ?? ''
  })

  // ── Reset helpers ───────────────────────────────────────────────────────────
  function resetTyping() {
    typed.value = ''
    accuracy.value = 100; wpm.value = 0; progress.value = 0; start.value = null
    lastKey.value = ''; heldKey.value = ''; mistakeKey.value = ''
    ayinCorrect.value = 0; ayinTotal.value = 0
    showSummary.value = false; summaryData.value = null
    zone.resetZoneState(); zone.clearAutoAdvance(); hideTextPeek.value = false
    weakAtLessonStart = { ...weak.value }
    partResults = {}
  }

  function resetZone() {
    typed.value = ''
    accuracy.value = 100; wpm.value = 0; progress.value = 0; start.value = null
    lastKey.value = ''; mistakeKey.value = ''
    ayinCorrect.value = 0; ayinTotal.value = 0
    zone.resetZoneState(); zone.clearAutoAdvance(); hideTextPeek.value = false
  }

  /** The same lesson from its beginning, with other sentences where it has them. */
  function startAgain() {
    currentLesson.value = withFreshSentences(currentLesson.value, userKey)
    zone.currentZoneIndex.value = 0
    resetTyping()
  }

  // ── Lesson application ──────────────────────────────────────────────────────
  function applyLesson(lesson: Lesson, restoreZoneIndex?: number) {
    currentLesson.value = withFreshSentences(lesson, userKey)
    exerciseMode.value = lesson.exercise_mode ?? 'copy'
    resetTyping()
    // Restore zone index if provided, otherwise start at zone 0
    if (restoreZoneIndex !== undefined) {
      const maxIndex = zone.availableZones.value.length - 1
      zone.currentZoneIndex.value = Math.min(restoreZoneIndex, maxIndex)
    } else {
      zone.currentZoneIndex.value = 0
    }
    accuracy.value = 100; wpm.value = 0
    progress.value = Math.min(
      100,
      zone.currentTarget.value.length > 0
        ? Math.round((typed.value.length / zone.currentTarget.value.length) * 100)
        : 0
    )
    lastKey.value = typed.value.slice(-1)
  }

  // ── Navigation ──────────────────────────────────────────────────────────────
  const nav = useLessonNavigation(
    allStages, currentStage, currentLesson,
    applyLesson, session.stopSessionTimer,
    navigateToLesson,
  )

  const highlightNextStage = computed(
    () => zone.isComplete.value && !nav.canGoNext.value && nav.canGoNextStage.value
  )

  function leavePractice() {
    const back = practiceReturn
    practiceReturn = null
    if (!back) {
      const stage = currentStage.value ?? allStages.value[0]
      if (stage) { currentStage.value = stage; applyLesson(stage.lessons[0]) }
      return
    }
    currentStage.value = back.stage
    applyLesson(back.lesson, back.zoneIndex)
  }

  function dismissSummaryAndAdvance() {
    showSummary.value = false; summaryData.value = null
    if (isPractice.value) { leavePractice(); return }
    if (nav.canGoNext.value) nav.goNextLesson()
    else if (nav.canGoNextStage.value) nav.goNextStage()
    // The last lesson of all: ready to be typed again.
    else startAgain()
  }

  function dismissSummaryAndStay() {
    showSummary.value = false; summaryData.value = null
    startAgain()
    if (isPractice.value) return
    // Reset completion flag so congrats shows again when user completes the lesson again
    const lessonId = currentLesson.value.lesson_id ?? currentLesson.value.title
    resetLessonCompleted(lessonId)
    // Reset local completion tracking
    if (currentStage.value && userName?.value) {
      const stageId = currentStage.value.stage_id
      const completion = persistence.loadStageCompletion(userName.value, stageId)
      completion.lessons = completion.lessons.filter((l: any) => l.id !== lessonId)
      completion.completed = false
      persistence.saveStageCompletion(userName.value, stageId, completion)
      stageCompletions.value[stageId] = completion
    }
  }

  function restartLesson() {
    session.stopSessionTimer()
    startAgain()
    if (isPractice.value) return
    // Reset completion flag so congrats shows again when user completes the lesson again
    const lessonId = currentLesson.value.lesson_id ?? currentLesson.value.title
    resetLessonCompleted(lessonId)
    // Reset local completion tracking
    if (currentStage.value && userName?.value) {
      const stageId = currentStage.value.stage_id
      const completion = persistence.loadStageCompletion(userName.value, stageId)
      completion.lessons = completion.lessons.filter((l: any) => l.id !== lessonId)
      completion.completed = false
      persistence.saveStageCompletion(userName.value, stageId, completion)
      stageCompletions.value[stageId] = completion
    }
  }

  // ── Navigation with completion check ───────────────────────────────────────
  // All lesson navigation funnels through here so completed lessons always
  // prompt the user before overwriting their clean state.
  function navigateToLesson(lesson: Lesson, stage?: Stage) {
    practiceReturn = null
    const lessonId = lesson.lesson_id ?? lesson.title
    if (isLessonCompleted(lessonId)) {
      pendingRedoLesson.value = lesson
      pendingRedoStage.value = stage ?? null
      redoSummaryData.value = getLessonStats(lessonId)
      showRedoConfirm.value = true
    } else {
      if (stage) currentStage.value = stage
      applyLesson(lesson)
    }
  }

  function selectLesson(lesson: Lesson, stage?: Stage) {
    session.stopSessionTimer()
    navigateToLesson(lesson, stage)
  }

  function confirmRedo() {
    if (pendingRedoLesson.value) {
      const lessonId = pendingRedoLesson.value.lesson_id ?? pendingRedoLesson.value.title
      resetLessonCompleted(lessonId)
      
      // Reset local completion tracking
      if (pendingRedoStage.value && userName?.value) {
        const stageId = pendingRedoStage.value.stage_id
        const completion = persistence.loadStageCompletion(userName.value, stageId)
        completion.lessons = completion.lessons.filter((l: any) => l.id !== lessonId)
        completion.completed = false
        persistence.saveStageCompletion(userName.value, stageId, completion)
        stageCompletions.value[stageId] = completion
      }
      
      if (pendingRedoStage.value) currentStage.value = pendingRedoStage.value
      applyLesson(pendingRedoLesson.value)
      pendingRedoLesson.value = null
      pendingRedoStage.value = null
      redoSummaryData.value = null
    }
    showRedoConfirm.value = false
  }

  function cancelRedo() {
    pendingRedoLesson.value = null
    pendingRedoStage.value = null
    redoSummaryData.value = null
    showRedoConfirm.value = false
  }

  // ── Input handling ──────────────────────────────────────────────────────────
  const input = useTypingInput(
    typed, accuracy, wpm, progress, start, lastKey, heldKey, mistakeKey,
    weak, ayinCorrect, ayinTotal, currentLesson, exerciseMode, unmarked,
    zone.currentTarget, zone.isZoneDone, zone.comparison, session.sessionExpired,
    session.startSessionTimer,
  )

  function toggleHideText() {
    if (zone.isZoneDone.value) return
    hideText.value = !hideText.value
    hideTextPeek.value = false
    localStorage.setItem(userKey('hideText'), hideText.value ? '1' : '0')
    if (typed.value) input.onInput()
  }

  // ── Progress persistence ────────────────────────────────────────────────────
  function clearAllProgress() {
    resetTyping()
    weak.value = {}
    weakAtLessonStart = {}
    stageCompletions.value = {}
    if (userName?.value) {
      persistence.resetUserData(userName.value)
    }
  }

  function clearAllProgressAndSession() {
    clearAllProgress()
    session.resetSession()
  }

  // ── Practice my mistakes (#451) ─────────────────────────────────────────────
  /** Most-missed characters across all sessions, most first. */
  const topWeakLetters = computed(() => {
    const learned = learnedLetters()
    return Object.entries(weak.value)
      .filter(([ch, n]) => n > 0 && learned.has(ch))
      .sort((a, b) => b[1] - a[1])
      .map(([ch, n]) => ({ letter: ch, count: n }))
  })

  /** Characters the user has learned: those of the finished lessons and of the current one. */
  function learnedLetters(): Set<string> {
    const current = isPractice.value ? practiceReturn?.lesson : currentLesson.value
    const learned = allStages.value.flatMap((stage) => stage.lessons)
      .filter((l) => isLessonCompleted(l.lesson_id ?? l.title))
    if (current) learned.push(current)
    return new Set(learned.map(lessonLetters).join(''))
  }

  /** Builds a practice lesson from the given characters (default: the most-missed ones). */
  function practiceMistakes(letters?: string[]) {
    const learned = learnedLetters()
    const targets = (letters ?? topWeakLetters.value.map((x) => x.letter))
      .filter((ch) => learned.has(ch))
      .slice(0, 5)
    if (targets.length === 0) return

    const lesson: Lesson = {
      lesson_id: PRACTICE_ID,
      title: 'תרגול הטעויות שלי',
      text: 'שיעור שנבנה מהאותיות שבהן טעית הכי הרבה. הקלד לאט ובדיוק.',
      exercise_zones: buildPracticeZones(allStages.value.flatMap((stage) => stage.lessons), targets, learned),
      exercise_mode: 'copy',
      ayin_check: targets.includes(AYIN),
    }
    if (!isPractice.value) {
      practiceReturn = {
        lesson: currentLesson.value,
        stage: currentStage.value,
        zoneIndex: zone.currentZoneIndex.value,
      }
    }
    session.stopSessionTimer()
    showSummary.value = false; summaryData.value = null
    applyLesson(lesson)
  }

  // ── Bootstrap ──────────────────────────────────────────────────────────────────
  onMounted(async () => {
    try {
      const results: (Stage | null)[] = await Promise.resolve(bundledStages)
      for (const stage of results) { if (stage) allStages.value.push(stage as Stage) }
    } catch (error) { console.error('Failed to load stages:', error) }

    // Load user data from persistence if user is set
    if (userName?.value && allStages.value.length > 0) {
      weak.value = persistence.loadWeak(userName.value)
      const position = persistence.loadPosition(userName.value)
      const stage = allStages.value[Math.min(position.stageIndex, allStages.value.length - 1)]
      if (stage) {
        currentStage.value = stage
        const lesson = stage.lessons.find((l) => (l.lesson_id ?? l.title) === position.lessonId)
        applyLesson(lesson ?? stage.lessons[0], position.zoneIndex ?? 0)
        return
      }
    }

    // Default: start at first stage
    if (allStages.value.length > 0) {
      currentStage.value = allStages.value[0]
      applyLesson(allStages.value[0].lessons[0])
    }
  })

  watch(
    () => ({
      stage: nav.currentStageIndex.value,
      lesson: nav.currentLessonIndex.value,
      language: language.value,
    }),
    () => {
      if (nav.stageProgression.value && nav.lessonProgression.value) {
        const title = language.value === 'he' ? 'הקלדה עברית' : 'Hebrew Typing Tutor'
        document.title = `${title} — ${nav.lessonStageLabel.value}`
      }
    },
    { immediate: true }
  )

  // ── Position watcher: save to persistence when position changes ───────────────
  watch(
    () => ({
      stage: currentStage.value?.stage_id,
      lesson: currentLesson.value?.lesson_id ?? currentLesson.value?.title,
      zone: zone.currentZoneIndex.value,
    }),
    () => {
      if (userName?.value && !isPractice.value) {
        const stageIndex = currentStage.value
          ? allStages.value.findIndex((s) => s.stage_id === currentStage.value!.stage_id)
          : 0
        const lessonId = currentLesson.value.lesson_id ?? currentLesson.value.title
        persistence.savePosition(userName.value, {
          stageIndex: Math.max(0, stageIndex),
          lessonId,
          zoneIndex: zone.currentZoneIndex.value,
        })
      }
    }
  )

  // ── Zone completion tracking ────────────────────────────────────────────────
  watch(
    () => zone.isComplete.value,
    (isComplete) => {
      if (isComplete && currentStage.value && !isPractice.value) {
        const stageId = currentStage.value.stage_id
        const lessonId = currentLesson.value.lesson_id ?? currentLesson.value.title
        const zoneIndex = zone.currentZoneIndex.value
        markZoneCompleted(stageId, lessonId, zoneIndex)
      }
    }
  )

  // ── Weak letters watcher ────────────────────────────────────────────────────
  watch(
    () => weak.value,
    () => {
      if (userName?.value) {
        persistence.saveWeak(userName.value, weak.value)
      }
    },
    { deep: true }
  )

  if (userName) {
    watch(userName, () => {
      if (!userName.value || allStages.value.length === 0) return

      practiceReturn = null
      // Reload all user data from persistence
      loadHideText()
      weak.value = persistence.loadWeak(userName.value)
      stageCompletions.value = {} // Clear cache, will be loaded on demand
      session.reloadSessionForUser()

      // Restore position
      const position = persistence.loadPosition(userName.value)
      const stage = allStages.value[Math.min(position.stageIndex, allStages.value.length - 1)]
      if (stage) {
        currentStage.value = stage
        const lesson = stage.lessons.find((l) => (l.lesson_id ?? l.title) === position.lessonId)
        applyLesson(lesson ?? stage.lessons[0], position.zoneIndex ?? 0)
      } else {
        currentStage.value = allStages.value[0]
        applyLesson(allStages.value[0].lessons[0])
      }
    })
  }

  onUnmounted(() => {
    // session timer, zone auto-advance, and input timers clean themselves up
  })

  return {
    typed, accuracy, wpm, progress, lastKey, heldKey, nextKey, mistakeKey,
    inputWarning: input.inputWarning,
    isComplete: zone.isComplete, isZoneDone: zone.isZoneDone,
    currentLesson, currentStage, allStages, displayText, exerciseMode,
    currentZone: zone.currentZone, currentZoneIndex: zone.currentZoneIndex,
    availableZones: zone.availableZones, isLastZone: zone.isLastZone,
    advanceZone: zone.advanceZone,
    recallReady: zone.recallReady, recallHidden: zone.recallHidden,
    startRecall: zone.startRecall,
    unmarked, hideText, textHidden, toggleHideText,
    peekText: () => { hideTextPeek.value = true },
    finishText: () => { if (typed.value) zone.finishedByUser.value = true },
    sessionElapsedMs: session.sessionElapsedMs,
    sessionWarning: session.sessionWarning, sessionExpired: session.sessionExpired,
    sessionSecondsDisplay: session.sessionSecondsDisplay,
    sessionMinutesLeft: session.sessionMinutesLeft,
    ayinAccuracy, ayinTotal,
    showSummary, summaryData, dismissSummaryAndAdvance, dismissSummaryAndStay,
    showRedoConfirm, confirmRedo, cancelRedo, redoSummaryData,
    canGoPrev: computed(() => isPractice.value || nav.canGoPrev.value), canGoNext: nav.canGoNext,
    canGoPrevStage: nav.canGoPrevStage, canGoNextStage: nav.canGoNextStage,
    highlightNextStage,
    lessonProgression: nav.lessonProgression, stageProgression: nav.stageProgression,
    lessonStageLabel: nav.lessonStageLabel,
    // A practice lesson is outside the stage: its arrows lead back to the lesson.
    goPrevLesson: () => (isPractice.value ? leavePractice() : nav.goPrevLesson()),
    goNextLesson: () => (isPractice.value ? leavePractice() : nav.goNextLesson()),

    goPrevStage: nav.goPrevStage, goNextStage: nav.goNextStage,
    onInput: input.onInput, onKeyDown: input.onKeyDown, onKeyUp: input.onKeyUp,
    clearHeldKey: input.clearHeldKey,
    triggerMistake: input.triggerMistake,
    selectLesson, restartLesson,
    dismissExpired: session.dismissExpired,
    continueAfterExpiration: session.continueAfterExpiration,
    clearAllProgress, clearAllProgressAndSession,
    practiceMistakes, leavePractice, isPractice, topWeakLetters, getLessonStats,
    currentTarget: zone.currentTarget,
    jumpToZone: (index: number) => {
      zone.clearAutoAdvance()
      zone.currentZoneIndex.value = index
      resetZone()
    },
  }
}
