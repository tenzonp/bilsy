import { Button } from "@opencode/ui/button"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle } from "@opencode/ui/dialog"
import { Divider } from "@opencode/ui/divider"
import { Icon } from "@opencode/ui/icon"
import { TextInput } from "@opencode/ui/text-input"
import { useDialog } from "@opencode/ui/context/dialog"
import { Show, createMemo, untrack } from "solid-js"
import { useGlobal } from "@/runtime/server/runtime"
import { useLanguage } from "@/runtime/i18n/language"
import { ServerConnection, useServers } from "@/runtime/server/registry"
import { useTabs } from "@/shell/tabs/tabs"
import { isServerUnauthorized } from "@/runtime/server/health-machine"
import { createServerConnectController, type ServerConnectControllerOptions } from "./controller"
import type { ServerConnectField, ServerOriginal } from "./machine"
import { SupabaseAuthPanel } from "./supabase-auth"
import "@/settings/settings.css"

type DialogLifecycle = Pick<
  Extract<ServerConnectControllerOptions, { surface: "dialog" }>,
  "surface" | "closing" | "onClose"
>

export function DialogServer(props: {
  mode: "add" | "edit"
  server?: ServerConnection.Http
  onSave?: (server: ServerConnection.Http) => void
  createForm?: (dialog: DialogLifecycle) => ReturnType<typeof createServerConnectController>
}) {
  const language = useLanguage()
  const dialog = useDialog()

  const createForm =
    props.createForm ??
    ((dialog: DialogLifecycle) => createRegistryForm(dialog, props.mode === "edit" ? props.server : undefined))

  const form = createForm({
    surface: "dialog",
    closing: () => dialog.closing,
    // onSave may open the next dialog, such as the folder picker an interrupted action continues with.
    onClose: (saved) => {
      dialog.close()

      if (saved) props.onSave?.(saved)
    },
  })

  const view = form.view
  const submit = () => form.dispatch({ type: "submitted" })
  const change = (field: ServerConnectField, value: string) => form.dispatch({ type: "field.changed", field, value })

  const keyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.isComposing) return
    event.preventDefault()
    submit()
  }

  const title = () =>
    props.mode === "add" ? language.t("dialog.server.add.title") : language.t("dialog.server.edit.title")

  const error = () => (
    <Show when={view().error}>
      <span id="dialog-server-error" class="settings-server-dialog-error" role="alert">
        {view().error}
      </span>
    </Show>
  )

  const submitLabel = () => {
    if (view().busy) return language.t("dialog.server.add.checking")

    if (props.mode === "add") return language.t("dialog.server.add.button")

    return language.t("common.save")
  }

  return (
    <Dialog fit class="settings-server-dialog">
      <DialogHeader hideClose={true}>
        <DialogTitle>{title()}</DialogTitle>
      </DialogHeader>
      <Divider />
      <DialogBody class="flex w-full min-w-0 flex-1 flex-col px-4 pt-4 pb-2">
        <div class="flex w-full min-w-0 flex-col gap-6">
          <Show when={view().signedOut}>
            <p class="settings-server-dialog-notice" role="status">
              <Icon name="lock" />
              <span>{language.t("dialog.server.signedOut")}</span>
            </p>
          </Show>
          <div class="flex w-full min-w-0 flex-col gap-2">
            <label for="dialog-server-url" class="settings-server-dialog-label">
              {language.t("dialog.server.add.url")}
            </label>
            <TextInput
              id="dialog-server-url"
              type="text"
              appearance="large"
              class="!w-full self-stretch"
              value={view().draft.url}
              placeholder={language.t("dialog.server.add.placeholder")}
              invalid={!!view().error}
              disabled={view().disabled}
              autofocus
              aria-describedby={view().error ? "dialog-server-error" : undefined}
              onInput={(event) => change("url", event.currentTarget.value)}
              onKeyDown={keyDown}
            />
            {error()}
          </div>
          <div class="flex w-full min-w-0 flex-col gap-2">
            <label for="dialog-server-name" class="settings-server-dialog-label">
              {language.t("dialog.server.add.name")}
            </label>
            <TextInput
              id="dialog-server-name"
              type="text"
              appearance="large"
              class="!w-full self-stretch"
              value={view().draft.name}
              placeholder={language.t("dialog.server.add.namePlaceholder")}
              disabled={view().disabled}
              onInput={(event) => change("name", event.currentTarget.value)}
              onKeyDown={keyDown}
            />
          </div>
          <SupabaseAuthPanel
            idPrefix="dialog-server"
            disabled={view().disabled}
            onToken={(token) => change("token", token ?? "")}
          />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="neutral" disabled={view().disabled} onClick={() => dialog.close()}>
          {language.t("common.cancel")}
        </Button>
        <Button variant="contrast" disabled={view().disabled} onClick={submit}>
          {submitLabel()}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}

function createRegistryForm(dialog: DialogLifecycle, edited: ServerConnection.Http | undefined) {
  const servers = useServers()
  const global = useGlobal()
  const tabs = useTabs()

  const originalOf = (server: ServerConnection.Http): ServerOriginal => ({
    url: server.http.url,
    displayName: server.displayName,
    // Only a Bearer entry's credential is a sign-in token; a legacy password entry starts signed out.
    token: server.http.bearer ? server.http.password : undefined,
    unauthorized: isServerUnauthorized(global.servers.health[ServerConnection.key(server)]),
  })

  const original = createMemo(() => {
    const server = servers.list.find(
      (item): item is ServerConnection.Http => item.type === "http" && item.http.url === edited?.http.url,
    )

    return server && originalOf(server)
  })

  return createServerConnectController({
    ...dialog,
    target: edited ? { kind: "edit", original: untrack(original) ?? originalOf(edited) } : { kind: "add" },
    original,
    removeTabs: (key) => tabs.removeServer(key),
  })
}
