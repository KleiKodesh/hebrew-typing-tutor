<template>
  <!-- The row takes the check button's place and height, so the lessons below never move under a click -->
  <div v-if="isInstalled" class="menu-update">
    <button v-if="update" class="update-row" :style="{ '--update-color': color ?? undefined }" @click="download">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M20 11A8 8 0 0 0 6 6.3L4 8M4 4v4h4M4 13a8 8 0 0 0 14 4.7l2-1.7M20 20v-4h-4" />
      </svg>
      {{ t('גרסה %v זמינה – לחץ להורדה').replace('%v', update.version) }}
    </button>
    <button v-else class="check-btn" :disabled="isChecking" @click="checkNow">
      {{ t(isChecking ? 'בודק...' : 'בדוק עדכונים') }}
    </button>
    <span v-if="text" class="update-status" role="status">
      {{ t(text) }}
      <a v-if="status === 'failed'" :href="RELEASES_PAGE" target="_blank" rel="noopener">{{ t('לעמוד ההורדות') }}</a>
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RELEASES_PAGE, useUpdate } from '../composables/useUpdate'
import { useUiLanguage } from '../composables/useUiLanguage'

const { t } = useUiLanguage()
const { isInstalled, isWindows, update, color, isChecking, status, checkNow, download } = useUpdate()

const text = computed(() => {
  switch (status.value) {
    case 'upToDate': return 'הגרסה המותקנת היא העדכנית ביותר.'
    case 'notReady': return 'יש גרסה חדשה, אבל קובץ ההתקנה עדיין לא מוכן. נא לנסות שוב בעוד כמה דקות.'
    case 'failed': return 'לא ניתן היה לבדוק אם יש עדכון. נא לנסות שוב מאוחר יותר.'
    case 'downloading': return isWindows
      ? 'ההורדה התחילה. כשתסתיים, פתח את קובץ ההתקנה מתיקיית ההורדות.'
      : 'ההורדה התחילה. הקובץ יהיה בתיקיית ההורדות.'
    default: return ''
  }
})
</script>

<style scoped>
.menu-update {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 8px;
  font-size: 13px;
  color: var(--text-secondary);
}
.menu-update button {
  height: 32px;
  padding: 0 12px;
  border: none;
  border-radius: 6px;
  background: none;
  color: var(--text-secondary);
  font: inherit;
  cursor: pointer;
}
.menu-update button:hover:not(:disabled) { background: var(--bg-tertiary); }
.menu-update .update-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border-inline-start: 3px solid var(--update-color);
  background: var(--bg-tertiary);
  color: var(--text-primary);
}
.update-row svg { width: 18px; height: 18px; color: var(--update-color); }
.update-status a, .check-btn { text-decoration: underline; }
.update-status a { color: var(--accent-primary); }
</style>
