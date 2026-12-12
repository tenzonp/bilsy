import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { TextInput } from "@opencode/ui/text-input"
import { createSignal, onCleanup, onMount, Show } from "solid-js"
import { createStore } from "solid-js/store"
import { useLanguage } from "@/runtime/i18n/language"
import { isSupabaseConfigured, supabaseAuth } from "@/runtime/server/supabase"
import {
  selectSupabaseAuthView,
  startSupabaseAuth,
  transitionSupabaseAuth,
  type SupabaseAuthEvent,
  type SupabaseAuthState,
} from "./auth-machine"

/**
 * Supabase sign-in for the connect forms: Google/GitHub OAuth (full-page redirect back to this origin) or
 * email + password. A settled session hands its access token up through `onToken`; the connect machine treats that
 * token as the server credential and the runtime resolves a fresh one per request, so the snapshot taken here only
 * proves sign-in happened.
 *
 * The `screen` variant is the full-page sign-in card (heading, fields, then social buttons under a divider);
 * `inline` is the compact version inside the add/edit-server dialog (social buttons first).
 */
export function SupabaseAuthPanel(props: {
  idPrefix: string
  variant?: "inline" | "screen"
  disabled?: boolean
  onToken: (token: string | undefined) => void
}) {
  const language = useLanguage()
  const [authState, setAuthState] = createSignal<SupabaseAuthState>(startSupabaseAuth())

  const [form, setForm] = createStore<{ email: string; password: string; mode: "signin" | "signup" }>({
    email: "",
    password: "",
    mode: "signin",
  })

  let attempt = 0
  let disposed = false

  const dispatch = (event: SupabaseAuthEvent) => {
    if (disposed) return
    const next = transitionSupabaseAuth(authState(), event)

    if (next !== authState()) setAuthState(next)
  }

  const view = () => selectSupabaseAuthView(authState())
  const busy = () => view().busy || props.disabled === true
  const configured = isSupabaseConfigured()
  const auth = supabaseAuth()
  const screen = () => props.variant === "screen"

  onMount(() => {
    if (!auth) return
    void auth.auth.getSession().then(({ data }) => {
      if (data.session) {
        dispatch({ type: "session.found", email: data.session.user.email })
        props.onToken(data.session.access_token)

        return
      }

      props.onToken(undefined)
    })

    const subscription = auth.auth.onAuthStateChange((_event, session) => {
      if (session) {
        dispatch({ type: "session.found", email: session.user.email })
        props.onToken(session.access_token)

        return
      }

      dispatch({ type: "session.lost" })
      props.onToken(undefined)
    })

    onCleanup(() => subscription.data.subscription.unsubscribe())
  })

  onCleanup(() => {
    disposed = true
  })

  const oauth = async (provider: "google" | "github") => {
    if (!auth || busy()) return
    const current = ++attempt
    dispatch({ type: "request.started", attempt: current })

    const { error } = await auth.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${globalThis.location.origin}/` },
    })

    // On success the browser leaves for the provider; only a failure (for example a provider Supabase has not
    // enabled) settles back here.
    if (error) dispatch({ type: "request.failed", attempt: current, message: error.message })
  }

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()

    if (!auth || busy()) return
    const current = ++attempt
    dispatch({ type: "request.started", attempt: current })

    if (form.mode === "signin") {
      const { data, error } = await auth.auth.signInWithPassword({ email: form.email, password: form.password })

      if (error) dispatch({ type: "request.failed", attempt: current, message: error.message })
      else dispatch({ type: "request.succeeded", attempt: current, email: data.user.email })

      return
    }

    const { data, error } = await auth.auth.signUp({
      email: form.email,
      password: form.password,
      options: { emailRedirectTo: `${globalThis.location.origin}/` },
    })

    if (error) dispatch({ type: "request.failed", attempt: current, message: error.message })
    else if (data.session) dispatch({ type: "request.succeeded", attempt: current, email: data.user?.email })
    else dispatch({ type: "request.confirm-email", attempt: current })
  }

  const signOut = async () => {
    if (!auth) return
    await auth.auth.signOut()
    dispatch({ type: "session.lost" })
    props.onToken(undefined)
    setForm("password", "")
  }

  const emailID = `${props.idPrefix}-supabase-email`
  const passwordID = `${props.idPrefix}-supabase-password`

  const socials = () => (
    <div class="flex w-full min-w-0 gap-3">
      <Button
        type="button"
        variant="neutral"
        size="large"
        class="flex-1"
        disabled={busy()}
        onClick={() => void oauth("google")}
      >
        <span aria-hidden="true" class="font-semibold">
          G
        </span>
        {language.t(screen() ? "server.connect.supabase.googleShort" : "server.connect.supabase.google")}
      </Button>
      <Button
        type="button"
        variant="neutral"
        size="large"
        class="flex-1"
        disabled={busy()}
        onClick={() => void oauth("github")}
      >
        <Icon name="github" aria-hidden="true" />
        {language.t(screen() ? "server.connect.supabase.githubShort" : "server.connect.supabase.github")}
      </Button>
    </div>
  )

  const divider = () => (
    <div class="flex w-full items-center gap-3" aria-hidden="true">
      <span class="h-px flex-1 bg-[var(--v2-border-border-base)]" />
      <span class="text-[13px] text-v2-text-text-faint">{language.t("server.connect.supabase.or")}</span>
      <span class="h-px flex-1 bg-[var(--v2-border-border-base)]" />
    </div>
  )

  const fields = () => (
    <>
      <div class="flex w-full min-w-0 flex-col gap-2">
        <label for={emailID}>
          {language.t(screen() ? "server.connect.supabase.yourEmail" : "server.connect.supabase.email")}
        </label>
        <TextInput
          id={emailID}
          name="email"
          type="email"
          autocomplete="email"
          appearance="large"
          class="!w-full self-stretch"
          value={form.email}
          disabled={busy()}
          onInput={(event) => setForm("email", event.currentTarget.value)}
        />
      </div>
      <div class="flex w-full min-w-0 flex-col gap-2">
        <label for={passwordID}>
          {language.t(
            screen() && form.mode === "signup"
              ? "server.connect.supabase.createPassword"
              : "server.connect.supabase.password",
          )}
        </label>
        <TextInput
          id={passwordID}
          name="password"
          type="password"
          autocomplete={form.mode === "signin" ? "current-password" : "new-password"}
          appearance="large"
          class="!w-full self-stretch"
          value={form.password}
          disabled={busy()}
          onInput={(event) => setForm("password", event.currentTarget.value)}
        />
      </div>
      <Show when={view().error}>{(message) => <p role="alert">{message()}</p>}</Show>
      <Show when={view().confirmEmail}>
        <p role="status">{language.t("server.connect.supabase.confirmEmail")}</p>
      </Show>
    </>
  )

  const submitButton = () => (
    <Button
      type="submit"
      variant={screen() ? "contrast" : "neutral"}
      size="large"
      class={screen() ? "w-full" : undefined}
      disabled={busy()}
    >
      {language.t(
        view().busy
          ? "server.connect.supabase.working"
          : form.mode === "signin"
            ? "server.connect.supabase.signIn"
            : "server.connect.supabase.signUp",
      )}
    </Button>
  )

  const toggle = () => (
    <div class="flex flex-wrap items-center justify-center gap-1 text-[13px]">
      <span class="text-v2-text-text-faint">
        {language.t(form.mode === "signin" ? "server.connect.supabase.useSignUp" : "server.connect.supabase.useSignIn")}
      </span>
      <Button
        type="button"
        variant="ghost-muted"
        disabled={busy()}
        onClick={() => setForm("mode", form.mode === "signin" ? "signup" : "signin")}
      >
        {language.t(form.mode === "signin" ? "server.connect.supabase.signUp" : "server.connect.supabase.signIn")}
      </Button>
    </div>
  )

  return (
    <Show
      when={configured}
      fallback={
        <p class="text-[13px] text-v2-text-text-muted" role="status">
          {language.t("server.connect.supabase.unconfigured")}
        </p>
      }
    >
      <Show
        when={view().signedIn}
        fallback={
          <form class="flex w-full min-w-0 flex-col gap-4" onSubmit={(event) => void submit(event)}>
            <Show when={screen()}>
              <div class="flex flex-col gap-2">
                <span class="auth-asterisk" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="22"
                    height="22"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.4"
                    stroke-linecap="round"
                  >
                    <path d="M12 2v20M4.2 6.2l15.6 11.6M19.8 6.2L4.2 17.8" />
                  </svg>
                </span>
                <h1 id={`${props.idPrefix}-title`} class="auth-screen-title">
                  {language.t(
                    form.mode === "signin"
                      ? "server.connect.supabase.signInTitle"
                      : "server.connect.supabase.createTitle",
                  )}
                </h1>
                <p class="text-[13px] leading-[var(--line-height-base)] text-v2-text-text-muted">
                  {language.t(
                    form.mode === "signin"
                      ? "server.connect.supabase.signInDescription"
                      : "server.connect.supabase.createDescription",
                  )}
                </p>
              </div>
            </Show>
            <Show when={!screen()}>{socials()}</Show>
            <Show when={!screen()}>{divider()}</Show>
            {fields()}
            {submitButton()}
            <Show when={screen()}>{divider()}</Show>
            <Show when={screen()}>{socials()}</Show>
            {toggle()}
          </form>
        }
      >
        <Show
          when={screen()}
          fallback={
            <div class="flex w-full min-w-0 items-center justify-between gap-2">
              <p class="min-w-0 truncate text-[13px]">
                {language.t("server.connect.supabase.signedIn")}
                <Show when={view().email}>{(email) => <>: {email()}</>}</Show>
              </p>
              <Button type="button" variant="ghost-muted" disabled={busy()} onClick={() => void signOut()}>
                {language.t("server.connect.supabase.signOut")}
              </Button>
            </div>
          }
        >
          <div class="flex w-full flex-col gap-3">
            <h1 id={`${props.idPrefix}-title`} class="auth-screen-title">
              {language.t("server.connect.supabase.signedInTitle")}
            </h1>
            <Show when={view().email}>
              {(email) => <p class="min-w-0 truncate text-[13px] text-v2-text-text-muted">{email()}</p>}
            </Show>
            <Button type="button" variant="neutral" size="large" disabled={busy()} onClick={() => void signOut()}>
              {language.t("server.connect.supabase.signOut")}
            </Button>
          </div>
        </Show>
      </Show>
    </Show>
  )
}
