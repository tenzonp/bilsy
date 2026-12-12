import { createEffect, Show } from "solid-js"
import { Button } from "@opencode/ui/button"
import { Wordmark } from "@opencode/ui/wordmark"
import { useLanguage } from "@/runtime/i18n/language"
import { createServerConnectController } from "./controller"
import { DEFAULT_SERVER_URL } from "./machine"
import { SupabaseAuthPanel } from "./supabase-auth"
import "./screen.css"

/**
 * Where a fresh sign-in connects when no server is saved: the deployment's configured server, or this page's own
 * origin when the backend serves the app in production. Dev and the hosted app (which has no server of its own)
 * fall back to the local backend address.
 */
function defaultServerUrl() {
  const configured = import.meta.env.VITE_OPENCODE_DEFAULT_SERVER_URL

  if (configured) return configured

  if (import.meta.env.VITE_OPENCODE_SERVER_MODE === "none") return DEFAULT_SERVER_URL

  if (!import.meta.env.DEV) return globalThis.location.origin

  return DEFAULT_SERVER_URL
}

export function ConnectServerScreen(props: { url?: string } = {}) {
  // Read once: the screen leaves when the server it signs in to answers, so its address does not change while it shows.
  const form = createServerConnectController({
    surface: "screen",
    target: { kind: "connect", url: props.url ?? defaultServerUrl() },
  })

  return <ConnectServerForm form={form} />
}

export function ConnectServerForm(props: { form: ReturnType<typeof createServerConnectController> }) {
  const language = useLanguage()

  const form = props.form

  const view = form.view

  // Signing in is the whole job here: the address is the local default (or the saved server's), so a fresh token
  // connects immediately instead of asking for a second click. A failed check keeps the token and the Connect
  // button, which retries by hand; the guard stops the effect from retrying on its own.
  let connectingFor: string | undefined
  createEffect(() => {
    const token = view().draft.token

    if (!token) {
      connectingFor = undefined

      return
    }

    if (connectingFor === token) return
    connectingFor = token
    form.dispatch({ type: "submitted" })
  })

  return (
    <main data-component="connect-server" class="server-connect-page" aria-labelledby="server-connect-title">
      <div class="server-connect-card">
        <aside class="server-connect-hero">
          <div class="server-connect-brand" role="img" aria-label="OpenCode">
            <Wordmark muted={false} />
          </div>
          <div class="server-connect-hero-copy">
            <p>{language.t("server.connect.hero.eyebrow")}</p>
            <p class="server-connect-hero-title">{language.t("server.connect.hero.title")}</p>
          </div>
        </aside>
        <section class="server-connect-main">
          <SupabaseAuthPanel
            variant="screen"
            idPrefix="server-connect"
            disabled={view().disabled}
            onToken={(token) => form.dispatch({ type: "field.changed", field: "token", value: token ?? "" })}
          />
          <Show when={view().error}>
            <p id="server-connect-error" class="server-connect-error" role="alert">
              {view().error}
            </p>
          </Show>
          <Show when={view().draft.token}>
            <Button
              type="button"
              variant="contrast"
              size="large"
              class="w-full"
              disabled={!view().canSubmit}
              onClick={() => form.dispatch({ type: "submitted" })}
            >
              {language.t(view().busy ? "dialog.server.add.checking" : "server.connect.button")}
            </Button>
          </Show>
        </section>
      </div>
    </main>
  )
}
