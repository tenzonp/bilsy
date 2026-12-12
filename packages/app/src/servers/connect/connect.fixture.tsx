import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { createSignal, onMount, Show } from "solid-js"
import type { ServerConnection } from "@/runtime/server/registry"
import { createServerConnectController, type ServerConnectControllerOptions } from "./controller"
import { DialogServer } from "./dialog"
import type { ServerConnectEvent, ServerConnectField, ServerConnectTarget } from "./machine"
import { ConnectServerForm } from "./screen"

export const address = "https://build.example.test"

export const field = (field: ServerConnectField, value: string) => ({ type: "field.changed", field, value }) as const

export const token = (value = "fixture-token") => field("token", value)

export const submit = { type: "submitted" } satisfies ServerConnectEvent

type Preset = {
  events?: ServerConnectEvent[]
  check?: "unreachable" | "pending"
}

type DialogPreset = Preset & { target?: Extract<ServerConnectTarget, { kind: "edit" }>; closed?: boolean }

export function serverLab(preset: DialogPreset = {}) {
  return { render: () => <DialogLab preset={preset} /> }
}

function DialogLab(props: { preset: DialogPreset }) {
  const dialog = useDialog()

  const [saved, setSaved] = createSignal("")

  const open = () => {
    setSaved("")
    void dialog.show(() => (
      <DialogServer
        mode={props.preset.target?.kind ?? "add"}
        onSave={(server) => setSaved(server.displayName ?? server.http.url)}
        createForm={(dialog) =>
          createPreviewForm(
            { ...dialog, target: props.preset.target ?? { kind: "add" }, removeTabs() {} },
            props.preset,
          )
        }
      />
    ))
  }

  onMount(() => {
    if (!props.preset.closed) open()
  })

  return (
    <div class="flex flex-col items-start gap-3">
      <Button variant="neutral" onClick={open}>
        Open {props.preset.target?.kind ?? "add"} server dialog
      </Button>
      <Show when={saved()}>{(name) => <p role="status">Saved {name()} in this preview.</p>}</Show>
    </div>
  )
}

export function screenLab(preset: Preset & { url?: string } = {}) {
  return { render: () => <ScreenLab preset={preset} /> }
}

function ScreenLab(props: { preset: Preset & { url?: string } }) {
  const [connected, setConnected] = createSignal("")

  // On success the app routes away. In the lab show the saved address and let the next run start with a fresh form.
  const Screen = () => {
    const form = createPreviewForm(
      { surface: "screen", target: { kind: "connect", url: props.preset.url } },
      props.preset,
      (server) => setConnected(server.http.url),
    )

    return <ConnectServerForm form={form} />
  }

  return (
    <div class="flex h-dvh max-h-full min-h-0 w-full flex-col bg-v2-background-bg-base">
      <Show when={connected()} fallback={<Screen />}>
        {(url) => (
          <div class="m-auto flex flex-col items-center gap-3 p-4">
            <p role="status">Connected to {url()} in this preview.</p>
            <Button variant="neutral" onClick={() => setConnected("")}>
              Connect again
            </Button>
          </div>
        )}
      </Show>
    </div>
  )
}

function createPreviewForm(
  options: ServerConnectControllerOptions,
  preset: Preset,
  onSave?: (server: ServerConnection.Http) => void,
) {
  const pending = new Promise<never>(() => {})

  let check = preset.check

  const form = createServerConnectController(options, {
    pageHref: "https://lab.example.test",
    servers: {
      list: [],
      add(server) {
        onSave?.(server)

        return server
      },
      remove() {},
    },
    check: async () => {
      if (check === "pending") return pending

      if (check === "unreachable") {
        check = undefined

        return { type: "unreachable" }
      }

      await new Promise<void>((resolve) => setTimeout(resolve, 700))

      return { type: "healthy" }
    },
  })

  preset.events?.forEach(form.dispatch)

  return form
}
