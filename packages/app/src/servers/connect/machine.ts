import { normalizeServerUrl } from "@/runtime/server/registry"
import type { ServerConnection } from "@/runtime/server/registry"

/**
 * A backstop for a transport that ignores its abort signal. Above the slowest real path: the health check's own
 * 30 s timeout plus its retries.
 */
export const SERVER_CONNECT_TIMEOUT_MS = 75_000

/** Where the connect screen points when it has no saved server to return to: the local dev backend's address. */
export const DEFAULT_SERVER_URL = "http://localhost:4096"

/** The saved server an edit form started from, as it is now. `token` is its stored Supabase access token, if any. */
export type ServerOriginal = {
  readonly url: string
  readonly displayName: string | undefined
  readonly token: string | undefined
  readonly unauthorized: boolean
}

/** What the form saves to: the connect screen, a new server, or an edited one. */
export type ServerConnectTarget =
  | { readonly kind: "connect"; readonly url: string | undefined }
  | { readonly kind: "add" }
  | { readonly kind: "edit"; readonly original: ServerOriginal }

export type ServerConnectDraft = {
  readonly url: string
  readonly name: string
  /** The Supabase access token from the sign-in panel; empty until the user signs in. */
  readonly token: string
}

export type ServerConnectField = "url" | "name" | "token"

export type ServerConnectError =
  | { readonly type: "address-invalid" }
  | { readonly type: "auth-required" }
  | { readonly type: "connection-failed"; readonly url: string }

export type ServerSaveAction =
  | { readonly type: "connect"; readonly http: ServerConnection.HttpBase; readonly displayName: string | undefined }
  | { readonly type: "add"; readonly connection: ServerConnection.Http }
  | { readonly type: "replace"; readonly originalUrl: string; readonly connection: ServerConnection.Http }

type Form = {
  readonly attempt: number
  readonly target: ServerConnectTarget
  readonly draft: ServerConnectDraft
}

/**
 * `submitting` carries the attempt its results must match. `closed` keeps the draft so the dialog shows its values
 * while it animates out, and ignores every later event, so the form closes at most once.
 */
export type ServerConnectState =
  | (Form & { readonly status: "editing"; readonly error?: ServerConnectError })
  | (Form & {
      readonly status: "submitting"
      /** The address a timeout reports, to tell a blocked plain-HTTP address from an unreachable one. */
      readonly fallbackUrl: string
    })
  | (Form & { readonly status: "closed" })

export type ServerConnectEvent =
  | { readonly type: "field.changed"; readonly field: ServerConnectField; readonly value: string }
  | { readonly type: "submitted" }
  | { readonly type: "submit.succeeded"; readonly attempt: number; readonly http: ServerConnection.HttpBase }
  | { readonly type: "submit.failed"; readonly attempt: number; readonly error: ServerConnectError }
  | { readonly type: "submit.timed-out"; readonly attempt: number }
  /** The edited server as the registry lists it now; undefined once it is removed. */
  | { readonly type: "original.synced"; readonly original: ServerOriginal | undefined }
  | { readonly type: "disposed" }

export type ServerConnectEffect =
  | { readonly type: "connect.http"; readonly attempt: number; readonly http: ServerConnection.HttpBase }
  | { readonly type: "timer.start"; readonly attempt: number; readonly timeoutMs: number }
  | { readonly type: "timer.stop" }
  | { readonly type: "save"; readonly action: ServerSaveAction }
  | { readonly type: "close"; readonly saved?: ServerConnection.Http }

export type ServerConnectTransition = {
  readonly state: ServerConnectState
  readonly effects: readonly ServerConnectEffect[]
}

export function startServerConnect(target: ServerConnectTarget): ServerConnectTransition {
  return { state: { status: "editing", attempt: 0, target, draft: initialDraft(target) }, effects: [] }
}

export function transitionServerConnect(state: ServerConnectState, event: ServerConnectEvent): ServerConnectTransition {
  const same = { state, effects: [] }

  if (state.status === "closed") return same

  if (event.type === "disposed") return close(state, state.status === "submitting" ? [stop] : [])

  if (event.type === "original.synced") return synced(state, event.original)

  if (state.status === "submitting") {
    if (
      (event.type !== "submit.succeeded" && event.type !== "submit.failed" && event.type !== "submit.timed-out") ||
      event.attempt !== state.attempt
    )
      return same

    if (event.type === "submit.succeeded") return saved(state, event.http)

    const error: ServerConnectError =
      event.type === "submit.failed" ? event.error : { type: "connection-failed", url: state.fallbackUrl }

    return { state: { ...form(state), status: "editing", error }, effects: [stop] }
  }

  if (event.type === "field.changed") {
    if (state.draft[event.field] === event.value && !state.error) return same

    return { state: editing(state, { ...state.draft, [event.field]: event.value }), effects: [] }
  }

  if (event.type === "submitted") return submit(state, state.draft)

  return same
}

/** The i18n keys a connect error can show. */
export type ServerConnectErrorKey =
  | "server.connect.address.invalid"
  | "server.connect.authRequired"
  | "server.connect.mixedContent"
  | "server.connect.failed"
  | "dialog.server.add.error"

export type ServerConnectViewKey = ServerConnectErrorKey

export type ServerConnectErrorContext = {
  readonly surface: "screen" | "dialog"
  /** Set on the web app, where an HTTPS page cannot reach a plain-HTTP address. */
  readonly pageHref: string | undefined
  readonly t: (key: ServerConnectViewKey) => string
}

