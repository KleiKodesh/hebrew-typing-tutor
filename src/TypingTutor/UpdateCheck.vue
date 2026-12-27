<template>
  <button class="menu-btn" :disabled="checking" @click="check">{{ t(checking ? 'בודק...' : 'בדוק עדכונים') }}</button>
  <div v-if="message" class="update-message" role="status">
    {{ t(message) }}
    <a v-if="failed" :href="RELEASES_PAGE" target="_blank" rel="noopener">{{ t('לעמוד ההורדות') }}</a>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useUiLanguage } from '../composables/useUiLanguage'

const REPO = 'KleiKodesh/hebrew-typing-tutor'
const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`

const { t } = useUiLanguage()
const checking = ref(false)
const failed = ref(false)
const message = ref('')

type Release = { tag_name: string; assets: { name: string; browser_download_url: string }[] }

/** Goes online only here, when the user asks. */
async function check() {
  checking.value = true
  failed.value = false
  message.value = ''
  try {
    const answer = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      cache: 'no-store', signal: AbortSignal.timeout(15000),
    })
    if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`)
    const release: Release = await answer.json()
    // Versions are the build's time, every part with the same number of digits: text order is time order.
    if (release.tag_name.replace(/^v/, '') <= __TUTOR_VERSION__) {
      message.value = 'יש לך את הגרסה האחרונה.'
      return
    }
    const windows = /Windows/.test(navigator.userAgent)
    const file = release.assets.find((a) => a.name.endsWith(windows ? '.exe' : '.html'))
    if (!file) {
      // The installer is added to a new release a few minutes after it is published.
      message.value = 'יש גרסה חדשה, אבל קובץ ההתקנה עדיין לא מוכן. נסה שוב בעוד כמה דקות.'
      return
    }
    const link = document.createElement('a')
    link.href = file.browser_download_url
    link.click()
    message.value = windows
      ? 'יש גרסה חדשה וההורדה התחילה. כשתסתיים, פתח את קובץ ההתקנה מתיקיית ההורדות.'
      : 'יש גרסה חדשה וההורדה התחילה. הקובץ יהיה בתיקיית ההורדות.'
  } catch {
    failed.value = true
    message.value = 'לא הצלחנו לבדוק עדכונים. בדוק את החיבור לאינטרנט.'
  } finally {
    checking.value = false
  }
}
</script>

<style scoped>
/* As the menu's other buttons (its scoped styles do not reach in here). */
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
.update-message {
  flex-basis: 100%;
  color: var(--text-secondary);
  font-size: 14px;
  text-align: center;
}
.update-message a { color: var(--accent-primary); }
</style>
