import { describe, expect, test } from "bun:test"
import {
  selectSupabaseAuthView,
  startSupabaseAuth,
  transitionSupabaseAuth,
  type SupabaseAuthEvent,
} from "./auth-machine"

const run = (events: readonly SupabaseAuthEvent[]) => events.reduce(transitionSupabaseAuth, startSupabaseAuth())

describe("supabase auth panel", () => {
  test("a failed attempt is rejected once its attempt is stale", () => {
    const working = run([{ type: "request.started", attempt: 2 }])

    expect(transitionSupabaseAuth(working, { type: "request.failed", attempt: 1, message: "old" })).toBe(working)
    expect(transitionSupabaseAuth(working, { type: "request.failed", attempt: 2, message: "nope" })).toEqual({
      status: "error",
      message: "nope",
    })
  })

  test("a second request cannot start while one runs or after sign-in", () => {
    const working = run([{ type: "request.started", attempt: 1 }])
    expect(transitionSupabaseAuth(working, { type: "request.started", attempt: 2 })).toBe(working)

    const signedIn = transitionSupabaseAuth(working, {
      type: "request.succeeded",
      attempt: 1,
      email: "a@example.com",
    })

    expect(signedIn).toEqual({ status: "signed-in", email: "a@example.com" })
    expect(transitionSupabaseAuth(signedIn, { type: "request.started", attempt: 2 })).toBe(signedIn)
    expect(selectSupabaseAuthView(signedIn)).toMatchObject({ signedIn: true, email: "a@example.com" })
  })

  test("sign-up without a session waits for the confirmation email", () => {
    const state = run([
      { type: "request.started", attempt: 1 },
      { type: "request.confirm-email", attempt: 1 },
    ])

    expect(state).toEqual({ status: "confirm-email" })
    expect(selectSupabaseAuthView(state).confirmEmail).toBe(true)
  })

  test("a session found on load wins, and losing it returns to idle", () => {
    const signedIn = run([{ type: "session.found", email: "a@example.com" }])

    expect(signedIn).toEqual({ status: "signed-in", email: "a@example.com" })
    // A refresh reporting the same session changes nothing.
    expect(transitionSupabaseAuth(signedIn, { type: "session.found", email: "a@example.com" })).toBe(signedIn)
    expect(transitionSupabaseAuth(signedIn, { type: "session.lost" })).toEqual({ status: "idle" })
  })
})
