<template>
  <div class="button-row" dir="ltr">
    <div class="meta-group">
      <div
        v-if="sessionSecondsDisplay"
        class="session-timer"
        :class="{ 'session-timer--warn': sessionWarning }"
      >⏱ {{ sessionSecondsDisplay }}</div>
      <div class="phase-display" v-if="phaseLabel">{{ phaseLabel }}</div>
    </div>
    <div class="button-group">
      <span class="progression-label" v-if="lessonStageLabel">{{ lessonStageLabel }}</span>
      <!-- Lesson arrows follow the reading direction: "previous" sits on the side the text starts. -->
      <span class="lesson-arrows" :dir="language === 'he' ? 'rtl' : 'ltr'">
      <button
        class="nav-button stage-button"
        :disabled="!canGoPrevStage"
        @click="$emit('prev-stage')"
        :title="t('שלב קודם')"
      >
        <svg class="icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
          <path d="M6 6L13 12L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M13 6L20 12L13 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      <button
        class="nav-button prev-button"
        :disabled="!canGoPrev"
        @click="$emit('prev-lesson')"
        :title="t('שיעור קודם')"
      >
        <svg class="icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
          <path d="M9 6L15 12L9 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      <button
        class="reset-button"
        @click="handleReset"
        :title="t('אפס הכל')"
      >
        <svg class="icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
          <path d="M21 12a9 9 0 11-2.83-6.36" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M21 3v6h-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      <button
        class="nav-button next-button"
        :disabled="!canGoNext"
        @click="$emit('next-lesson')"
        :title="t('שיעור הבא')"
      >
        <svg class="icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
          <path d="M15 6L9 12L15 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      <button
        :class="['nav-button','stage-button',{highlightNextStage: highlightNextStage}]"
        :disabled="!canGoNextStage"
        @click="$emit('next-stage')"
        :title="t('שלב הבא')"
      >
        <svg class="icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
          <path d="M11 6L4 12L11 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M20 6L13 12L20 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      </span>
      <button
        class="nav-button menu-button"
        :class="{ 'menu-button--dot': updateColor }"
        :style="updateColor ? { '--update-color': updateColor } : undefined"
        type="button"
        @click="$emit('show-menu')"
        :title="t('תפריט ראשי')"
        :aria-label="t('תפריט ראשי')"
      >
        <svg class="icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
          <path d="M3 11L12 4L21 11M5 9.5V20H10V14H14V20H19V9.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      <button
        class="nav-button progress-button"
        type="button"
        @click="$emit('show-progress')"
        :title="t('ההתקדמות שלי')"
        :aria-label="t('ההתקדמות שלי')"
      >
        <svg class="icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
          <path d="M4 20V10M10 20V4M16 20V13M22 20H2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      <button
        class="nav-button keyboard-toggle"
        type="button"
        @click="toggleKeyboard()"
        :title="isKeyboardVisible ? t('הסתר מקלדת') : t('הצג מקלדת')"
        :aria-label="isKeyboardVisible ? t('הסתר מקלדת') : t('הצג מקלדת')"
        :aria-pressed="isKeyboardVisible"
      >
        <svg class="icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
          <rect x="2.5" y="6" width="19" height="12" rx="2" stroke="currentColor" stroke-width="1.8"/>
          <path d="M6 10H6.01M10 10H10.01M14 10H14.01M18 10H18.01M8 14H16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
          <path v-if="!isKeyboardVisible" d="M3 3L21 21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
      </button>
      <button
        class="nav-button dark-toggle"
        @click="toggleDarkMode()"
        :title="isDarkMode ? t('מצב בהיר') : t('מצב אפל')"
      >
        <svg v-if="isDarkMode" class="icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
          <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <svg v-else class="icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
          <circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M12 2V4M12 20V22M2 12H4M20 12H22M4.93 4.93L6.34 6.34M17.66 17.66L19.07 19.07M4.93 19.07L6.34 17.66M17.66 6.34L19.07 4.93" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      <button
        class="nav-button language-toggle"
        type="button"
        :aria-label="language === 'he' ? t('החלף לאנגלית') : t('החלף לעברית')"
        :title="language === 'he' ? t('החלף לאנגלית') : t('החלף לעברית')"
        @click="setLanguage(language === 'he' ? 'en' : 'he')"
      >{{ language === 'he' ? 'EN' : 'עב' }}</button>
      <!-- User dropdown -->
      <UserDropdown @show-intro="$emit('show-intro')" @new-user="$emit('new-user')" @user-deleted="$emit('show-intro')" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDarkMode } from '../composables/useDarkMode'
import { useUiLanguage } from '../composables/useUiLanguage'
import { useUpdate } from '../composables/useUpdate'
import { useKeyboardVisible } from '../composables/useKeyboardVisible'
import UserDropdown from './UserDropdown.vue'

const { isDarkMode, toggleDarkMode } = useDarkMode()
const { language, setLanguage, t } = useUiLanguage()
const { isKeyboardVisible, toggleKeyboard } = useKeyboardVisible()

defineProps<{
  canGoPrev?: boolean
  canGoNext?: boolean
  canGoPrevStage?: boolean
  canGoNextStage?: boolean
  highlightNextStage?: boolean
  phaseLabel?: string
  sessionSecondsDisplay?: string
  sessionWarning?: boolean
  stageProgression?: string
  lessonProgression?: string
  lessonStageLabel?: string
}>()

