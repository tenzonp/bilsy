import { describe, expect, test } from "bun:test"
import { applyLockedProvider } from "./locked-provider"

describe("applyLockedProvider", () => {
  test("passes data through untouched when nothing is locked", () => {
    const models = [{ providerID: "openai" }, { providerID: "deepseek" }]
    expect(applyLockedProvider("model", models, undefined)).toBe(models)
    expect(applyLockedProvider("model", models, "")).toBe(models)
  })

  test("keeps only the locked provider's models, entry, and integration", () => {
    expect(
      applyLockedProvider(
        "model",
        [{ providerID: "openai" }, { providerID: "deepseek" }, { providerID: "anthropic" }],
        "deepseek",
      ),
    ).toEqual([{ providerID: "deepseek" }])
    expect(applyLockedProvider("provider", [{ id: "openai" }, { id: "deepseek" }], "deepseek")).toEqual([
      { id: "deepseek" },
    ])
    expect(applyLockedProvider("integration", [{ id: "console" }, { id: "deepseek" }], "deepseek")).toEqual([
      { id: "deepseek" },
    ])
  })

  test("a comma list locks to several providers at once", () => {
    expect(
      applyLockedProvider(
        "model",
        [{ providerID: "openai" }, { providerID: "deepseek" }, { providerID: "opencode-go" }],
        ["deepseek", "opencode-go"],
      ),
    ).toEqual([{ providerID: "deepseek" }, { providerID: "opencode-go" }])
    expect(applyLockedProvider("model", [{ providerID: "opencode-go" }], "deepseek,opencode-go")).toEqual([
      { providerID: "opencode-go" },
    ])
  })

  test("leaves other resources and non-arrays alone", () => {
    const shells = [{ id: "bash" }]
    expect(applyLockedProvider("shell", shells, "deepseek")).toBe(shells)
    expect(applyLockedProvider("model", { nope: true }, "deepseek")).toEqual({ nope: true })
  })
})
