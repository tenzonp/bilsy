import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Icon } from "@opencode/ui/icon"
import { Loader } from "@opencode/ui/loader"
import { TextInput } from "@opencode/ui/text-input"
import { For, Show } from "solid-js"
import { AutomationCard, AutomationInspector } from "./view"
import { CollapsedSidebarToggleSpace } from "@/shell/sidebar-toggle"
import { type AutomationItem, createAutomationsController } from "./model"
import "./automations.css"

export function AutomationsScreen() {
  const controller = createAutomationsController()
  const dialog = useDialog()
  const language = controller.language

  function confirmDelete(entry: AutomationItem) {
    const name = entry.row.name
    void dialog.show(() => (
      <Dialog fit>
        <DialogHeader hideClose>
          <DialogTitleGroup
            title={language.t("automations.delete.title")}
            description={language.t("automations.delete.confirm", { name })}
          />
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" autofocus onClick={() => dialog.close()}>
            {language.t("common.cancel")}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              controller.back()
              void controller.update(entry, "delete")
              dialog.close()
            }}
          >
            {language.t("automations.delete.button")}
          </Button>
        </DialogFooter>
      </Dialog>
    ))
  }

  const filters = () => [
    { value: "all" as const, label: language.t("automations.filter.all"), count: controller.counts().all },
    { value: "active" as const, label: language.t("automations.status.active"), count: controller.counts().active },
    { value: "paused" as const, label: language.t("automations.status.paused"), count: controller.counts().paused },
    { value: "done" as const, label: language.t("automations.status.done"), count: controller.counts().done },
  ]

  return (
    <div
      data-slot="automations-panel"
      class="automations-screen mx-[var(--shell-inline-inset,8px)] mb-[var(--shell-bottom-inset,8px)] mt-[var(--shell-top-inset,8px)] flex min-h-0 flex-1 flex-col self-stretch overflow-hidden rounded-[10px] bg-v2-background-bg-base shadow-[var(--v2-elevation-raised)]"
    >
      <Show
        when={controller.entries().length > 0}
        fallback={
          <>
            <div
              data-slot="automations-header"
              data-tauri-drag-region
              class="flex h-12 shrink-0 items-center gap-2 px-3"
            >
              <CollapsedSidebarToggleSpace />
              <h1 class="truncate text-[13px] leading-4 font-[530] tracking-[-0.04px] text-v2-text-text-base">
                {language.t("automations.title")}
              </h1>
            </div>

            <div class="mx-auto flex w-full max-w-[440px] flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
              <div class="flex flex-col items-center gap-2">
                <span class="text-v2-icon-icon-muted">
                  <Show when={controller.loading()} fallback={<Icon name="clock" />}>
                    <Loader />
                  </Show>
                </span>
                <div class="flex flex-col items-center gap-1 text-[13px] leading-5 tracking-[-0.04px]">
                  <h2 class="font-[530] text-v2-text-text-base">
                    {language.t(
                      controller.failed()
                        ? "automations.failed"
                        : controller.loading()
                          ? "automations.loading"
                          : "automations.empty.title",
                    )}
                  </h2>
                  <Show when={controller.draftTarget() && !controller.loading() && !controller.failed()}>
                    <p class="font-[440] text-v2-text-text-muted">{language.t("automations.empty.description")}</p>
                  </Show>
                </div>
              </div>
              <Show when={controller.draftTarget() && !controller.loading() && !controller.failed()}>
                <Button variant="neutral" size="small" onClick={() => controller.openNewAutomation()}>
                  <Icon name="plus" size="small" />
                  {language.t("automations.empty.cta")}
                </Button>
              </Show>
            </div>
          </>
        }
      >
        <div data-scrollable class="automations-page" data-detail={controller.opened() ? "" : undefined}>
          <Show
            when={controller.opened()}
            fallback={
              <>
                {/* Gallery header: title, count, search, and creation. */}
                <header class="automations-hero">
                  <div class="flex min-w-0 items-start gap-2">
                    <CollapsedSidebarToggleSpace start={20} class="mt-2 lg:hidden" />
                    <div class="min-w-0">
                      <h1 class="automations-hero-title">{language.t("automations.title")}</h1>
                      <p class="automations-hero-sub">
                        {language.plural("automations.count", controller.entries().length)}
                      </p>
                    </div>
                  </div>
                  <div class="automations-hero-actions">
                    <div class="automations-search" data-empty={!controller.state.query || undefined}>
                      <TextInput
                        type="search"
                        class="w-full"
                        value={controller.state.query}
                        onInput={(event) => controller.setQuery(event.currentTarget.value)}
                        placeholder={language.t("automations.search")}
                        aria-label={language.t("automations.search")}
                        leadingIcon={<Icon name="magnifying-glass" />}
                        showClearButton
                        clearIcon="close"
                        onClearClick={() => controller.setQuery("")}
                        spellcheck={false}
                        autocomplete="off"
                      />
                    </div>
                    <Show when={controller.draftTarget()}>
                      <Button
                        data-action="automations-new"
                        variant="neutral"
                        size="small"
                        onClick={() => controller.openNewAutomation()}
                      >
                        <Icon name="plus" size="small" />
                        {language.t("automations.new")}
                      </Button>
                    </Show>
                  </div>
                </header>

                <div class="automations-filters" role="group" aria-label={language.t("automations.title")}>
                  <For each={filters()}>
                    {(item) => (
                      <button
                        type="button"
                        class="automation-chip"
                        data-active={controller.state.filter === item.value || undefined}
                        aria-pressed={controller.state.filter === item.value}
                        onClick={() => controller.setFilter(item.value)}
                      >
                        <span>{item.label}</span>
                        <span class="automation-chip-count">{item.count}</span>
                      </button>
                    )}
                  </For>
                </div>

                <Show
                  when={controller.filtered().length > 0}
                  fallback={<div class="automations-empty-filtered">{language.t("automations.empty.filtered")}</div>}
                >
                  <div class="automation-grid">
                    <For each={controller.filtered()}>
                      {(entry) => (
                        <AutomationCard
                          entry={entry}
                          running={controller.running(entry)}
                          busy={controller.busy()}
                          onOpen={() => controller.openEntry(entry.key)}
                          onRunNow={() => controller.update(entry, "run")}
                          onTogglePause={() =>
                            controller.update(entry, entry.row.status === "paused" ? "resume" : "pause")
                          }
                        />
                      )}
                    </For>
                  </div>
                </Show>
              </>
            }
          >
            {(entry) => (
              <div class="automations-detail">
                <AutomationInspector
                  entry={entry()}
                  busy={controller.busy()}
                  running={controller.running(entry())}
                  context={controller.context(entry())}
                  onBack={() => controller.back()}
                  onNew={controller.draftTarget() ? () => controller.openNewAutomation() : undefined}
                  onTogglePause={() => controller.update(entry(), entry().row.status === "paused" ? "resume" : "pause")}
                  onRunNow={() => controller.update(entry(), "run")}
                  onFixInSession={() => controller.fixInSession(entry())}
                  onOpenSession={(id) => controller.openSession(entry(), id)}
                  onDelete={() => confirmDelete(entry())}
                />
              </div>
            )}
          </Show>
        </div>
      </Show>
    </div>
  )
}
