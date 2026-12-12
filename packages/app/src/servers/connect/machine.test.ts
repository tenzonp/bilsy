import { describe, expect, test } from "bun:test"
import {
  formatServerConnectError,
  selectServerConnectView,
  SERVER_CONNECT_TIMEOUT_MS,
  startServerConnect,
  transitionServerConnect,
  type ServerConnectEffect,
  type ServerConnectErrorContext,
  type ServerConnectEvent,
  type ServerConnectField,
  type ServerConnectState,
  type ServerConnectTarget,
  type ServerOriginal,
} from "./machine"

const original = (input: Partial<ServerOriginal> = {}): ServerOriginal => ({
  url: "http://old:4096",
  displayName: undefined,
  token: undefined,
  unauthorized: false,
  ...input,
})

const edit = (input: Partial<ServerOriginal> = {}): ServerConnectTarget => ({ kind: "edit", original: original(input) })

function replay(
  target: ServerConnectTarget,
  events: readonly ServerConnectEvent[],
  from: ServerConnectState = startServerConnect(target).state,
) {
  return events.reduce<{ state: ServerConnectState; effects: ServerConnectEffect[] }>(
    (result, event) => {
      const next = transitionServerConnect(result.state, event)

      return { state: next.state, effects: [...result.effects, ...next.effects] }
    },
    { state: from, effects: [] },
  )
}

const field = (name: ServerConnectField, value: string): ServerConnectEvent => ({
  type: "field.changed",
  field: name,
  value,
})

const signedIn: ServerConnectEvent = field("token", "test-token")

const submitted: ServerConnectEvent = { type: "submitted" }

const succeeded = (attempt: number, url: string, token = "test-token"): ServerConnectEvent => ({
  type: "submit.succeeded",
  attempt,
  http: { url, password: token, bearer: true },
})

const context: ServerConnectErrorContext = { surface: "dialog", pageHref: undefined, t: (key) => key }

const closes = (effects: readonly ServerConnectEffect[]) => effects.filter((effect) => effect.type === "close")

const noEvents: ServerConnectEvent[] = []

