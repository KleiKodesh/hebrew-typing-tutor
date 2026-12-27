<template>
  <div class="menu-overlay">
    <div class="menu-box" role="dialog" :aria-label="t('תפריט ראשי')">
      <div class="menu-header">
        <div class="menu-title">{{ t('מאמן הקלדה בעברית') }}</div>
        <div class="menu-actions">
          <button class="menu-btn primary" @click="$emit('continue')">{{ t('המשך מהמקום שעצרת') }}</button>
          <button class="menu-btn" @click="$emit('progress')">{{ t('ההתקדמות שלי') }}</button>
          <button class="menu-btn" :disabled="!canPractice" @click="$emit('practice')">{{ t('תרגל את הטעויות שלי') }}</button>
          <button class="menu-btn" @click="$emit('intro')">{{ t('מבוא להקלדה עיוורת') }}</button>
          <!-- The website is always the latest version -->
          <UpdateCheck v-if="isLocalFile" />
        </div>
      </div>

      <div class="menu-stages">
        <section v-for="s in stages" :key="s.id" class="menu-stage">
          <div class="menu-stage-title">
            {{ s.title }}
            <span class="menu-stage-count">{{ s.done }}/{{ s.lessons.length }}</span>
          </div>
          <ol class="menu-lessons">
            <li v-for="l in s.lessons" :key="l.id">
              <button
                class="menu-lesson"
                :class="{ current: l.current, done: l.done }"
                @click="$emit('open', s.index, l.index)"
              >
                <span class="menu-lesson-label">{{ s.index + 1 }}:{{ l.index + 1 }}</span>
                <span class="menu-lesson-title">{{ l.title }}</span>
                <span v-if="l.done" class="menu-lesson-stats">{{ l.accuracy }}% · {{ l.wpm }}</span>
                <span v-if="l.done" class="menu-lesson-check" aria-hidden>✓</span>
              </button>
            </li>
          </ol>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import UpdateCheck from './UpdateCheck.vue'
import { useUiLanguage } from '../composables/useUiLanguage'

const { t } = useUiLanguage()
const isLocalFile = location.protocol === 'file:'

export type MenuStage = {
  id: string
  index: number
  title: string
  done: number
  lessons: { id: string; index: number; title: string; done: boolean; current: boolean; accuracy: number; wpm: number }[]
}

defineProps<{ stages: MenuStage[]; canPractice: boolean }>()

defineEmits<{
  continue: []
  progress: []
  practice: []
  intro: []
  open: [stageIndex: number, lessonIndex: number]
}>()
</script>

<style scoped>
.menu-overlay {
  position: fixed;
  inset: 0;
  z-index: 150;
  display: flex;
  justify-content: center;
  padding: 16px;
  background: var(--bg-primary);
  overflow-y: auto;
}

.menu-box {
  width: 100%;
  max-width: 760px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.menu-header { display: flex; flex-direction: column; gap: 12px; align-items: center; }

.menu-title {
  font-size: clamp(20px, 3vw, 26px);
  font-weight: 700;
  color: var(--text-primary);
}

.menu-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }

.menu-btn {
  padding: 8px 16px;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  border: 1px solid var(--border-subtle);
  background: var(--bg-tertiary);
  color: var(--text-secondary);
}
.menu-btn.primary { background: var(--accent-primary); border-color: transparent; color: var(--on-accent); }
.menu-btn:disabled { opacity: 0.5; cursor: default; }

.menu-stages { display: flex; flex-direction: column; gap: 16px; }

.menu-stage-title {
  display: flex;
  justify-content: space-between;
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
  padding-bottom: 4px;
  border-bottom: 1px solid var(--border-subtle);
}
.menu-stage-count { color: var(--text-tertiary); font-weight: 500; font-variant-numeric: tabular-nums; }

.menu-lessons {
  list-style: none;
  margin: 6px 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 6px;
}

.menu-lesson {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 6px;
  border: 1px solid var(--border-subtle);
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
  text-align: start;
  cursor: pointer;
}
.menu-lesson:hover { background: var(--bg-tertiary); }
.menu-lesson.current { border-color: var(--accent-primary); }
.menu-lesson-label { color: var(--text-tertiary); font-variant-numeric: tabular-nums; }
.menu-lesson-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.menu-lesson-stats { color: var(--text-tertiary); font-size: 12px; font-variant-numeric: tabular-nums; }
.menu-lesson-check { color: var(--success-color); font-weight: 700; }
</style>
