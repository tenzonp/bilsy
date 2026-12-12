import { createEffect, For, on, onCleanup } from "solid-js"
import { createStore } from "solid-js/store"
import { prefersReducedMotion } from "@opencode/ui/motion"

const target = ["w", "y", "n", "s", "a"] as const

const choices = ["w", "y", "n", "s", "a"] as const

export function AnimatedWordmark(props: { active: boolean }) {
  const [state, setState] = createStore({ letters: [...target] })
  const timers = new Set<ReturnType<typeof setTimeout>>()

  createEffect(
    on(
      () => props.active,
      (active) => {
        timers.forEach(clearTimeout)
        timers.clear()

        if (!active || prefersReducedMotion()) {
          setState("letters", [...target])

          return
        }

        const starts = target.map(() => choices[Math.floor(Math.random() * choices.length)])
        const settles = target.map(() => 6 + Math.floor(Math.random() * 8))
        const last = Math.max(...settles)
        setState("letters", starts)

        Array.from({ length: last }, (_, index) => index + 1).forEach((tick) => {
          const timer = setTimeout(() => {
            setState(
              "letters",
              target.map((letter, index) =>
                tick >= settles[index] ? letter : choices[Math.floor(Math.random() * choices.length)],
              ),
            )
            timers.delete(timer)
          }, tick * 75)

          timers.add(timer)
        })
      },
    ),
  )

  onCleanup(() => timers.forEach(clearTimeout))

  return (
    <svg class="settings-about-wordmark" viewBox="0 0 144 42" aria-hidden="true">
      <defs>
        <symbol id="settings-about-letter-w" viewBox="0 0 24 42">
          <path d="M0 6H6L9 22L12 11L15 22L18 6H24L19 36H13.5L12 29L10.5 36H5Z" />
        </symbol>
        <symbol id="settings-about-letter-y" viewBox="0 0 24 42">
          <path d="M0 6H7L12 17L17 6H24L15.5 19.5V36H8.5V19.5Z" />
        </symbol>
        <symbol id="settings-about-letter-n" viewBox="0 0 24 42">
          <path class="settings-about-letter-shadow" d="M18 36H6V18H18V36Z" />
          <path d="M18 12H6V36H0V6H18V12ZM24 36H18V12H24V36Z" />
        </symbol>
        <symbol id="settings-about-letter-s" viewBox="0 0 24 42">
          <path class="settings-about-letter-shadow" d="M6 12H18V18H6ZM6 24H18V30H6Z" />
          <path d="M0 6H24V12H0ZM0 6H6V24H0ZM0 18H24V24H0ZM18 12H24V36H18ZM0 30H24V36H0Z" />
        </symbol>
        <symbol id="settings-about-letter-a" viewBox="0 0 24 42">
          <path class="settings-about-letter-shadow" d="M12 17L8 26H16Z" />
          <path d="M12 6L24 36H17L15.5 31H8.5L7 36H0Z M12 17L8 26H16Z" />
        </symbol>
      </defs>
      <For each={state.letters}>
        {(letter, index) => <use href={`#settings-about-letter-${letter}`} x={index() * 30} width="24" height="42" />}
      </For>
    </svg>
  )
}
