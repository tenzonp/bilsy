import { expect, test } from "bun:test"
import { ServerAuth } from "@opencode/server/auth"
import { Effect, Option, Redacted } from "effect"
import { exportJWK, generateKeyPair, SignJWT } from "jose"

test("accepts only the fixed opencode username", () => {
  const config = { password: Option.some("secret"), username: "opencode" }
  expect(ServerAuth.authorized({ username: "opencode", password: Redacted.make("secret") }, config)).toBe(true)
  expect(ServerAuth.authorized({ username: "custom", password: Redacted.make("secret") }, config)).toBe(false)
})

test("session tokens do not expire, resist tampering, and are revoked by changing the password", () => {
  const config = { password: Option.some("secret"), username: "opencode" }
  const now = Date.now()
  const token = ServerAuth.issueSession(config, now)
  if (!token) throw new Error("Expected a session token")
  expect(ServerAuth.verifySession(token, config)).toBe(true)
  expect(ServerAuth.authorized({ username: "opencode", password: Redacted.make(token) }, config)).toBe(true)
  const past = ServerAuth.issueSession(config, now - (ServerAuth.SESSION_COOKIE_SECONDS + 60) * 1000)
  if (!past) throw new Error("Expected a past session token")
  expect(Number(past.split(".")[0]) * 1000).toBeLessThan(now)
  expect(ServerAuth.verifySession(past, config)).toBe(true)
  expect(ServerAuth.authorized({ username: "opencode", password: Redacted.make(past) }, config)).toBe(true)
  expect(ServerAuth.verifySession(past, { ...config, password: Option.some("rotated") })).toBe(false)
  expect(ServerAuth.verifySession(`${token}x`, config)).toBe(false)
  const parts = token.split(".")
  expect(Number(parts[0])).toBe(Math.floor(now / 1000) + ServerAuth.SESSION_COOKIE_SECONDS)
  expect(ServerAuth.verifySession(`${Number(parts[0]) + 1}.${parts[1]}`, config)).toBe(false)
  expect(ServerAuth.verifySession(token, { ...config, password: Option.some("rotated") })).toBe(false)
  expect(ServerAuth.issueSession({ ...config, password: Option.none() })).toBeUndefined()
})

test("file tickets are scoped to one path, expire, resist tampering, and never pass as sessions", () => {
  const config = { password: Option.some("secret"), username: "opencode" }
  const now = Date.now()
  const path = "gpu:~/clip.mp4"
  const issued = ServerAuth.issueFileTicket(config, path, now)
  if (!issued) throw new Error("Expected a file ticket")
  const { ticket } = issued
  expect(issued.expires).toBe((Math.floor(now / 1000) + ServerAuth.FILE_TICKET_TTL_SECONDS) * 1000)
  expect(ServerAuth.verifyFileTicket(ticket, path, config, now)).toBe(true)
  expect(ServerAuth.verifyFileTicket(ticket, "gpu:~/other.mp4", config, now)).toBe(false)
  expect(ServerAuth.verifyFileTicket(ticket, path, config, issued.expires)).toBe(false)
  expect(ServerAuth.verifyFileTicket(`${ticket}x`, path, config, now)).toBe(false)
  const parts = ticket.split(".")
  expect(ServerAuth.verifyFileTicket(`${Number(parts[0]) + 1}.${parts[1]}`, path, config, now)).toBe(false)
  expect(ServerAuth.verifyFileTicket(ticket, path, { ...config, password: Option.some("rotated") }, now)).toBe(false)
  expect(ServerAuth.verifySession(ticket, config)).toBe(false)
  expect(ServerAuth.authorized({ username: "opencode", password: Redacted.make(ticket) }, config)).toBe(false)
  const session = ServerAuth.issueSession(config, now)
  if (!session) throw new Error("Expected a session token")
  expect(ServerAuth.verifyFileTicket(session, path, config, now)).toBe(false)
  expect(ServerAuth.issueFileTicket({ ...config, password: Option.none() }, path)).toBeUndefined()
})

