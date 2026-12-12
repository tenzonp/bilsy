import { type ComponentProps } from "solid-js"

// One petal of the Wynsa flower, drawn from the centre of a 20x20 box to its tip.
const PETAL = "M10 10C7.2 7.8 7.2 3.8 10 1.2C12.8 3.8 12.8 7.8 10 10Z"

const PETALS = [0, 45, 90, 135, 180, 225, 270, 315]

export const Mark = (props: { class?: string }) => {
  return (
    <svg
      data-component="logo-mark"
      classList={{ [props.class ?? ""]: !!props.class }}
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g data-slot="logo-logo-mark-o" fill="var(--icon-strong-base)">
        {PETALS.map((angle) => (
          <path d={PETAL} transform={`rotate(${angle} 10 10)`} />
        ))}
      </g>
    </svg>
  )
}

export const Splash = (props: Pick<ComponentProps<"svg">, "ref" | "class">) => {
  return (
    <svg
      ref={props.ref}
      data-component="logo-splash"
      classList={{ [props.class ?? ""]: !!props.class }}
      viewBox="0 0 80 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g data-slot="logo-logo-mark-o" transform="translate(15 25) scale(2.5)" fill="var(--icon-strong-base)">
        {PETALS.map((angle) => (
          <path d={PETAL} transform={`rotate(${angle} 10 10)`} />
        ))}
      </g>
    </svg>
  )
}

export const Logo = (props: { class?: string }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 144 42"
      fill="none"
      classList={{ [props.class ?? ""]: !!props.class }}
    >
      <g>
        <path d="M0 6H6L9 22L12 11L15 22L18 6H24L19 36H13.5L12 29L10.5 36H5Z" fill="var(--icon-base)" />
        <path d="M54 6H47L42 17L37 6H30L38.5 19.5V36H45.5V19.5Z" fill="var(--icon-base)" />
        <path d="M78 36H66V18H78V36Z" fill="var(--icon-weak-base)" />
        <path d="M78 12H66V36H60V6H78V12ZM84 36H78V12H84V36Z" fill="var(--icon-base)" />
        <path d="M96 12H108V18H96Z" fill="var(--icon-weak-base)" />
        <path d="M96 24H108V30H96Z" fill="var(--icon-weak-base)" />
        <path
          d="M90 6H114V12H90ZM90 6H96V24H90ZM90 18H114V24H90ZM108 12H114V36H108ZM90 30H114V36H90Z"
          fill="var(--icon-strong-base)"
        />
        <path d="M132 17L128 26H136Z" fill="var(--icon-weak-base)" />
        <path d="M132 6L144 36H137L135.5 31H128.5L127 36H120Z M132 17L128 26H136Z" fill="var(--icon-strong-base)" />
      </g>
    </svg>
  )
}
