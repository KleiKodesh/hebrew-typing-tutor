<template>
  <div class="input-block">
    <div class="section exercise-section">
      <div
        v-if="!isHidden"
        class="tunnel"
        ref="tunnelEl"
        dir="rtl"
        v-html="displayText"
      ></div>
      <div v-else class="sample-hidden">
        <span class="hidden-msg">{{ t('הטקסט מוסתר — הקלד מהזיכרון') }}</span>
        <a href="#" class="show-text-link" @click.prevent="$emit('reveal')">{{ t('הצג שוב') }}</a>
      </div>
      <button
        v-if="canHide"
        type="button"
        class="hide-btn"
        :class="{ on: hideOn }"
        :aria-pressed="hideOn"
        :aria-label="t('הסתרת הטקסט')"
        :title="t(hideOn ? 'הצג את הטקסט' : 'הסתר את הטקסט והקלד מהזיכרון')"
        @click="$emit('toggle-hide')"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M2 12s3-8 10-8 10 8 10 8-3 8-10 8-10-8-10-8z" /><circle cx="12" cy="12" r="3" />
          <path v-if="hideOn" d="M3 3l18 18" />
        </svg>
      </button>
    </div>
    <textarea
      id="typing-input"
      ref="inputEl"
      class="fluent-input"
      :class="{ 'placeholder-ltr': language === 'en' }"
      :value="modelValue"
      @input="onInput"
      @mousedown="onMouseDown"
      @drop.prevent
      :placeholder="placeholderText('הקלד כאן...')"
      dir="rtl"
      spellcheck="false"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="off"
    ></textarea>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
import { useCaretAtEnd } from './useCaretAtEnd'
import { useUiLanguage } from '../composables/useUiLanguage'

// Typed text is always Hebrew (RTL), but the placeholder is in the UI language:
// an English placeholder must read LTR, or its trailing dots land on the left.
const { t, language } = useUiLanguage()
// The box is dir=rtl for Hebrew typing. Chromium ignores 'direction' on ::placeholder,
// so an English placeholder ends with a left-to-right mark (U+200E): the trailing
// dots then stay after the words ("Type here...", not "...Type here").
const placeholderText = (he: string) => language.value === 'en' ? t(he) + '\u200E' : t(he)

const props = defineProps<{
  modelValue?: string
  displayText?: string
  isHidden?: boolean
  canHide?: boolean
  hideOn?: boolean
}>()

const emit = defineEmits(['update:modelValue', 'input', 'reveal', 'toggle-hide'])

const inputEl = ref<HTMLTextAreaElement | null>(null)
const { onMouseDown } = useCaretAtEnd(inputEl, () => props.modelValue)

function onInput(e: Event) {
  emit('update:modelValue', (e.target as HTMLTextAreaElement).value)
  emit('input', e)
}


// ── Focus management ──────────────────────────────────────────────────────────
const focusInput = async () => {
  await nextTick()
  inputEl.value?.focus()
}

defineExpose({ focusInput })

// ── Tunnel scrolling ──────────────────────────────────────────────────────────
const tunnelEl = ref<HTMLElement | null>(null)

const ANCHOR_RATIO = 0.35

watch(
  () => props.displayText,
  async () => {
    await nextTick()
    const el = tunnelEl.value
    if (!el) return
    const current = el.querySelector<HTMLElement>('span.current')
    if (!current) {
      el.scrollLeft = 0
      return
    }

    // getBoundingClientRect is safe here: we're only SETTING scrollLeft,
    // never reading it back into the calculation — no feedback loop.
    const tunnelRect = el.getBoundingClientRect()
    const spanRect   = current.getBoundingClientRect()

    const anchorX    = tunnelRect.right - tunnelRect.width * ANCHOR_RATIO
    const spanCentreX = spanRect.left + spanRect.width / 2

    el.scrollLeft += spanCentreX - anchorX
  },
  { immediate: true }
)
</script>

<style scoped>
.input-block {
  display: flex;
  flex-direction: column;
  gap: 0;
  flex-shrink: 0;
  height: auto;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-secondary);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-shadow: var(--shadow-sm);
  overflow: hidden;
}

.sample-hidden {
  font-size: 14px;
  color: var(--text-tertiary);
  padding: 12px 16px;
  font-style: italic;
  text-align: center;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.section {
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 0;
}

/* The strip and, at its end, the button that hides it */
.exercise-section { flex-direction: row; align-items: center; direction: rtl; }
.exercise-section > :first-child { flex: 1 1 0; min-width: 0; }
.hide-btn {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  margin: 0 8px;
  padding: 6px;
  border: none;
  border-radius: 6px;
  background: none;
  color: var(--text-tertiary);
  cursor: pointer;
}
.hide-btn:hover { background: var(--bg-tertiary); }
.hide-btn.on { color: var(--accent-primary); background: color-mix(in srgb, var(--accent-primary) 12%, transparent); }
.hide-btn svg { display: block; width: 100%; height: 100%; }

/* ── Tunnel strip ── */
.tunnel {
  color: var(--text-secondary);
  font-size: 16px;
  padding: 12px 14px;
  height: 56px;
  overflow-x: scroll;
  overflow-y: hidden;
  scroll-behavior: smooth;
  white-space: nowrap;
  display: flex;
  align-items: center;
  scrollbar-width: none;
  direction: rtl;
}

.tunnel::-webkit-scrollbar { display: none; }

.fluent-input {
  width: 100%;
  height: 64px;
  resize: none;
  padding: 14px 14px;
  font-size: 18px;
  line-height: 1.5;
  border-radius: 0 0 8px 8px;
  border: none;
  border-top: 1px solid var(--border-subtle);
  background: var(--bg-primary);
  color: var(--text-primary);
  outline: none;
  font-family: inherit;
  transition: box-shadow 180ms ease;
  overflow: hidden;
}

.fluent-input:focus {
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent-primary) 16%, transparent);
  border-color: color-mix(in srgb, var(--accent-primary) 28%, transparent);
  background: var(--bg-primary);
}

.fluent-input::placeholder { color: var(--text-tertiary); }
.fluent-input.placeholder-ltr::placeholder { text-align: left; }

.hidden-msg { display: inline-flex; align-items: center; height: 56px; }
.show-text-link {
  margin-inline-start: 12px;
  color: var(--accent-primary);
  text-decoration: none;
  font-weight: 400;
  cursor: pointer;
  background: none;
  border: none;
  padding: 0;
  display: inline-flex;
  align-items: center;
  line-height: normal;
}
.show-text-link:focus, .show-text-link:hover { outline: none; text-decoration: none; }

:deep(span.current) {
  background: var(--accent-primary);
  color: var(--on-accent);
  white-space: nowrap;
}

:deep(span.correct) {
  color: var(--success-color);
  white-space: nowrap;
}

:deep(span.wrong) {
  color: var(--error-color);
  text-decoration: underline wavy rgba(239, 68, 68, 0.28);
  white-space: nowrap;
}
</style>