describe("server connect form", () => {
  test.each([
    { name: "an empty address in a new server", target: { kind: "add" } as const, events: noEvents },
    { name: "a cleared address in an edited server", target: edit(), events: [field("url", "")] },
    {
      name: "an address with another scheme",
      target: { kind: "add" } as const,
      events: [field("url", "ftp://host")],
    },
    {
      name: "an address with credentials",
      target: { kind: "add" } as const,
      events: [field("url", "http://u:p@host")],
    },
  ])("$name keeps the dialog open and explains the address", (input) => {
    const result = replay(input.target, [signedIn, ...input.events, submitted])

    expect(result.state).toMatchObject({ status: "editing", error: { type: "address-invalid" } })
    expect(result.effects).toEqual([])
    expect(selectServerConnectView(result.state, context).error).toBe("server.connect.address.invalid")
  })

  test("a valid address without a sign-in asks the user to sign in first", () => {
    const result = replay({ kind: "add" }, [field("url", "new:4096"), submitted])

    expect(result.state).toMatchObject({ status: "editing", error: { type: "auth-required" } })
    expect(result.effects).toEqual([])
    expect(selectServerConnectView(result.state, context)).toMatchObject({
      canSubmit: false,
      error: "server.connect.authRequired",
    })

    // Signing in clears the error; re-selecting the same token is a no-op once it lands.
    const ready = transitionServerConnect(result.state, signedIn)
    expect(ready.state).toMatchObject({ error: undefined, draft: { token: "test-token" } })
    expect(transitionServerConnect(ready.state, signedIn).state).toBe(ready.state)
    expect(selectServerConnectView(ready.state, context).canSubmit).toBe(true)
  })

  test.each([
    {
      name: "adding",
      target: { kind: "add" } as const,
      action: {
        type: "add",
        connection: {
          type: "http",
          displayName: "Remote",
          http: { url: "http://new:4096", password: "test-token", bearer: true },
        },
      },
    },
    {
      name: "moving an edited server",
      target: edit(),
      action: {
        type: "replace",
        originalUrl: "http://old:4096",
        connection: {
          type: "http",
          displayName: "Remote",
          http: { url: "http://new:4096", password: "test-token", bearer: true },
        },
      },
    },
  ])("a save by $name closes the dialog once", (input) => {
    const saved = replay(input.target, [
      signedIn,
      field("url", "new:4096"),
      field("name", " Remote "),
      submitted,
      succeeded(1, "http://new:4096"),
    ])

    expect(saved.state.status).toBe("closed")
    expect(saved.effects.slice(2)).toEqual([
      { type: "timer.stop" },
      { type: "save", action: input.action },
      { type: "close", saved: input.action.connection },
    ])

    // The replacement removes the original from the registry, then the dialog unmounts.
    const after = [{ type: "original.synced", original: undefined }, { type: "disposed" }] as const
    after.forEach((event) =>
      expect(transitionServerConnect(saved.state, event)).toEqual({ state: saved.state, effects: [] }),
    )
  })

  test("a field change cannot land while a submit runs", () => {
    const submitting = replay({ kind: "add" }, [signedIn, field("url", "new:4096"), submitted])
    expect(submitting.state.status).toBe("submitting")
    expect(submitting.effects[0]).toEqual({
      type: "connect.http",
      attempt: 1,
      http: { url: "http://new:4096", password: "test-token", bearer: true },
    })
    expect(submitting.effects[1]).toEqual({ type: "timer.start", attempt: 1, timeoutMs: SERVER_CONNECT_TIMEOUT_MS })

    const overlapping: ServerConnectEvent[] = [submitted, field("url", "other"), field("token", "")]

    overlapping.forEach((event) =>
      expect(transitionServerConnect(submitting.state, event)).toEqual({ state: submitting.state, effects: [] }),
    )
  })

  test("a result after the dialog unmounts saves nothing", () => {
    const disposed = replay(edit(), [signedIn, field("url", "new:4096"), submitted, { type: "disposed" }])

    expect(disposed.state.status).toBe("closed")
    expect(disposed.effects.at(-1)).toEqual({ type: "timer.stop" })
    expect(transitionServerConnect(disposed.state, succeeded(1, "http://new:4096"))).toEqual({
      state: disposed.state,
      effects: [],
    })
  })

  test("an unchanged edit closes without saving", () => {
    const result = replay(edit({ displayName: "Remote", token: "test-token" }), [field("name", " Remote "), submitted])

    expect(result.state.status).toBe("closed")
    expect(result.effects).toEqual([{ type: "close" }])
  })

  test("an unchanged edit of a signed-out server checks the credentials again", () => {
    const result = replay(edit({ token: "test-token", unauthorized: true }), [submitted])

    expect(result.effects[0]).toEqual({
      type: "connect.http",
      attempt: 1,
      http: { url: "http://old:4096", password: "test-token", bearer: true },
    })

    const saved = transitionServerConnect(result.state, succeeded(1, "http://old:4096"))

    const connection = {
      type: "http",
      displayName: undefined,
      http: { url: "http://old:4096", password: "test-token", bearer: true },
    } as const

    expect(saved.effects).toEqual([
      { type: "timer.stop" },
      { type: "save", action: { type: "add", connection } },
      { type: "close", saved: connection },
    ])
  })

  test("a retry ignores every result of the attempt before it", () => {
    const failed = replay({ kind: "add" }, [
      signedIn,
      field("url", "new:4096"),
      submitted,
      { type: "submit.failed", attempt: 1, error: { type: "connection-failed", url: "http://new:4096" } },
    ])

    expect(failed.state).toMatchObject({ status: "editing", error: { type: "connection-failed" } })
    expect(failed.effects.at(-1)).toEqual({ type: "timer.stop" })

    const retried = transitionServerConnect(failed.state, submitted).state
    expect(retried).toMatchObject({ status: "submitting", attempt: 2 })

    const stale: ServerConnectEvent[] = [
      succeeded(1, "http://new:4096"),
      { type: "submit.failed", attempt: 1, error: { type: "connection-failed", url: "http://new:4096" } },
      { type: "submit.timed-out", attempt: 1 },
    ]

    stale.forEach((event) => expect(transitionServerConnect(retried, event)).toEqual({ state: retried, effects: [] }))
  })

  test("a submit that never answers times out as a failed connection", () => {
    const result = replay({ kind: "add" }, [
      signedIn,
      field("url", "new:4096"),
      submitted,
      { type: "submit.timed-out", attempt: 1 },
    ])

    expect(result.state).toMatchObject({
      status: "editing",
      error: { type: "connection-failed", url: "http://new:4096" },
    })
    expect(result.effects.at(-1)).toEqual({ type: "timer.stop" })
  })

  test("an edited server removed while it saves closes the dialog", () => {
    const result = replay(edit(), [
      signedIn,
      field("url", "new:4096"),
      submitted,
      { type: "original.synced", original: undefined },
    ])

    expect(result.state.status).toBe("closed")
    expect(result.effects.slice(-2)).toEqual([{ type: "timer.stop" }, { type: "close" }])
    expect(transitionServerConnect(result.state, succeeded(1, "http://new:4096")).effects).toEqual([])
  })

  test("an edited server that signs out shows it without losing what was typed", () => {
    const typing = replay(edit(), [signedIn, field("url", "new:4096"), submitted])

    const signedOut = transitionServerConnect(typing.state, {
      type: "original.synced",
      original: original({ unauthorized: true }),
    })

    expect(signedOut.effects).toEqual([])
    expect(signedOut.state).toMatchObject({ status: "submitting", attempt: 1, draft: { url: "new:4096" } })
    expect(selectServerConnectView(signedOut.state, context).signedOut).toBe(true)
    expect(
      transitionServerConnect(signedOut.state, { type: "original.synced", original: original({ unauthorized: true }) })
        .state,
    ).toBe(signedOut.state)
  })

  test("signing in on the connect screen saves and stays on the form", () => {
    const result = replay({ kind: "connect", url: "http://localhost:4096" }, [signedIn, submitted])

    expect(result.effects[0]).toEqual({
      type: "connect.http",
      attempt: 1,
      http: { url: "http://localhost:4096", password: "test-token", bearer: true },
    })

    const saved = transitionServerConnect(result.state, succeeded(1, "http://localhost:4096"))
    expect(saved.state.status).toBe("editing")
    expect(closes(saved.effects)).toEqual([])
    expect(saved.effects).toContainEqual({
      type: "save",
      action: {
        type: "connect",
        http: { url: "http://localhost:4096", password: "test-token", bearer: true },
        displayName: undefined,
      },
    })
  })

  test("an edit starts from the server, signed in only with a stored bearer token", () => {
    const view = (target: ServerConnectTarget) => selectServerConnectView(startServerConnect(target).state, context)

    expect(view(edit({ displayName: "Remote", token: "test-token" })).draft).toEqual({
      url: "http://old:4096",
      name: "Remote",
      token: "test-token",
    })
    expect(view(edit({ unauthorized: true })).draft.token).toBe("")
    expect(view({ kind: "connect", url: "http://localhost:4096" }).draft.url).toBe("http://localhost:4096")
    // With no saved server to return to, the screen points at the local backend without asking.
    expect(view({ kind: "connect", url: undefined }).draft.url).toBe("http://localhost:4096")
  })

  test.each([
    {
      name: "a remote HTTP address from an HTTPS page",
      url: "http://192.168.1.2:4096",
      surface: "dialog",
      key: "server.connect.mixedContent",
    },
    {
      name: "a loopback address on the dialog",
      url: "http://127.0.0.1:4096",
      surface: "dialog",
      key: "dialog.server.add.error",
    },
    {
      name: "a loopback address on the screen",
      url: "http://127.0.0.1:4096",
      surface: "screen",
      key: "server.connect.failed",
    },
  ] as const)("a failed connection to $name explains why", (input) => {
    expect(
      formatServerConnectError(
        { type: "connection-failed", url: input.url },
        { surface: input.surface, pageHref: "https://app.opencode.ai/", t: (key) => key },
      ),
    ).toBe(input.key)
  })

  test("a failed connection off the web never blames mixed content", () => {
    expect(formatServerConnectError({ type: "connection-failed", url: "http://192.168.1.2:4096" }, context)).toBe(
      "dialog.server.add.error",
    )
  })
})
