import type { IntegrationInfo, ModelInfo, ProviderInfo } from "../promise/generated/types.js"

/**
 * A deployment can lock the UI to one provider (for example `deepseek`) by setting `VITE_OPENCODE_LOCKED_PROVIDER`
 * in its web build. The sync layer then publishes only that provider's models, provider entry, and integration, so
 * pickers and settings never offer anything else. Unset means the full catalog, as before.
 */
export function lockedProvider() {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env
  const value = env?.VITE_OPENCODE_LOCKED_PROVIDER?.trim()
  return value ? value : undefined
}

export function applyLockedProvider<Field extends string>(
  field: Field,
  data: unknown,
  locked: string | undefined = lockedProvider(),
): unknown {
  if (!locked || !Array.isArray(data)) return data
  if (field === "model") return data.filter((item) => (item as ModelInfo).providerID === locked)
  if (field === "provider") return data.filter((item) => (item as ProviderInfo).id === locked)
  if (field === "integration") return data.filter((item) => (item as IntegrationInfo).id === locked)
  return data
}
