import { computed, ref } from 'vue'

/**
 * A newer version of the installed tutor, shown as Kitvei HaKodesh shows its own
 * (KleiKodeshProject: useUpdateNavState.ts, appNavUpdateItem.ts): a dot on the menu button
 * and a row in the menu, blue, orange after 2 days, red after 7; no window, no dismissal.
 * One difference: a web page cannot run an installer, so the click downloads it.
 */
const REPO = 'KleiKodesh/hebrew-typing-tutor'
export const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`
const WINDOWS = /Windows/.test(navigator.userAgent)
/** The website is always the latest version. */
const IS_INSTALLED = location.protocol === 'file:'

const DAY = 24 * 60 * 60 * 1000
const SEEN_KEY = 'updateSeen'

type Update = { version: string; file: string }
type Release = { tag_name: string; assets: { name: string; browser_download_url: string }[] }

const update = ref<Update | null>(null)
const seenAt = ref(Date.now())
const isChecking = ref(false)
const status = ref<'' | 'upToDate' | 'notReady' | 'failed' | 'downloading'>('')
let checkedAtStart = false

/** When this version was first seen here; the dot's colour follows its age. */
function firstSeen(version: string): number {
  try {
    const seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null')
    if (seen?.version === version) return seen.at
  } catch { /* unreadable: seen now */ }
  localStorage.setItem(SEEN_KEY, JSON.stringify({ version, at: Date.now() }))
  return Date.now()
}

async function readLatest(): Promise<'upToDate' | 'notReady' | ''> {
  const answer = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    cache: 'no-store', signal: AbortSignal.timeout(15000),
  })
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`)
  const release: Release = await answer.json()
  const version = release.tag_name.replace(/^v/, '')
  // Versions are the build's time, every part with the same number of digits: text order is time order.
  if (version <= __TUTOR_VERSION__) return 'upToDate'
  const file = release.assets.find((a) => a.name.endsWith(WINDOWS ? '.exe' : '.html'))
  // The installer is added to a new release a few minutes after it is published.
  if (!file) return 'notReady'
  seenAt.value = firstSeen(version)
  update.value = { version, file: file.browser_download_url }
  return ''
}

/** Asked by the user, so every outcome is said. */
async function checkNow() {
  isChecking.value = true
  status.value = ''
  try {
    status.value = await readLatest()
  } catch {
    status.value = 'failed'
  } finally {
    isChecking.value = false
  }
}

function download() {
  if (!update.value) return
  const link = document.createElement('a')
  link.href = update.value.file
  link.click()
  status.value = 'downloading'
}

const color = computed(() => {
  if (!update.value) return null
  const age = Date.now() - seenAt.value
  return age >= 7 * DAY ? '#d13438' : age >= 2 * DAY ? '#e8871e' : 'var(--accent-primary)'
})

export function useUpdate() {
  // One quiet check each time the tutor is opened; without internet nothing is said.
  if (IS_INSTALLED && !checkedAtStart) {
    checkedAtStart = true
    readLatest().catch(() => {})
  }
  return { isInstalled: IS_INSTALLED, isWindows: WINDOWS, update, color, isChecking, status, checkNow, download }
}
