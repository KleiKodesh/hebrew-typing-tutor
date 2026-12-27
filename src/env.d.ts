/// <reference types="vite/client" />

/** The version of this build (vite.config.ts), e.g. 026.12.27.23.28 */
declare const __TUTOR_VERSION__: string

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

declare module 'virtual:stages' {
  import type { Stage } from './TypingTutor/UseTyping'
  export const stages: Stage[] | Promise<Stage[]>
}
declare module 'virtual:intro-slides' {
  interface IntroSlide {
    title: string
    body: string
  }
  export const introSlides: IntroSlide[] | Promise<IntroSlide[]>
}