export function formatServerConnectError(error: ServerConnectError, context: ServerConnectErrorContext) {
  if (error.type === "address-invalid") return context.t("server.connect.address.invalid")

  if (error.type === "auth-required") return context.t("server.connect.authRequired")

  if (context.pageHref && isMixedContent(context.pageHref, error.url)) return context.t("server.connect.mixedContent")

  return context.t(context.surface === "screen" ? "server.connect.failed" : "dialog.server.add.error")
}

export function selectServerConnectView(state: ServerConnectState, context: ServerConnectErrorContext) {
  return {
    busy: state.status === "submitting",
    disabled: state.status !== "editing",
    canSubmit: state.status === "editing" && state.draft.url.trim().length > 0 && state.draft.token.length > 0,
    signedOut: state.target.kind === "edit" && state.target.original.unauthorized,
    draft: state.draft,
    error: state.status === "editing" && state.error ? formatServerConnectError(state.error, context) : undefined,
  }
}

export type ServerConnectView = ReturnType<typeof selectServerConnectView>

const stop = { type: "timer.stop" } as const

/** Closes the form. */
function close(state: Form, effects: readonly ServerConnectEffect[]): ServerConnectTransition {
  return { state: { ...form(state), status: "closed" }, effects }
}

function initialDraft(target: ServerConnectTarget): ServerConnectDraft {
  if (target.kind !== "edit")
    return { url: target.kind === "connect" ? (target.url ?? DEFAULT_SERVER_URL) : "", name: "", token: "" }

  return {
    url: target.original.url,
    name: target.original.displayName ?? "",
    token: target.original.token ?? "",
  }
}

function form(state: Form): Form {
  return { attempt: state.attempt, target: state.target, draft: state.draft }
}

function editing(state: Form, draft: ServerConnectDraft, error?: ServerConnectError): ServerConnectState {
  return { ...form(state), status: "editing", draft, error }
}

function submit(state: Form, draft: ServerConnectDraft): ServerConnectTransition {
  const url = serverAddress(draft.url)

  if (!url) return { state: editing(state, draft, { type: "address-invalid" }), effects: [] }

  const token = draft.token || undefined

  if (!token) return { state: editing(state, draft, { type: "auth-required" }), effects: [] }

  const original = state.target.kind === "edit" ? state.target.original : undefined

  // Nothing changed: close, unless the server rejects these credentials, so saving checks them and the action that
  // asked for sign-in can continue.
  if (
    original &&
    !original.unauthorized &&
    url === original.url &&
    (draft.name.trim() || undefined) === original.displayName &&
    token === original.token
  )
    return close({ ...state, draft }, [{ type: "close" }])

  const attempt = state.attempt + 1
  const http: ServerConnection.HttpBase = { url, password: token, bearer: true }

  return {
    state: { ...form(state), status: "submitting", attempt, draft, fallbackUrl: url },
    effects: [
      { type: "connect.http", attempt, http },
      { type: "timer.start", attempt, timeoutMs: SERVER_CONNECT_TIMEOUT_MS },
    ],
  }
}

function saved(state: Form, http: ServerConnection.HttpBase): ServerConnectTransition {
  const displayName = state.draft.name.trim() || undefined

  if (state.target.kind === "connect")
    return {
      state: { ...form(state), status: "editing" },
      effects: [stop, { type: "save", action: { type: "connect", http, displayName } }],
    }

  const connection: ServerConnection.Http = { type: "http", displayName, http }
  const original = state.target.kind === "edit" ? state.target.original : undefined

  const action: ServerSaveAction =
    original && original.url !== http.url
      ? { type: "replace", originalUrl: original.url, connection }
      : { type: "add", connection }

  return close(state, [stop, { type: "save", action }, { type: "close", saved: connection }])
}

function synced(
  state: Exclude<ServerConnectState, { status: "closed" }>,
  original: ServerOriginal | undefined,
): ServerConnectTransition {
  if (state.target.kind !== "edit") return { state, effects: [] }

  // The edited server was removed elsewhere: there is nothing left to save to.
  if (!original) return close(state, [...(state.status === "submitting" ? [stop] : []), { type: "close" }])

  const current = state.target.original

  if (
    current.url === original.url &&
    current.displayName === original.displayName &&
    current.token === original.token &&
    current.unauthorized === original.unauthorized
  )
    return { state, effects: [] }

  return { state: { ...state, target: { kind: "edit", original } }, effects: [] }
}

export function serverAddress(value: string) {
  if (value.includes("://") && !/^https?:\/\//.test(value.trim())) return
  const normalized = normalizeServerUrl(value)

  if (!normalized || !URL.canParse(normalized)) return
  const url = new URL(normalized)

  if (url.protocol !== "http:" && url.protocol !== "https:") return

  if (url.username || url.password || url.search || url.hash) return

  return normalized
}

export function isMixedContent(page: string, address: string) {
  if (new URL(page).protocol !== "https:") return false
  const normalized = serverAddress(address)

  if (!normalized) return false
  const url = new URL(normalized)

  if (url.protocol !== "http:") return false
  // Secure Contexts treats loopback HTTP origins as potentially trustworthy.
  const host = url.hostname.replace(/\.$/, "")

  return !(host === "localhost" || host.endsWith(".localhost") || host === "[::1]" || /^127(?:\.\d+){3}$/.test(host))
}
