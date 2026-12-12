/** One row of `public.profiles` in Supabase, as the signed-in user may read it under RLS. */
export type ProfileRow = {
  readonly email: string
  readonly display_name: string | null
  readonly plan: string
  readonly credits: number
  readonly credits_used: number
  readonly created_at: string
}

export type ProfilePlan = "free" | "team" | "ultimate"

/** The plans this deployment grants from its own backend (stored on the profile row): free, team, and the top tier. */
export const PROFILE_PLANS: ReadonlyArray<{ readonly id: ProfilePlan; readonly credits: number }> = [
  { id: "free", credits: 100 },
  { id: "team", credits: 10000 },
  { id: "ultimate", credits: 100000 },
]

export type ProfileView = {
  readonly name: string
  readonly email: string
  readonly initials: string
  readonly plan: ProfilePlan
  readonly credits: number
  readonly creditsUsed: number
  /** ISO timestamp the account was created, from Supabase Auth (the profile row's own time is only a fallback). */
  readonly memberSince: string
}

function planOf(value: string | undefined): ProfilePlan {
  return value === "ultimate" || value === "team" ? value : "free"
}

export function profileView(input: {
  readonly email: string
  readonly name?: string | null
  readonly createdAt?: string | null
  readonly row: ProfileRow | null
}): ProfileView {
  const row = input.row
  const name = row?.display_name?.trim() || input.name?.trim() || input.email.split("@")[0] || input.email
  const words = name.split(/\s+/).filter(Boolean)

  const initials = (
    words
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? "")
      .join("") ||
    name[0]?.toUpperCase() ||
    "?"
  ).slice(0, 2)

  return {
    name,
    email: row?.email ?? input.email,
    initials,
    plan: planOf(row?.plan),
    credits: row?.credits ?? 0,
    creditsUsed: row?.credits_used ?? 0,
    memberSince: input.createdAt ?? row?.created_at ?? "",
  }
}
