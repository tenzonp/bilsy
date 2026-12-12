import { Button } from "@opencode/ui/button"
import { createEffect, createMemo, createSignal, on, onCleanup, onMount, Show } from "solid-js"
import type { Session } from "@supabase/supabase-js"
import { useLanguage } from "@/runtime/i18n/language"
import { isSupabaseConfigured, supabaseAuth } from "@/runtime/server/supabase"
import { SettingsList } from "../list"
import { SettingsRow } from "../row"
import { PROFILE_PLANS, profileView, type ProfilePlan, type ProfileRow } from "./model"

/**
 * The signed-in user's profile, read from the `profiles` table in Supabase (RLS lets a user read only their own
 * row; the row is created by a trigger on signup and backfilled for existing accounts). Plan and credits change
 * only through the database — this page never writes them.
 */
export function SettingsProfile() {
  const language = useLanguage()
  const auth = supabaseAuth()
  const configured = isSupabaseConfigured()
  const [session, setSession] = createSignal<Session | null | undefined>(undefined)

  onMount(() => {
    if (!auth) {
      setSession(null)

      return
    }

    void auth.auth.getSession().then(({ data }) => setSession(data.session))

    const subscription = auth.auth.onAuthStateChange((_event, next) => setSession(next))
    onCleanup(() => subscription.data.subscription.unsubscribe())
  })

  type LoadState =
    | { readonly status: "loading" }
    | { readonly status: "ready"; readonly row: ProfileRow | null }
    | { readonly status: "error"; readonly message: string }

  const [load, setLoad] = createSignal<LoadState>({ status: "loading" })

  createEffect(
    on(session, (current) => {
      if (!current || !auth) return

      let cancelled = false
      setLoad({ status: "loading" })
      void auth
        .from("profiles")
        .select("email,display_name,plan,credits,credits_used,created_at")
        .eq("user_id", current.user.id)
        .maybeSingle()
        .then(({ data, error }) => {
          if (cancelled) return

          if (error) {
            setLoad({ status: "error", message: error.message })

            return
          }

          // SAFETY: the select above lists exactly ProfileRow's columns from the profiles table this app owns
          // (see the create_profiles migration); a missing row comes back as null.
          setLoad({ status: "ready", row: data as ProfileRow | null })
        })

      onCleanup(() => {
        cancelled = true
      })
    }),
  )

  const view = createMemo(() => {
    const current = session()
    const state = load()

    if (!current || state.status !== "ready") return undefined

    return profileView({
      email: current.user.email ?? "",
      name: current.user.user_metadata?.full_name ?? current.user.user_metadata?.name,
      createdAt: current.user.created_at,
      row: state.row,
    })
  })

  const loadError = createMemo(() => {
    const state = load()

    return state.status === "error" ? state.message : undefined
  })

  const memberSince = (iso: string) =>
    iso ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(iso)) : "—"

  const value = (text: string) => <span class="font-medium">{text}</span>

  const planKeys = {
    free: "settings.profile.plan.free",
    team: "settings.profile.plan.team",
    ultimate: "settings.profile.plan.ultimate",
  } as const

  const planLabel = (plan: ProfilePlan) => language.t(planKeys[plan])

  const planAvatarBg = {
    free: "var(--v2-background-bg-layer-02)",
    team: "var(--v2-avatar-bg-orange)",
    ultimate: "var(--v2-avatar-bg-yellow)",
  } as const

  const planAccent = {
    free: "var(--v2-border-border-base)",
    team: "var(--v2-avatar-border-orange)",
    ultimate: "var(--v2-avatar-border-yellow)",
  } as const

  return (
    <div class="settings-tab-body flex flex-col gap-6">
      <h2 class="settings-tab-title">{language.t("settings.tab.profile")}</h2>
      <Show
        when={configured}
      fallback={
        <p class="text-[13px] leading-[var(--line-height-base)] text-v2-text-text-muted" role="status">
          {language.t("settings.profile.unconfigured")}
        </p>
      }
    >
      <Show
        when={session() !== undefined}
        fallback={<p class="text-[13px] text-v2-text-text-muted">{language.t("common.loading")}</p>}
      >
        <Show
          when={session()}
          fallback={
            <p class="text-[13px] leading-[var(--line-height-base)] text-v2-text-text-muted" role="status">
              {language.t("settings.profile.signInRequired")}
            </p>
          }
        >
          <Show
            when={view()}
            fallback={
              <Show
                when={loadError()}
                fallback={<p class="text-[13px] text-v2-text-text-muted">{language.t("common.loading")}</p>}
              >
                {(message) => <p role="alert">{message()}</p>}
              </Show>
            }
          >
            {(current) => (
              <div class="flex w-full min-w-0 flex-col gap-6">
                <div class="flex items-center gap-4">
                  <div
                    aria-hidden="true"
                    class="grid size-14 shrink-0 place-items-center rounded-full text-[18px] font-semibold"
                    style={{
                      background: planAvatarBg[current().plan],
                      color: current().plan === "free" ? "var(--v2-text-text-base)" : "var(--v2-avatar-fg)",
                      border: "1px solid var(--v2-border-border-base)",
                    }}
                  >
                    {current().initials}
                  </div>
                  <div class="flex min-w-0 flex-col gap-1">
                    <p class="truncate text-[16px] leading-[var(--line-height-base)] font-semibold">{current().name}</p>
                    <p class="truncate text-[13px] leading-[var(--line-height-compact)] text-v2-text-text-muted">
                      {current().email}
                    </p>
                    <span
                      class="w-fit rounded-full border px-2 py-0.5 text-[12px] leading-[var(--line-height-compact)] font-medium"
                      style={{
                        "border-color": planAccent[current().plan],
                        color: current().plan === "free" ? "var(--v2-text-text-muted)" : planAccent[current().plan],
                      }}
                    >
                      {planLabel(current().plan)}
                    </span>
                  </div>
                </div>
                <SettingsList>
                  <SettingsRow
                    title={language.t("settings.profile.email")}
                    description={language.t("settings.profile.email.description")}
                  >
                    {value(current().email)}
                  </SettingsRow>
                  <SettingsRow
                    title={language.t("settings.profile.memberSince")}
                    description={language.t("settings.profile.memberSince.description")}
                  >
                    {value(memberSince(current().memberSince))}
                  </SettingsRow>
                  <SettingsRow
                    title={language.t("settings.profile.plan")}
                    description={language.t("settings.profile.plan.description")}
                  >
                    {value(planLabel(current().plan))}
                  </SettingsRow>
                  <SettingsRow
                    title={language.t("settings.profile.credits")}
                    description={language.t("settings.profile.credits.description")}
                  >
                    {value(current().credits.toLocaleString())}
                  </SettingsRow>
                  <SettingsRow
                    title={language.t("settings.profile.creditsUsed")}
                    description={language.t("settings.profile.creditsUsed.description")}
                  >
                    {value(current().creditsUsed.toLocaleString())}
                  </SettingsRow>
                </SettingsList>
                <div class="flex flex-col gap-2">
                  <p class="text-[13px] leading-[var(--line-height-compact)] font-medium">
                    {language.t("settings.profile.plans.title")}
                  </p>
                  <SettingsList>
                    {PROFILE_PLANS.map((plan) => (
                      <SettingsRow
                        title={planLabel(plan.id)}
                        description={language.plural("settings.profile.plans.credits", plan.credits, {
                          count: plan.credits.toLocaleString(),
                        })}
                      >
                        {current().plan === plan.id ? (
                          value(language.t("settings.profile.plan.current"))
                        ) : (
                          <span aria-hidden="true" />
                        )}
                      </SettingsRow>
                    ))}
                  </SettingsList>
                </div>
                <div>
                  <Button type="button" variant="neutral" onClick={() => void auth?.auth.signOut()}>
                    {language.t("settings.profile.signOut")}
                  </Button>
                </div>
              </div>
            )}
          </Show>
        </Show>
      </Show>
      </Show>
    </div>
  )
}
