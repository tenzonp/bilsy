import { Button } from "@opencode/ui/button"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle } from "@opencode/ui/dialog"
import { Divider } from "@opencode/ui/divider"
import { TextInput } from "@opencode/ui/text-input"
import { useDialog } from "@opencode/ui/context/dialog"
import { createMemo, createSignal, onCleanup, Show, untrack } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { ServerConnection } from "@/runtime/server/registry"
import { useGlobal } from "@/runtime/server/runtime"
import { errorMessage } from "@/shell/layout/helpers"
import { useDirectoryPicker } from "@/workspaces/selection/picker"
import {
  projectName,
  projectSlug,
  selectCreateProjectView,
  startCreateProject,
  transitionCreateProject,
  type CreateProjectEffect,
  type CreateProjectEvent,
} from "./create-machine"

/**
 * Creates a brand-new project folder on the server (`<home>/projects/<slug>`) instead of asking the user to open an
 * existing local folder — on a server with no projects yet (a fresh cloud backend) there is nothing to open. The
 * folder is made by writing its README through the filesystem API, which creates parent directories. Browsing
 * existing folders stays one click away for servers that already have some.
 */
export function useCreateProjectOnServer() {
  const dialog = useDialog()
  const picker = useDirectoryPicker()
  const language = useLanguage()

  return (input: { readonly server: ServerConnection.Any; readonly onCreated: (directory: string) => void }) => {
    dialog.show(() => (
      <CreateProjectDialog
        server={input.server}
        onCreated={input.onCreated}
        onBrowse={() =>
          picker({
            server: input.server,
            title: language.t("session.new.project.add"),
            onSelect: (result) => {
              const directory = Array.isArray(result) ? result[0] : result

              if (directory) input.onCreated(directory)
            },
          })
        }
      />
    ))
  }
}

function CreateProjectDialog(props: {
  server: ServerConnection.Any
  onCreated: (directory: string) => void
  onBrowse: () => void
}) {
  const language = useLanguage()
  const dialog = useDialog()
  const global = useGlobal()
  const [machine, setMachine] = createSignal(startCreateProject().state)

  const dispatch = (event: CreateProjectEvent) => {
    const previous = untrack(machine)
    const next = transitionCreateProject(previous, event)

    if (next.state !== previous) setMachine(next.state)
    next.effects.forEach(run)
  }

  const run = (effect: CreateProjectEffect) => {
    void create(effect.name).then(
      (directory) => {
        dispatch({ type: "create.succeeded", attempt: effect.attempt })
        const state = untrack(machine)

        if (state.status !== "done" || state.attempt !== effect.attempt) return
        props.onCreated(directory)
        dialog.close()
      },
      (cause: unknown) =>
        dispatch({
          type: "create.failed",
          attempt: effect.attempt,
          message: errorMessage(cause, language.t("common.requestFailed")),
        }),
    )
  }

  async function create(name: string) {
    const ctx = global.serverCtx(ServerConnection.key(props.server))

    if (!ctx) throw new Error(language.t("common.requestFailed"))

    const home = ctx.sync.data.path.home

    const existing = await ctx.sdk.api.file
      .list({ location: { directory: home }, path: "projects" })
      .then((result) =>
        result.data
          .filter((entry) => entry.type === "directory")
          .map((entry) => entry.path.split(/[\\/]/).at(-1) ?? entry.path),
      )
      .catch((): string[] => [])

    const slug = projectSlug(name, existing)

    const written = await ctx.sdk.api.experimental.file.write({
      location: { directory: home },
      path: `projects/${slug}/README.md`,
      payload: new TextEncoder().encode(`# ${projectName(name)}\n`),
    })

    return written.data.path.replace(/[\\/][^\\/]*$/, "")
  }

  onCleanup(() => dispatch({ type: "disposed" }))

  const view = createMemo(() => selectCreateProjectView(machine()))

  return (
    <Dialog fit>
      <DialogHeader hideClose={true}>
        <DialogTitle>{language.t("home.project.create.title")}</DialogTitle>
      </DialogHeader>
      <Divider />
      <form
        onSubmit={(event) => {
          event.preventDefault()
          dispatch({ type: "submitted" })
        }}
      >
        <DialogBody class="flex w-full min-w-0 flex-col gap-4 px-4 pt-4 pb-2">
          <p class="text-[13px] text-v2-text-text-muted">{language.t("home.project.create.description")}</p>
          <div class="flex w-full min-w-0 flex-col gap-2">
            <label for="create-project-name">{language.t("home.project.create.name")}</label>
            <TextInput
              id="create-project-name"
              type="text"
              appearance="large"
              class="!w-full self-stretch"
              placeholder={language.t("home.project.create.namePlaceholder")}
              value={view().name}
              disabled={view().busy}
              autofocus
              aria-describedby={view().error ? "create-project-error" : undefined}
              onInput={(event) => dispatch({ type: "name.changed", name: event.currentTarget.value })}
            />
            <Show when={view().error}>
              <p id="create-project-error" role="alert">
                {view().error}
              </p>
            </Show>
          </div>
          <div>
            <Button
              type="button"
              variant="ghost-muted"
              disabled={view().busy}
              onClick={() => {
                dialog.close()
                props.onBrowse()
              }}
            >
              {language.t("home.project.create.browse")}
            </Button>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="neutral" disabled={view().busy} onClick={() => dialog.close()}>
            {language.t("common.cancel")}
          </Button>
          <Button type="submit" variant="contrast" disabled={!view().canSubmit}>
            {language.t(view().busy ? "home.project.create.creating" : "home.project.create.action")}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
