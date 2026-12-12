import { describe, expect, test } from "bun:test"
import { PROFILE_PLANS, profileView, type ProfileRow } from "./model"

const row = (input: Partial<ProfileRow> = {}): ProfileRow => ({
  email: "user@example.com",
  display_name: null,
  plan: "free",
  credits: 100,
  credits_used: 0,
  created_at: "2026-01-02T03:04:05Z",
  ...input,
})

describe("profileView", () => {
  test("prefers the profile row and the auth account's creation time", () => {
    expect(
      profileView({
        email: "user@example.com",
        name: "Meta Name",
        createdAt: "2025-06-07T00:00:00Z",
        row: row({ display_name: "Row Name", plan: "team", credits: 10000, credits_used: 42 }),
      }),
    ).toEqual({
      name: "Row Name",
      email: "user@example.com",
      initials: "RN",
      plan: "team",
      credits: 10000,
      creditsUsed: 42,
      memberSince: "2025-06-07T00:00:00Z",
    })
  })

  test("falls back to free defaults and the email when the row is missing", () => {
    expect(profileView({ email: "nova@example.com", createdAt: "2026-01-01T00:00:00Z", row: null })).toEqual({
      name: "nova",
      email: "nova@example.com",
      initials: "N",
      plan: "free",
      credits: 0,
      creditsUsed: 0,
      memberSince: "2026-01-01T00:00:00Z",
    })
  })

  test("any plan other than team or ultimate reads as free", () => {
    expect(profileView({ email: "a@b.co", row: row({ plan: "enterprise-ish" }) }).plan).toBe("free")
    expect(profileView({ email: "a@b.co", row: row({ plan: "ultimate" }) }).plan).toBe("ultimate")
  })

  test("the deployment's plans ascend free, team, ultimate", () => {
    expect(PROFILE_PLANS).toEqual([
      { id: "free", credits: 100 },
      { id: "team", credits: 10000 },
      { id: "ultimate", credits: 100000 },
    ])
  })
})
