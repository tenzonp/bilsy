export * as ServerAuth from "./auth"

import { Context, Effect, Layer, Option, Redacted } from "effect"
import { createHash, createHmac, timingSafeEqual } from "node:crypto"
import { createRemoteJWKSet, jwtVerify } from "jose"

export type DecodedCredentials = {
  readonly username: string
  readonly password: Redacted.Redacted
}

export type Info = {
  readonly password: Option.Option<string>
  readonly username: string
  /**
   * The Supabase project URL (for example `https://<project-ref>.supabase.co`) whose access tokens are accepted as
   * Bearer credentials, verified against its JWKS endpoint. Any signed-in Supabase user passes; there is no per-user
   * allowlist. Unset means Bearer tokens are not accepted.
   */
  readonly supabaseUrl?: Option.Option<string>
  /**
   * When non-empty, only Supabase tokens whose `email` claim is listed (case-insensitive) are accepted. This is what
   * makes a deployment closed to named accounts instead of any signed-in user. Unset or empty means any valid token.
   */
  readonly supabaseAllowlist?: ReadonlyArray<string>
}

// RFC 6265bis caps browser cookie Max-Age at 400 days.
export const SESSION_COOKIE_SECONDS = 400 * 24 * 60 * 60
export const FILE_TICKET_TTL_SECONDS = 60 * 60

export class Config extends Context.Service<Config, Info>()("@opencode/ServerAuthConfig") {
  static configLayer(input: Pick<Info, "password" | "supabaseUrl" | "supabaseAllowlist">) {
    return Layer.succeed(this, this.of({ ...input, username: "opencode" }))
  }

  static get layer() {
    return this.configLayer({ password: Option.none(), supabaseUrl: Option.none(), supabaseAllowlist: [] })
  }
}

function passwordOf(config: Info) {
  if (Option.isNone(config.password) || config.password.value === "") return undefined
  return config.password.value
}

function supabaseUrlOf(config: Info) {
  if (config.supabaseUrl === undefined || Option.isNone(config.supabaseUrl)) return undefined
  const url = config.supabaseUrl.value.replace(/\/+$/, "")
  return url === "" ? undefined : url
}

function equalSecret(actual: string, expected: string) {
  return timingSafeEqual(createHash("sha256").update(actual).digest(), createHash("sha256").update(expected).digest())
}

export function required(config: Info) {
  return passwordOf(config) !== undefined || supabaseUrlOf(config) !== undefined
}

const supabaseJwks = new Map<string, ReturnType<typeof createRemoteJWKSet>>()

/**
 * Whether a Bearer token is a valid Supabase access token for the configured project: signature against the project's
 * JWKS, issuer `"<project>/auth/v1"`, audience `"authenticated"`, unexpired, with a subject. Fails closed: any
 * verification error is a rejection, never a pass. Without a configured project every token is rejected.
 */
export function verifySupabaseToken(token: string, config: Info) {
  const url = supabaseUrlOf(config)
  if (url === undefined || token === "") return Effect.succeed(false)
  let jwks = supabaseJwks.get(url)
  if (jwks === undefined) {
    jwks = createRemoteJWKSet(new URL(`${url}/auth/v1/.well-known/jwks.json`))
    supabaseJwks.set(url, jwks)
  }
  return Effect.tryPromise({
    try: () => jwtVerify(token, jwks, { issuer: `${url}/auth/v1`, audience: "authenticated" }),
    catch: (error) => (error instanceof Error ? error : new Error(String(error))),
  }).pipe(
    Effect.map((result) => {
      if (typeof result.payload.sub !== "string" || result.payload.sub === "") return false
      const allowlist = config.supabaseAllowlist ?? []
      if (allowlist.length === 0) return true
      const email = result.payload.email
      return typeof email === "string" && allowlist.some((entry) => entry.toLowerCase() === email.toLowerCase())
    }),
    Effect.catch(() => Effect.succeed(false)),
  )
}

// Session tokens issued by pairing links are accepted anywhere the password is.
export function authorized(credentials: DecodedCredentials, config: Info) {
  const expected = passwordOf(config)
  if (expected === undefined || credentials.username !== config.username) return false
  const password = Redacted.value(credentials.password)
  return equalSecret(password, expected) || verifySession(password, config)
}

// Sessions are signed with a key derived from the server password, so rotating the password revokes every session.
// Keep the `<seconds>.<mac>` format with a future timestamp so already-paired tokens remain valid and newly minted
// tokens stay accepted if the server rolls back to an older version that still checks expiry.
export function issueSession(config: Info, now = Date.now()) {
  const password = passwordOf(config)
  if (password === undefined) return
  const stamp = String(Math.floor(now / 1000) + SESSION_COOKIE_SECONDS)
  return `${stamp}.${sign(password, stamp)}`
}

export function verifySession(token: string, config: Info) {
  const password = passwordOf(config)
  if (password === undefined) return false
  return verifySignature(token, (timestamp) => sign(password, timestamp)) !== undefined
}

// File tickets stand in for credentials on media URLs, which cannot carry a header. Each is signed with its own key
// over its expiry and the exact machine path, so it reads that one file, can't pass as a session or the reverse, and
// is revoked with the password like a session. `expires` is in milliseconds, as the API reports times.
export function issueFileTicket(config: Info, path: string, now = Date.now()) {
  const password = passwordOf(config)
  if (password === undefined) return
  const expires = String(Math.floor(now / 1000) + FILE_TICKET_TTL_SECONDS)
  return {
    ticket: `${expires}.${sign(password, `${expires}\n${path}`, FILE_TICKET_KEY)}`,
    expires: Number(expires) * 1000,
  }
}

export function verifyFileTicket(ticket: string, path: string, config: Info, now = Date.now()) {
  const password = passwordOf(config)
  if (password === undefined) return false
  const expires = verifySignature(ticket, (timestamp) => sign(password, `${timestamp}\n${path}`, FILE_TICKET_KEY))
  return expires !== undefined && expires * 1000 > now
}

function verifySignature(token: string, mac: (timestamp: string) => string) {
  const parts = token.split(".")
  if (parts.length !== 2 || !/^\d+$/.test(parts[0])) return undefined
  const timestamp = Number(parts[0])
  if (!Number.isSafeInteger(timestamp)) return undefined
  const expected = Buffer.from(mac(parts[0]))
  const actual = Buffer.from(parts[1])
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return undefined
  return timestamp
}

// Browsers share cookies across ports on the same host, so the name carries the port to keep local servers apart.
export function sessionCookieName(host: string | undefined) {
  const port = URL.parse(`http://${host ?? ""}`)?.port
  return port ? `opencode_session_${port}` : "opencode_session"
}

const SESSION_KEY = "opencode-session-v1"
const FILE_TICKET_KEY = "opencode-machine-file-v1"

function sign(password: string, payload: string, label = SESSION_KEY) {
  const key = createHmac("sha256", password).update(label).digest()
  return createHmac("sha256", key).update(payload).digest("base64url")
}
