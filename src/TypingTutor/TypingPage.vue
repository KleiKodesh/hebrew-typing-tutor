<template>
  <div class="typing-card">

    <!-- ── Unsupported keyboard layout warning ── -->
    <div v-if="inputWarning" class="warning-popup">
      ⚠️ {{ t(inputWarning) }}
    </div>

    <!-- ── Stage intro overlay ── -->
    <StageIntroOverlay
      v-if="showStageIntro && stageIntroData && !showMenu"
      :stage-title="curriculumText(`curriculum.${stageIntroData.stageId}.title`, stageIntroData.title)"
      :stage-subtitle="stageIntroData.subtitle"
      :description="stageIntroData.description"
      :phase-context="curriculumText(`curriculum.${stageIntroData.stageId}.context`, stageIntroData.context ?? '')"
      @done="dismissStageIntro"
    />

    <!-- ── Session expired overlay ── -->
    <SessionExpiredOverlay
      v-if="sessionExpired"
      @dismiss="dismissExpired"
      @continue="continueAfterExpiration"
    />

    <!-- ── Lesson completion summary ── -->
    <LessonSummaryOverlay
      v-if="showSummary && summaryData"
      :title="summaryTitle"
      :advance-label="isPractice ? t('חזרה לשיעור') : canGoNext ? t('שיעור הבא') : canGoNextStage ? t('שלב הבא') : t('סיום')"
      :data="summaryData"
      @stay="dismissSummaryAndStay"
      @advance="dismissSummaryAndAdvance"
      @practice="practiceMistakes"
    />

    <!-- ── Main menu: every stage and lesson, opened at start and from the toolbar (#474) ── -->
    <MainMenu
      v-if="showMenu"
      :stages="menuStages"
      :can-practice="topWeakLetters.length > 0"
      @continue="showMenu = false"
      @progress="showProgress = true"
      @practice="showMenu = false; practiceMistakes()"
      @intro="showMenu = false; emit('show-intro')"
      @open="openFromMenu"
    />

    <!-- ── My progress: completed lessons and most-missed letters (#451) ── -->
    <ProgressPanel
      v-if="showProgress"
      :weak-letters="topWeakLetters"
      :rows="progressRows"
      @close="showProgress = false"
      @practice="showProgress = false; practiceMistakes()"
    />

    <!-- ── Redo lesson prompt (reuses summary overlay, no confetti) ── -->
    <LessonSummaryOverlay
      v-if="showRedoConfirm && redoSummaryData"
      :title="t('כבר השלמת את השיעור הזה')"
      :advance-label="t('המשך')"
      :stay-label="t('עשה שוב')"
      :data="redoSummaryData"
      @stay="confirmRedo"
      @advance="cancelRedo"
    />

    <!-- ── Navigation bar ── -->
    <NavigationButtons
      :can-go-prev="canGoPrev"
      :can-go-next="canGoNext"
      :can-go-prev-stage="canGoPrevStage"
      :can-go-next-stage="canGoNextStage"
      :highlight-next-stage="highlightNextStage"
      :phase-label="currentLesson?.phase_label ? t(currentLesson.phase_label) : undefined"
      :session-seconds-display="sessionSecondsDisplay"
      :session-warning="sessionWarning"
      :lesson-stage-label="lessonStageLabel"
      @prev-stage="goPrevStage"
      @prev-lesson="goPrevLesson"
      @restart-lesson="restartLesson"
      @next-lesson="goNextLesson"
      @next-stage="goNextStage"
      @show-intro="emit('show-intro')"
      @new-user="emit('new-user')"
      @reset-all="handleResetLesson"
      @show-progress="showProgress = true"
      @show-menu="showMenu = true"
    />

    <!-- ── Main content ── -->
    <div class="content-area">

      <!-- Lesson info card -->
      <LessonInfoCard
        v-if="currentLesson?.text"
        :lesson-id="currentLesson.lesson_id"
        :title="lessonText('title', currentLesson.title)"
        :text="lessonText('text', currentLesson.text)"
        :guidance="currentLesson.session_guidance ? lessonText('guidance', currentLesson.session_guidance) : undefined"
      />

      <!-- Zone progress indicator (only when multiple zones exist) -->
      <div v-if="availableZones.length > 1" class="zone-bar">
        <button
          v-for="(zone, i) in availableZones"
          :key="zone"
          class="zone-pip"
          :class="{
            'zone-pip--done': i < currentZoneIndex,
            'zone-pip--active': i === currentZoneIndex,
          }"
          @click="jumpToZone(i)"
          :aria-label="t(getZoneName(zone))"
          :aria-pressed="i === currentZoneIndex"
        >
          <span class="zone-pip-label">{{ t(getZoneName(zone)) }}</span>
        </button>
      </div>

      <!-- Zone text for free mode -->
      <div v-if="exerciseMode === 'free' && zoneText" class="zone-text">
        <div v-if="currentZone !== 'zone_c'" class="zone-text-title">{{ t(getZoneName(currentZone)) }}</div>
        <div class="zone-text-body" dir="rtl">{{ zoneText }}</div>
      </div>

      <!-- Recall mode: show text → hide → type -->
      <RecallPanel
        v-if="exerciseMode === 'recall' && !recallReady"
        :text="currentTarget"
        @start="startRecall"
      />

      <div v-else class="typing-row" :class="{ grow: exerciseMode === 'free' }">
        <!-- Free mode: the text stands above, without marks -->
        <FreeTypingPanel
          v-if="exerciseMode === 'free'"
          ref="freeInputRef"
          v-model="typed"
          @input="onInput"
        />

        <!-- Copy / recall-hidden mode: exercise strip + input strip -->
        <InputArea
          v-else
          ref="inputAreaRef"
          :model-value="typed"
          :display-text="displayText"
          :is-hidden="textHidden"
          :can-hide="exerciseMode === 'copy'"
          :hide-on="hideText"
          @update:modelValue="typed = $event"
          @input="onInput"
          @reveal="exerciseMode === 'recall' ? showRecallPanel() : peekText()"
          @toggle-hide="toggleHideText"
        />

        <!-- No marks, so the text may end with letters missing: the user says when it is done -->
        <button
          v-if="unmarked"
          class="done-btn"
          :disabled="!typed"
          @click="finishText"
        >{{ t('סיימתי') }}</button>
      </div>

      

    </div>

    <!-- ── Stats bar ── -->
    <StatsBar
      :accuracy="accuracy"
      :wpm="wpm"
      :progress="progress"
      :ayin-accuracy="currentLesson?.ayin_check ? ayinAccuracy : null"
    />

    <!-- ── Keyboard display ── -->
    <KeyboardDisplay
      v-if="isKeyboardVisible"
      :last-key="lastKey"
      :held-key="heldKey"
      :next-key="nextKey"
      :prev-key="lastKey"
      :mistake-key="mistakeKey"
      force-hebrew-layout
    />

    <!-- ── Reset confirmation dialog ── -->
    <ConfirmDialog
      :is-open="showResetConfirm"
      :cancel-label="t('ביטול')"
      :confirm-label="t('מחק הכל')"
      @confirm="confirmReset"
      @cancel="showResetConfirm = false"
    >
      <template #message>{{ t('האם אתה בטוח שברצונך למחוק את כל הנתונים?') }}</template>
      <template #warning>{{ t('לא ניתן לבטל פעולה זו.') }}</template>
    </ConfirmDialog>

  </div>
</template>

<script setup lang="ts">
import { ref, watch, nextTick, computed, onMounted, onUnmounted } from 'vue'
import NavigationButtons from './NavigationButtons.vue'
import InputArea from './InputArea.vue'
import KeyboardDisplay from '../KeyboardDisplay/KeyboardDisplay.vue'
import { useKeyboardVisible } from '../composables/useKeyboardVisible'
import StatsBar from './StatsBar.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import SessionExpiredOverlay from './SessionExpiredOverlay.vue'
import LessonSummaryOverlay from './LessonSummaryOverlay.vue'
import RecallPanel from './RecallPanel.vue'
import FreeTypingPanel from './FreeTypingPanel.vue'
import LessonInfoCard from './LessonInfoCard.vue'
import StageIntroOverlay from './StageIntroOverlay.vue'
import ProgressPanel from './ProgressPanel.vue'
import MainMenu from './MainMenu.vue'
import type { MenuStage } from './MainMenu.vue'
import { useTyping, getZoneName } from './UseTyping'
import { useUserProfile } from '../composables/useUserProfile'
import { useUiLanguage } from '../composables/useUiLanguage'

const { isKeyboardVisible } = useKeyboardVisible()

const emit = defineEmits<{ 'show-intro': []; 'new-user': []; 'reset-to-intro': [] }>()

const { userName, isStageIntroSeen, markStageIntroSeen, resetIntro } = useUserProfile()
const { language, t } = useUiLanguage()

function curriculumText(key: string, source: string): string {
  if (language.value !== 'en') return source
  const translated = t(key)
  return translated === key ? source : translated
}

function lessonText(field: 'title' | 'text' | 'guidance', source: string): string {
  const lessonId = currentLesson.value.lesson_id
  if (lessonId === 'practice') return t(source)
  return lessonId
    ? curriculumText(`curriculum.${lessonId}.${field}`, source)
    : source
}

const inputAreaRef = ref<InstanceType<typeof InputArea> | null>(null)
const freeInputRef = ref<InstanceType<typeof FreeTypingPanel> | null>(null)

const showStageIntro = ref(false)
const stageIntroData = ref<{ stageId: string; title: string; subtitle?: string; description: string; context?: string } | null>(null)

const {
  typed, accuracy, wpm, progress, lastKey, heldKey, nextKey, mistakeKey,
  inputWarning, currentLesson, currentStage, allStages, displayText, exerciseMode,
  currentZone, currentZoneIndex, availableZones,
  recallReady, recallHidden, startRecall, finishText,
  unmarked, hideText, textHidden, toggleHideText, peekText,
  sessionSecondsDisplay, sessionWarning, sessionExpired,
  ayinAccuracy, showSummary, summaryData,
  dismissSummaryAndAdvance, dismissSummaryAndStay,
  showRedoConfirm, confirmRedo, cancelRedo, redoSummaryData,
  canGoPrev, canGoNext, canGoPrevStage, canGoNextStage, highlightNextStage,
  lessonStageLabel,
  goPrevLesson, goNextLesson, goPrevStage, goNextStage,
  restartLesson, dismissExpired, continueAfterExpiration,
  onInput, onKeyDown, onKeyUp,
  clearAllProgressAndSession, currentTarget, jumpToZone,
  practiceMistakes, isPractice, topWeakLetters, getLessonStats, selectLesson,
} = useTyping({ title: '', text: '' }, userName)

// ── Main menu (#474) ─────────────────────────────────────────────────────────
const showMenu = ref(true)
const menuStages = computed<MenuStage[]>(() => {
  if (!showMenu.value) return []
  const currentId = currentLesson.value.lesson_id ?? currentLesson.value.title
  return allStages.value.map((stage, si) => {
    const lessons = stage.lessons.map((lesson, li) => {
      const id = lesson.lesson_id ?? lesson.title
      const stats = getLessonStats(id)
      return {
        id, index: li, optional: lesson.optional ?? false,
        title: lesson.lesson_id
          ? curriculumText(`curriculum.${lesson.lesson_id}.title`, lesson.title)
          : lesson.title,
        done: stats !== null, current: id === currentId,
        accuracy: stats?.accuracy ?? 0, wpm: stats?.wpm ?? 0,
      }
    })
    return {
      id: stage.stage_id, index: si,
      title: curriculumText(`curriculum.${stage.stage_id}.title`, stage.stage_title),
      done: lessons.filter((l) => l.done && !l.optional).length,
      total: lessons.filter((l) => !l.optional).length,
      lessons,
    }
  })
})

function openFromMenu(stageIndex: number, lessonIndex: number) {
  const stage = allStages.value[stageIndex]
  const lesson = stage?.lessons[lessonIndex]
  if (!lesson) return
  showMenu.value = false
  selectLesson(lesson, stage)
}

// ── My progress panel (#451) ────────────────────────────────────────────────
const showProgress = ref(false)
const progressRows = computed(() => {
  if (!showProgress.value) return []
  const rows = []
  for (const [si, stage] of allStages.value.entries()) {
    for (const [li, lesson] of stage.lessons.entries()) {
      const id = lesson.lesson_id ?? lesson.title
      const stats = getLessonStats(id)
      if (!stats) continue
      rows.push({
        id,
        label: `${si + 1}:${li + 1}`,
        title: lesson.lesson_id
          ? curriculumText(`curriculum.${lesson.lesson_id}.title`, lesson.title)
          : lesson.title,
        accuracy: stats.accuracy, wpm: stats.wpm, timeUsedMs: stats.timeUsedMs,
      })
    }
  }
  return rows
})

function showRecallPanel() {
  // return to the recall view so the user can re-read the text
  recallReady.value = false
  recallHidden.value = false
}

const zoneText = computed(() => {
  const lesson = currentLesson.value
  const z = currentZone.value ?? 'zone_c'
  return lesson?.exercise_zones?.[z] ?? ''
})



// ── Reset ────────────────────────────────────────────────────────────────────
const showResetConfirm = ref(false)
const handleResetLesson = () => { showResetConfirm.value = true }
const confirmReset = () => {
  showResetConfirm.value = false
  clearAllProgressAndSession()
  resetIntro()
  emit('reset-to-intro')
}

// ── Auto-focus on lesson/zone change ─────────────────────────────────────────
function focusInput() {
  if (windowOpen.value) return
  if (exerciseMode.value === 'free') freeInputRef.value?.focus()
  else inputAreaRef.value?.focusInput()
}

watch(() => currentLesson.value?.lesson_id, () => nextTick(focusInput))
watch(() => currentZoneIndex.value, () => focusInput())

// ── Typing works wherever the focus is ───────────────────────────────────────
// Except in another input, or while a window is open over the lesson.
const windowOpen = computed(() =>
  showMenu.value || showProgress.value || showStageIntro.value || showSummary.value ||
  showRedoConfirm.value || showResetConfirm.value || sessionExpired.value ||
  (exerciseMode.value === 'recall' && !recallReady.value)
)
watch(windowOpen, (open) => {
  if (open && document.activeElement instanceof HTMLElement) document.activeElement.blur()
  if (!open) nextTick(focusInput)
}, { immediate: true })

function inOtherInput(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && !target.closest('.fluent-input, .free-input') &&
    (target.isContentEditable || target.closest('input, textarea, select') !== null)
}
function onPageKeyDown(e: KeyboardEvent) {
  if (!windowOpen.value && !inOtherInput(e.target)) onKeyDown(e)
}
// A click on a button leaves the focus on it, where Enter would press it again.
function onPageClick(e: MouseEvent) {
  if (!inOtherInput(e.target)) nextTick(focusInput)
}
onMounted(() => {
  window.addEventListener('keydown', onPageKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('click', onPageClick)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onPageKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('click', onPageClick)
})

// ── Stage intro ──────────────────────────────────────────────────────────────
watch(() => currentStage.value, (stage) => {
  if (stage && !isStageIntroSeen(stage.stage_id)) {
    stageIntroData.value = {
      stageId: stage.stage_id,
      title: stage.stage_title,
      subtitle: stage.stage_subtitle,
      description: stage.description ?? '',
      context: stage.phase_context,
    }
    showStageIntro.value = true
  }
})

function dismissStageIntro() {
  if (currentStage.value) {
    markStageIntroSeen(currentStage.value.stage_id)
  }
  showStageIntro.value = false
}

// ── Personalised compliments ──────────────────────────────────────────────────
const compliments = ['כל הכבוד', 'עבודה מצוינת', 'מדהים', 'ממשיכים קדימה', 'מושלם']
const chosenCompliment = ref(compliments[0])
const summaryTitle = computed(() =>
  userName.value
    ? `${t(chosenCompliment.value)}, ${userName.value}! ✓`
    : t('✓ שיעור הושלם')
)

watch(showSummary, (visible) => {
  if (!visible) return
  chosenCompliment.value = compliments[Math.floor(Math.random() * compliments.length)]
})
</script>

<style scoped>
/* ── Shell ── */
.typing-card {
  background: var(--bg-primary);
  width: 100%;
  height: 100dvh;
  min-height: 0;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow: hidden;
}

@media (max-width: 480px) { .typing-card { padding: 6px; gap: 4px; } }
@media (max-height: 600px) { .typing-card { padding: 4px; gap: 3px; } }

/* ── Content area ── */
.content-area {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

@media (max-width: 480px) { .content-area { gap: 6px; } }
@media (max-height: 600px) { .content-area { gap: 4px; } }

/* ── Zone progress bar ── */
.zone-bar {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}

.zone-pip {
  flex: 1;
  height: clamp(20px, 3.5vw, 28px);
  border-radius: 6px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: clamp(9px, 1.4vw, 12px);
  font-weight: 600;
  color: var(--text-tertiary);
  transition: all 200ms ease;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  cursor: pointer;
  padding: 0;
}

.zone-pip:hover { background: var(--bg-tertiary); border-color: var(--border-color); }
.zone-pip--active { background: color-mix(in srgb, var(--accent-primary) 12%, transparent); border-color: color-mix(in srgb, var(--accent-primary) 30%, transparent); color: var(--accent-primary); font-weight: 700; }
.zone-pip--done { background: rgba(16,124,16,0.1); border-color: rgba(16,124,16,0.25); color: var(--success-color); }
.zone-pip-label { pointer-events: none; }

/* ── Zone text shown in free mode ── */
.zone-text {
  background: var(--bg-secondary);
  border: 1px solid var(--border-subtle);
  padding: 10px 12px;
  border-radius: 8px;
  color: var(--text-primary);
  direction: rtl;
  font-size: 16px;
  flex-shrink: 0;
  max-height: 45%;
  overflow-y: auto;
}

.typing-row {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
  min-height: 0;
}
.typing-row.grow { flex: 1 0 60px; }
.typing-row > :first-child { flex: 1 1 0; min-width: 0; }

.done-btn {
  align-self: flex-end;
  flex-shrink: 0;
  background: var(--accent-primary);
  color: var(--on-accent);
  border: none;
  border-radius: 6px;
  padding: 8px 16px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.done-btn:disabled { opacity: 0.45; cursor: default; }
.zone-text-title {
  font-weight: 700;
  color: var(--accent-primary);
  margin-bottom: 6px;
}
.zone-text-body {
  white-space: pre-wrap;
  line-height: 1.6;
}

/* ── English warning popup ── */
.warning-popup {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background: rgba(255,242,241,0.97);
  color: #991b1b;
  border: 1px solid rgba(252,165,165,0.75);
  border-radius: 8px;
  padding: clamp(14px, 2vw, 20px) clamp(18px, 3vw, 26px);
  font-size: clamp(13px, 2vw, 16px);
  font-weight: 700;
  text-align: center;
  box-shadow: var(--shadow-lg);
  z-index: 300;
  animation: popIn 280ms cubic-bezier(0.34,1.56,0.64,1);
  max-width: 88%;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

[data-theme='dark'] .warning-popup {
  background: rgba(60,20,20,0.97);
  color: #fca5a5;
  border-color: rgba(239,68,68,0.4);
}

@keyframes popIn {
  from { opacity: 0; transform: translate(-50%,-50%) scale(0.86); }
  to   { opacity: 1; transform: translate(-50%,-50%) scale(1); }
}

/* recall controls removed — InputArea now provides inline 'הצג' */
</style>
