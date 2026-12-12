import { Config } from "effect"

// Every environment variable the CLI reads, in one place. Consumers yield
// these instead of touching process.env so the full surface stays visible,
// typed, and redacted where secret.

// The opencode server password: sent by clients connecting to an explicit
// --server, and adopted by a manually run or standalone server. The legacy
// name is still honored.
export const password = Config.Redacted("OPENCODE_PASSWORD").pipe(
  Config.orElse(() => Config.Redacted("OPENCODE_SERVER_PASSWORD")),
  Config.withDefault(undefined),
)

// The Supabase project URL (for example `https://<project-ref>.supabase.co`): when set, a foreground server accepts
// Supabase access tokens as Bearer credentials instead of minting a server password. Not a secret; never put a
// service-role key here.
export const supabaseUrl = Config.String("OPENCODE_SUPABASE_URL").pipe(Config.withDefault(undefined))

// Comma-separated Supabase emails allowed to use this server when OPENCODE_SUPABASE_URL is set. Empty means any
// signed-in user. This is what closes a deployment to named accounts.
export const supabaseAllowlist = Config.String("OPENCODE_SUPABASE_ALLOWLIST").pipe(
  Config.map((value) =>
    value
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
  ),
  Config.withDefault(undefined),
)

export function session() {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && entry[0] !== "OPENCODE_PASSWORD" && entry[0] !== "OPENCODE_SERVER_PASSWORD",
    ),
  )
}

export * as Env from "./env"
