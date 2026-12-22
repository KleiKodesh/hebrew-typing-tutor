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

  // ── Per-user key helpers ────────────────────────────────────────────────────
  function userPrefix(): string {
    const name = userName?.value?.trim()
    return name ? `user:${name}:` : ''
  }
  function userKey(key: string): string { return `${userPrefix()}${key}` }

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

  function triggerLessonComplete() {
    const missedLetters = lessonMissedLetters()
    if (isPractice.value) {
      // A practice lesson is never marked complete; its summary leads back.
      summaryData.value = {
        accuracy: accuracy.value, wpm: wpm.value, ayinAccuracy: null,
        timeUsedMs: session.sessionElapsedMs.value, hasAyinCheck: false, missedLetters,
      }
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
    summaryData.value = {
      accuracy: accuracy.value, wpm: wpm.value,
      ayinAccuracy: currentLesson.value.ayin_check ? ayinAccuracy.value : null,
      timeUsedMs: session.sessionElapsedMs.value,
      hasAyinCheck: currentLesson.value.ayin_check ?? false,
      missedLetters,
    }
    showSummary.value = true
    if (firstFinish) markLessonCompleted(lessonId, {
      accuracy: accuracy.value, wpm: wpm.value,
      ayinAccuracy: currentLesson.value.ayin_check ? ayinAccuracy.value : null,
      timeUsedMs: session.sessionElapsedMs.value,
      hasAyinCheck: currentLesson.value.ayin_check ?? false,
    })
    
    // Mark lesson completed in hierarchical structure
    if (currentStage.value) {
      const stageId = currentStage.value.stage_id
      markLessonCompletedLocal(stageId, lessonId)
      
      // Check if all lessons in this stage are completed, if so mark stage as completed
      const allLessonsInStage = currentStage.value.lessons.map((l) => l.lesson_id ?? l.title)
      const allCompleted = allLessonsInStage.every((id) => isLessonCompletedLocal(stageId, id))
      if (allCompleted) {
        markStageCompleted(stageId)
      }
    }
  }

  const zone = useZoneProgress(
    currentLesson, exerciseMode, typed,
    () => resetZone(),
    () => triggerLessonComplete(),
  )

  // ── Display ─────────────────────────────────────────────────────────────────
  const displayText = computed(() => {
    if (exerciseMode.value === 'free') return ''
    if (exerciseMode.value === 'recall' && zone.recallHidden.value) return ''
    const target = zone.currentTarget.value
    let html = ''
    for (let i = 0; i < target.length; i++) {
      const c = target[i] === ' ' ? '\u00a0' : target[i]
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
    if (exerciseMode.value === 'free') return ''
    const t = zone.currentTarget.value
    return typed.value.length < t.length ? t[typed.value.length] : ''
  })

  // ── Reset helpers ───────────────────────────────────────────────────────────
  function resetTyping() {
    typed.value = ''
    accuracy.value = 100; wpm.value = 0; progress.value = 0; start.value = null
    lastKey.value = ''; heldKey.value = ''; mistakeKey.value = ''
    ayinCorrect.value = 0; ayinTotal.value = 0
    showSummary.value = false; summaryData.value = null
    zone.resetZoneState(); zone.clearAutoAdvance()
    weakAtLessonStart = { ...weak.value }
  }

  function resetZone() {
    typed.value = ''
    accuracy.value = 100; wpm.value = 0; progress.value = 0; start.value = null
    lastKey.value = ''; mistakeKey.value = ''
    zone.resetZoneState(); zone.clearAutoAdvance()
    weakAtLessonStart = { ...weak.value }
  }

  // ── Lesson application ──────────────────────────────────────────────────────
  function applyLesson(lesson: Lesson, restoreZoneIndex?: number) {
    currentLesson.value = lesson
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
  }

  function dismissSummaryAndStay() {
    showSummary.value = false; summaryData.value = null
    zone.currentZoneIndex.value = 0
    resetTyping()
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
    zone.currentZoneIndex.value = 0
    resetTyping()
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

  function selectLesson(lesson: Lesson) {
    session.stopSessionTimer()
    navigateToLesson(lesson)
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
    weak, ayinCorrect, ayinTotal, currentLesson, exerciseMode,
    zone.currentTarget, session.sessionExpired,
    session.startSessionTimer,
  )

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
      .slice(0, 8)
      .map(([ch, n]) => ({ letter: ch, count: n }))
  })

  /** Characters the user has met so far (everything in the lessons up to here). */
  function learnedLetters(): Set<string> {
    return new Set(learnedTexts().join('').replace(/\s/g, ''))
  }

  /** Every lesson text up to and including the current stage. */
  function learnedTexts(): string[] {
    const stageIndex = Math.max(0, nav.currentStageIndex.value)
    const texts: string[] = []
    for (const stage of allStages.value.slice(0, stageIndex + 1)) {
      for (const l of stage.lessons) {
        const z = l.exercise_zones
        for (const s of [z?.zone_a, z?.zone_b, z?.zone_c, l.exercise]) if (s) texts.push(s)
      }
    }
    return texts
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
   * Builds a three-part practice lesson from the given characters (default:
   * the most-missed ones), using only characters the user has already met.
   */
  function practiceMistakes(letters?: string[]) {
    const texts = learnedTexts()
    const learned = learnedLetters()
    const targets = (letters ?? topWeakLetters.value.map((x) => x.letter))
      .filter((ch) => learned.has(ch))
      .slice(0, 5)
    if (targets.length === 0) return

    // Zone A: each target paired with the home-row letters it was learned with.
    const partners = ['ש', 'ד', 'ג', 'כ', 'ע', 'י', 'ח', 'ל', 'ך', 'ף'].filter((ch) => learned.has(ch))
    const pairs: string[] = []
    for (const t of targets) {
      for (const p of partners.filter((ch) => ch !== t).slice(0, 5)) pairs.push(t + p, p + t)
      pairs.push(t + t)
    }

    // Zones B and C: real words from the lessons that contain a target.
    const words = new Set<string>()
    for (const text of texts) {
      for (const w of text.split(/\s+/)) {
        if (w.length > 1 && [...w].some((ch) => targets.includes(ch))) words.add(w)
      }
    }
    const wordList = shuffled([...words]).slice(0, 30)

    const lesson: Lesson = {
      lesson_id: PRACTICE_ID,
      title: 'תרגול הטעויות שלי',
      text: 'שיעור שנבנה מהאותיות שבהן טעית הכי הרבה. הקלד לאט ובדיוק.',
      exercise_zones: {
        zone_a: pairs.join(' '),
        zone_b: wordList.length ? wordList.join(' ') : null,
        zone_c: wordList.length
          ? shuffled([...wordList, ...pairs.slice(0, 10)]).join(' ')
          : (targets.join(' ') + ' ').repeat(10).trim(),
      },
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
    needsFix: zone.needsFix,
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
