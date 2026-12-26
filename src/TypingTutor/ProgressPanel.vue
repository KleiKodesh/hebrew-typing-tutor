<template>
  <div class="progress-overlay" @click.self="$emit('close')">
    <div class="progress-box" role="dialog" :aria-label="t('ההתקדמות שלי')">
      <div class="progress-title">{{ t('ההתקדמות שלי') }}</div>

      <section class="progress-section">
        <div class="progress-section-label">{{ t('האותיות שבהן טעית הכי הרבה') }}</div>
        <div v-if="weakLetters.length" class="weak-chips" dir="rtl">
          <span v-for="w in weakLetters" :key="w.letter" class="weak-chip" :title="`${w.count} ${t('טעויות')}`">
            <span class="weak-letter">{{ w.letter }}</span>
            <span class="weak-count">{{ w.count }}</span>
          </span>
        </div>
        <div v-else class="progress-empty">{{ t('עדיין לא נרשמו טעויות.') }}</div>
      </section>

      <section class="progress-section">
        <div class="progress-section-label">{{ t('שיעורים שהושלמו') }}</div>
        <table v-if="rows.length" class="progress-table">
          <thead>
            <tr>
              <th>{{ t('שיעור') }}</th>
              <th>{{ t('דיוק') }}</th>
              <th>{{ t('תווים/דקה') }}</th>
              <th>{{ t('זמן') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.id">
              <td class="lesson-cell"><span class="lesson-label">{{ r.label }}</span> {{ r.title }}</td>
              <td :class="{ low: r.accuracy < 90 }">{{ r.accuracy }}%</td>
              <td>{{ r.wpm }}</td>
              <td>{{ formatTime(r.timeUsedMs) }}</td>
            </tr>
          </tbody>
        </table>
        <div v-else class="progress-empty">{{ t('עדיין לא הושלמו שיעורים.') }}</div>
      </section>

      <div class="progress-actions">
        <button class="progress-btn secondary" @click="$emit('close')">{{ t('סגור') }}</button>
        <button class="progress-btn primary" :disabled="!weakLetters.length" @click="$emit('practice')">
          {{ t('תרגל את הטעויות שלי') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useUiLanguage } from '../composables/useUiLanguage'

const { t } = useUiLanguage()

defineProps<{
  weakLetters: { letter: string; count: number }[]
  rows: { id: string; label: string; title: string; accuracy: number; wpm: number; timeUsedMs: number }[]
}>()

defineEmits<{ close: []; practice: [] }>()

function formatTime(ms: number): string {
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
</script>

<style scoped>
.progress-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.28);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 200;
  padding: 16px;
  backdrop-filter: blur(24px) saturate(1.6);
  -webkit-backdrop-filter: blur(24px) saturate(1.6);
}

.progress-box {
  background: var(--bg-primary);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  padding: clamp(18px, 2.5vw, 24px);
  max-width: 520px;
  width: 100%;
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  box-sizing: border-box;
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.progress-title {
  font-size: clamp(17px, 2.5vw, 20px);
  font-weight: 600;
  color: var(--text-primary);
  text-align: center;
}

/* #474: the whole box scrolls, so every letter and lesson has room. */
.progress-section { display: flex; flex-direction: column; gap: 6px; }

.progress-section-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-tertiary);
}

.weak-chips {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
  gap: 6px;
}

.weak-chip {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 6px;
  padding: 4px 6px;
  white-space: nowrap;
  border-radius: 6px;
  background: rgba(217,119,6,0.10);
}

.weak-letter { font-size: 18px; font-weight: 700; color: var(--text-primary); }
.weak-count { font-size: 13px; color: var(--text-tertiary); font-variant-numeric: tabular-nums; }

.progress-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.progress-table th {
  text-align: start;
  font-weight: 500;
  color: var(--text-tertiary);
  padding: 4px 6px;
  position: sticky;
  top: 0;
  background: var(--bg-primary);
}
.progress-table td {
  padding: 4px 6px;
  border-top: 1px solid var(--border-subtle);
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}
.progress-table td.low { color: var(--warning-color); }
.lesson-label { color: var(--text-tertiary); margin-inline-end: 4px; }

.progress-empty { font-size: 13px; color: var(--text-tertiary); }

.progress-actions { display: flex; gap: 8px; justify-content: center; }

.progress-btn {
  padding: 8px 16px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  border: 1px solid var(--border-subtle);
  background: var(--bg-tertiary);
  color: var(--text-secondary);
}
.progress-btn.primary {
  background: var(--accent-primary);
  border-color: transparent;
  color: var(--on-accent);
}
.progress-btn:disabled { opacity: 0.5; cursor: default; }
</style>