// The dot of a waiting update; the menu's row says what it is.
const { color: updateColor } = useUpdate()

const emit = defineEmits(['prev-stage', 'prev-lesson', 'restart-lesson', 'next-lesson', 'next-stage', 'show-intro', 'new-user', 'reset-all', 'show-progress', 'show-menu'])

function handleReset() {
  emit('reset-all')
}
</script>

<style scoped>
.menu-button--dot { position: relative; }
.menu-button--dot::after {
  content: '';
  position: absolute;
  top: 4px;
  right: 4px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--update-color);
}
.lesson-arrows { display: flex; align-items: center; gap: inherit; }
/* The arrow icons are drawn for Hebrew; English mirrors them. */
.lesson-arrows[dir='ltr'] .nav-button .icon { transform: scaleX(-1); }

.button-row { 
  display: flex;
  gap: 6px;
  justify-content: space-between;
  align-items: center;
  flex-shrink: 0;
  padding: 6px 6px;
  background: var(--bg-secondary);
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  transition: box-shadow 240ms ease, transform 180ms ease;
}

@media (max-width: 480px) {
  .button-row { 
    gap: 4px;
    padding: 5px 4px;
    border-radius: 8px;
  }
}

@media (max-height: 600px) {
  .button-row {
    gap: 3px;
    padding: 4px 3px;
    border-radius: 8px;
  }
}

.meta-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.phase-display {
  font-size: clamp(10px, 1.6vw, 13px);
  font-weight: 600;
  color: var(--accent-primary);
  background: color-mix(in srgb, var(--accent-primary) 12%, transparent);
  padding: clamp(3px, 0.6vw, 5px) clamp(6px, 1vw, 10px);
  border-radius: 6px;
  flex-shrink: 0;
}

.progression-label {
  font-size: clamp(10px, 1.6vw, 13px);
  font-weight: 700;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
  flex-shrink: 0;
}

.session-timer {
  font-size: clamp(10px, 1.6vw, 13px);
  font-weight: 600;
  color: var(--text-tertiary);
  padding: clamp(3px, 0.6vw, 5px) clamp(6px, 1vw, 10px);
  border-radius: 6px;
  background: var(--bg-tertiary);
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.session-timer--warn {
  color: var(--warning-color);
  background: rgba(217, 119, 6, 0.1);
}

.lesson-heading { 
  font-size: 13px; 
  font-weight: 700;
  color: var(--text-primary); 
  text-align: right;
  letter-spacing: -0.02em;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 480px) {
  .lesson-heading { 
    font-size: 12px;
  }
}

@media (max-height: 600px) {
  .lesson-heading {
    font-size: 11px;
  }
}

.button-group { 
  display: flex; 
  gap: 4px;
  align-items: center;
  flex-shrink: 0;
}

.language-toggle {
  font-size: 11px;
}

@media (max-width: 480px) {
  .button-group { 
    gap: 3px;
  }
}

@media (max-height: 600px) {
  .button-group {
    gap: 2px;
  }
}

.nav-button, .reset-button {
  width: clamp(28px, 4.5vw, 36px);
  height: clamp(28px, 4.5vw, 36px);
  padding: 0;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  background: var(--bg-primary);
  color: var(--text-secondary);
  cursor: pointer;
  transition: transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  overflow: hidden;
  flex-shrink: 0;
}

.icon { 
  width: clamp(12px, 2vw, 16px);
  height: clamp(12px, 2vw, 16px);
  display: inline-block; 
  vertical-align: middle;
  position: relative;
  z-index: 1;
}

:global(html[dir='ltr'] .nav-button .icon) {
  transform: scaleX(-1);
}

@media (max-width: 480px) {
  .nav-button, .reset-button { border-radius: 7px; }
}

@media (max-height: 600px) {
  .nav-button, .reset-button { border-radius: 6px; }
}

.nav-button:hover:not(:disabled), .reset-button:hover {
  background: var(--bg-tertiary);
  color: var(--accent-primary);
  box-shadow: none;
  border-color: color-mix(in srgb, var(--accent-primary) 18%, transparent);
  transform: translateY(-1px);
}

.nav-button:active:not(:disabled), .reset-button:active { 
  background: var(--accent-primary);
  color: var(--on-accent);
  transform: translateY(0);
  box-shadow: none;
}

.nav-button:disabled { 
  opacity: 0.55; 
  cursor: not-allowed;
}

.stage-button.highlightNextStage {
  background: var(--success-color);
  border-color: var(--success-color);
  color: #fff;
  box-shadow: 0 0 0 0 rgba(19, 165, 56, 0.5);
  animation: pulse-stage 1.2s ease-in-out infinite;
}

.stage-button.highlightNextStage:hover {
  background: var(--success-color);
  color: #fff;
  filter: brightness(1.1);
}

@keyframes pulse-stage {
  0%   { box-shadow: 0 0 0 0 rgba(19, 165, 56, 0.5); }
  60%  { box-shadow: 0 0 0 6px rgba(19, 165, 56, 0); }
  100% { box-shadow: 0 0 0 0 rgba(19, 165, 56, 0); }
}

.dark-toggle {
  color: var(--text-secondary);
}

.dark-toggle,
.language-toggle,
:deep(.user-trigger) {
  width: clamp(28px, 4.5vw, 36px);
  height: clamp(28px, 4.5vw, 36px);
  box-sizing: border-box;
  border-radius: 8px;
}

.dark-toggle:hover { 
  color: var(--accent-primary);
}
</style>
