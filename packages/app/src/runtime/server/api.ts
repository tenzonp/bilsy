import { OpenCode, withMediaRefs, type MediaRequestOptions } from "@opencode/client/promise"
import type { ServerConnection } from "@/runtime/server/registry"
import { decode64 } from "@/runtime/persistence/base64"
import { machineFileURL } from "@opencode/util/path"
import { supabaseAccessToken, supabaseAuth } from "./supabase"

export function authTokenFromCredentials(input: { password: string }) {
  return btoa(`opencode:${input.password}`)
}

/** The Authorization header for a stored credential: a Supabase access token as Bearer, else legacy Basic. */
export function authorizationForServer(server: ServerConnection.HttpBase) {
  if (!server.password) return undefined

  return server.bearer
    ? `Bearer ${server.password}`
    : `Basic ${authTokenFromCredentials({ password: server.password })}`
}

export function authFromToken(token: string | null) {
  const decoded = decode64(token ?? undefined)

  if (!decoded) return
  const separator = decoded.indexOf(":")

  if (separator === -1) return

  return {
    password: decoded.slice(separator + 1),
  }
}

/** `mediaRefs: false` reads stored media as inline bytes, for callers such as export that need self-contained messages. */
export type ServerRequestOptions = MediaRequestOptions

export function createApiForServer(input: { server: ServerConnection.HttpBase; fetch?: typeof globalThis.fetch }) {
  const authorization = authorizationForServer(input.server)

  return withMediaRefs(
    OpenCode.make({
      baseUrl: input.server.url,
      fetch: bearerFetch(input.server, input.fetch),
      headers: authorization ? { Authorization: authorization } : undefined,
    }),
  )
}

// Stored Bearer snapshots expire (Supabase access tokens live about an hour), so a Bearer server's requests resolve
// the client's current token instead of riding the snapshot until it is replaced. The client's auto-refresh keeps
// that token valid; the snapshot covers the unconfigured case, where no client exists to refresh it.
function bearerFetch(server: ServerConnection.HttpBase, fetch: typeof globalThis.fetch | undefined) {
  if (!server.bearer || !server.password || !supabaseAuth()) return fetch
  const base = fetch ?? globalThis.fetch

  // SAFETY: the API client only calls fetch with a URL and init; the wrapper forwards both, changing only headers.
  return (async (request: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers)
    headers.set("Authorization", `Bearer ${(await supabaseAccessToken()) ?? server.password}`)

    return base(request, { ...init, headers })
  }) as typeof globalThis.fetch
}

/**
 * The server's ranged read of one file, for media elements. They cannot send the Authorization header, and a credential
 * never goes in a DOM URL, so a server that needs a password has none: its media downloads through the API instead.
 * A machine file has a ticketed URL for that (see `machineFileStreamUrl`).
 */
export function fileStreamUrl(server: ServerConnection.HttpBase, input: { path: string; directory: string }) {
  if (server.password) return

  const url = new URL(
    `api/fs/read/${input.path.split("/").map(encodeURIComponent).join("/")}`,
    server.url.endsWith("/") ? server.url : `${server.url}/`,
  )

  url.searchParams.set("location[directory]", input.directory)

  return url.href
}

/**
 * The ranged read of a file on a paired machine, for media elements; none with a password, as `fileStreamUrl`. A
 * server with a password issues a URL carrying a ticket for that one path instead (`machine.file.ticket`).
 */
export function machineFileStreamUrl(server: ServerConnection.HttpBase, path: string) {
  if (server.password) return

  return machineFileURL(server.url, path)
}

/** A server-relative URL the server returned, such as a ticketed machine file read, under the server's base path. */
export function serverRelativeUrl(server: ServerConnection.HttpBase, path: string) {
  return new URL(path.replace(/^\/+/, ""), server.url.endsWith("/") ? server.url : `${server.url}/`).href
}

export type ServerApi = ReturnType<typeof createApiForServer>