test("empty passwords disable auth consistently and non-canonical expiry strings are rejected", () => {
  const empty = { password: Option.some(""), username: "opencode" }
  expect(ServerAuth.required(empty)).toBe(false)
  expect(ServerAuth.authorized({ username: "opencode", password: Redacted.make("") }, empty)).toBe(false)
  expect(ServerAuth.issueSession(empty)).toBeUndefined()
  expect(ServerAuth.verifySession("1.abc", empty)).toBe(false)
  expect(ServerAuth.issueFileTicket(empty, "gpu:~/a.png")).toBeUndefined()
  expect(ServerAuth.verifyFileTicket("1.abc", "gpu:~/a.png", empty)).toBe(false)

  const config = { password: Option.some("secret"), username: "opencode" }
  const now = Date.now()
  const session = ServerAuth.issueSession(config, now)
  const file = ServerAuth.issueFileTicket(config, "gpu:~/a.png", now)
  if (!session || !file) throw new Error("Expected tokens")
  const [sessionExp, sessionMac] = session.split(".")
  const [fileExp, fileMac] = file.ticket.split(".")
  expect(ServerAuth.verifySession(` ${sessionExp}.${sessionMac}`, config)).toBe(false)
  expect(ServerAuth.verifySession(`+${sessionExp}.${sessionMac}`, config)).toBe(false)
  expect(ServerAuth.verifySession(`0x${Number(sessionExp).toString(16)}.${sessionMac}`, config)).toBe(false)
  expect(ServerAuth.verifyFileTicket(` ${fileExp}.${fileMac}`, "gpu:~/a.png", config, now)).toBe(false)
  expect(ServerAuth.verifyFileTicket(`+${fileExp}.${fileMac}`, "gpu:~/a.png", config, now)).toBe(false)
})

test("supabase bearer tokens verify against the project JWKS and fail closed", async () => {
  const { privateKey, publicKey } = await generateKeyPair("ES256", { extractable: true })
  const jwk = await exportJWK(publicKey)
  Object.assign(jwk, { kid: "test-key", alg: "ES256", use: "sig" })
  const jwks = Bun.serve({ port: 0, fetch: () => Response.json({ keys: [jwk] }) })
  try {
    const url = `http://127.0.0.1:${jwks.port}`
    const config = { password: Option.none(), username: "opencode", supabaseUrl: Option.some(url) }
    expect(ServerAuth.required(config)).toBe(true)
    expect(ServerAuth.required({ password: Option.none(), username: "opencode" })).toBe(false)

    const sign = (overrides: { audience?: string; expires?: string; email?: string } = {}) =>
      new SignJWT({ role: "authenticated", ...(overrides.email ? { email: overrides.email } : {}) })
        .setProtectedHeader({ alg: "ES256", kid: "test-key" })
        .setIssuer(`${url}/auth/v1`)
        .setAudience(overrides.audience ?? "authenticated")
        .setSubject("user-1")
        .setExpirationTime(overrides.expires ?? "1h")
        .sign(privateKey)

    const verify = (token: string, input: ServerAuth.Info = config) =>
      Effect.runPromise(ServerAuth.verifySupabaseToken(token, input))

    expect(await verify(await sign())).toBe(true)
    expect(await verify(await sign({ audience: "anon" }))).toBe(false)
    expect(await verify(await sign({ expires: "-1h" }))).toBe(false)
    expect(await verify(`${await sign()}x`)).toBe(false)
    expect(await verify("not-a-jwt")).toBe(false)
    // Without a configured project, no token passes.
    expect(await verify(await sign(), { password: Option.some("secret"), username: "opencode" })).toBe(false)

    // An allowlist closes the server to named accounts only (case-insensitive on the email claim).
    const locked = { ...config, supabaseAllowlist: ["GeetxTeam@gmail.com"] }
    expect(await verify(await sign({ email: "geetxteam@gmail.com" }), locked)).toBe(true)
    expect(await verify(await sign({ email: "someone-else@example.com" }), locked)).toBe(false)
    expect(await verify(await sign(), locked)).toBe(false)
  } finally {
    jwks.stop(true)
  }
})
