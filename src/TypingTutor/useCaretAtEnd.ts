import { onMounted, onUnmounted, watch } from 'vue'
import type { Ref } from 'vue'

/** Keeps the caret of a typing box at the end of its text: no moving it, no selecting. */
export function useCaretAtEnd(box: Ref<HTMLTextAreaElement | null>, text: () => string | undefined) {
  // A long text keeps its last line in view.
  watch(text, () => { if (box.value) box.value.scrollTop = box.value.scrollHeight }, { flush: 'post' })

  function toEnd() {
    const el = box.value
    if (!el || document.activeElement !== el) return
    const end = el.value.length
    if (el.selectionStart !== end || el.selectionEnd !== end) el.setSelectionRange(end, end)
  }
  onMounted(() => document.addEventListener('selectionchange', toEnd))
  onUnmounted(() => document.removeEventListener('selectionchange', toEnd))

  /** For mousedown: focuses the box without placing the caret or starting a selection. */
  function onMouseDown(e: MouseEvent) {
    e.preventDefault()
    box.value?.focus()
    toEnd()
  }
  return { onMouseDown }
}
