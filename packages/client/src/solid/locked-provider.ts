import type { IntegrationInfo, ModelInfo, ProviderInfo } from "../promise/generated/types.js"

/**
 * A deployment can lock the UI to a set of providers (for example `deepseek,opencode-go`) by setting
 * `VITE_OPENCODE_LOCKED_PROVIDER` in its web build. The sync layer then publishes only those providers' models,
 * entries, and integrations, so pickers and settings never offer anything else. Unset means the full catalog.
 */
export function lockedProviders(): string[] {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env
  return (env?.VITE_OPENCODE_LOCKED_PROVIDER ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
}

export function applyLockedProvider<Field extends string>(
  field: Field,
  data: unknown,
  locked: string[] | string | undefined = lockedProviders(),
): unknown {
  const allowed = new Set(
    (Array.isArray(locked) ? locked : String(locked ?? "").split(",")).map((value) => value.trim()).filter(Boolean),
  )
  if (allowed.size === 0 || !Array.isArray(data)) return data
  if (field === "model") return data.filter((item) => allowed.has((item as ModelInfo).providerID))
  if (field === "provider") return data.filter((item) => allowed.has((item as ProviderInfo).id))
  if (field === "integration") return data.filter((item) => allowed.has((item as IntegrationInfo).id))
  return data
}
