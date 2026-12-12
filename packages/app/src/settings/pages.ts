import type { IconProps } from "@opencode/ui/icon"
import type { useLanguage } from "@/runtime/i18n/language"
import type { SettingsRootTab } from "./surface"

export const pageIcons = {
  profile: "user",
  general: "sliders",
  appearance: "appearance",
  notifications: "notifications",
  projects: "folder",
  workspaces: "outline-worktree",
  models: "models",
  roles: "outline-brain",
  secrets: "lock",
  extensions: "extensions",
  servers: "server",
} as const satisfies Record<SettingsRootTab, IconProps["name"]>

export const pageLabels = {
  profile: "settings.tab.profile",
  general: "settings.tab.preferences",
  appearance: "settings.general.section.appearance",
  notifications: "settings.tab.notifications",
  projects: "settings.tab.projects",
  workspaces: "settings.tab.workspaces",
  models: "settings.models.title",
  roles: "settings.roles.title",
  secrets: "settings.tab.secrets",
  extensions: "settings.tab.extensions",
  servers: "settings.section.server",
} as const satisfies Record<SettingsRootTab, Parameters<ReturnType<typeof useLanguage>["t"]>[0]>
