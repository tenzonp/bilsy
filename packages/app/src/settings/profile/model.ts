/** One row of `public.profiles` in Supabase, as the signed-in user may read it under RLS. */
export type ProfileRow = {
  readonly email: string
  readonly display_name: string | null
  readonly plan: string
  readonly credits: number
  readonly credits_used: number
  readonly created_at: string
}

export type ProfileView = {
  readonly name: string
  readonly email: string
  readonly initials: string
  readonly plan: "free" | "team"
  readonly credits: number
  readonly creditsUsed: number
  /** ISO timestamp the account was created, from Supabase Auth (the profile row's own time is only a fallback). */
  readonly memberSince: string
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
    plan: row?.plan === "team" ? "team" : "free",
    credits: row?.credits ?? 0,
    creditsUsed: row?.credits_used ?? 0,
    memberSince: input.createdAt ?? row?.created_at ?? "",
  }
}
