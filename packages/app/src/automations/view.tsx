import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { Loader } from "@opencode/ui/loader"
import { Tooltip } from "@opencode/ui/tooltip"
import { Predicate } from "effect"
import { createMemo, For, Show, type JSX } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { CodeWindow, CopyPathButton, FileCode } from "./code-block"
import { formatDate, relativeTime, shortDuration, statusLabel, triggerTimeSpan } from "./format"
import type { AutomationItem } from "./model"

function triggerIcon(type: AutomationItem["row"]["trigger"]["type"]) {
  switch (type) {
    case "every":
      return "refresh" as const
    case "cron":
      return "calendar" as const
    case "event":
      return "terminal" as const
    case "at":
      return "clock" as const
  }
}

function actionIcon(type: AutomationItem["row"]["action"]["type"]) {
  switch (type) {
    case "shell":
      return "terminal" as const
    case "code":
      return "code" as const
    case "prompt":
      return "speech-bubble" as const
  }
}

/** One automation as a gallery card: status pill, a trigger-to-action flow preview, and quiet footer actions. */
export function AutomationCard(props: {
  entry: AutomationItem
  running: boolean
  busy: boolean
  onOpen: () => void
  onRunNow: () => void
  onTogglePause: () => void
}) {
  const language = useLanguage()
  const t = language.t
  const row = () => props.entry.row
  const failed = () => row().lastOutcome === "failed" && row().status !== "done"
  const live = () => row().status === "active" && row().trigger.type === "event"
  const next = () => (row().status === "active" ? row().nextDueAt : undefined)

  const pill = () => {
    if (props.running) return { tone: "running", label: t("automations.status.running") }

    if (failed()) return { tone: "danger", label: t("automations.note.failed") }

    if (live()) return { tone: "live", label: t("automations.note.live") }

    return { tone: row().status, label: statusLabel(row(), t) }
  }

  const meta = () => {
    const due = next()

    if (due) return t("automations.nextRun", { time: shortDuration(due, language) })

    const last = row().lastRunAt

    if (last) return `${t("automations.lastRun")} ${relativeTime(last, language)}`

    return t("automations.neverRun")
  }

  return (
    <div class="automation-card" data-status={row().status} data-failed={failed() || undefined}>
      <button type="button" class="automation-card-main" onClick={props.onOpen}>
        <span class="automation-card-top">
          <span class="automation-card-icon">
            <Show when={props.running} fallback={<Icon name={actionIcon(row().action.type)} class="size-4" />}>
              <Loader class="size-3.5" />
            </Show>
          </span>
          <span class="automation-pill" data-tone={pill().tone}>
            <span class="automation-pill-dot" aria-hidden="true" />
            {pill().label}
          </span>
          <span class="automation-card-chevron" aria-hidden="true">
            <Icon name="chevron-right" class="size-3.5" />
          </span>
        </span>
        <span class="automation-card-name">
          <bdi>{row().name}</bdi>
        </span>
        <span class="automation-card-flow" aria-hidden="true">
          <span class="automation-flow-chip">
            <Icon name={triggerIcon(row().trigger.type)} class="size-3.5 shrink-0" />
            <bdi class="truncate">{props.entry.trigger}</bdi>
          </span>
          <Icon name="arrow-right" class="automation-flow-arrow size-3.5 shrink-0" />
          <span class="automation-flow-chip">
            <Icon name={actionIcon(row().action.type)} class="size-3.5 shrink-0" />
            <span class="truncate">{t(`automations.kind.${row().action.type}`)}</span>
          </span>
        </span>
        <Show when={props.running || failed() || live()}>
          <span class="sr-only">{pill().label}</span>
        </Show>
      </button>
      <div class="automation-card-footer">
        <span class="automation-card-meta">
          <Icon name="clock" class="size-3 shrink-0" />
          <span class="truncate">{meta()}</span>
        </span>
        <Show when={row().runCount > 0}>
          <span class="automation-card-runs">{language.plural("automations.runCount", row().runCount)}</span>
        </Show>
        <span class="automation-card-actions">
          <Show when={row().status === "active" && row().trigger.type !== "event"}>
            <Show
              when={props.running}
              fallback={
                <Button type="button" variant="ghost-muted" size="small" disabled={props.busy} onClick={props.onRunNow}>
                  {t("automations.action.runNow")}
                </Button>
              }
            >
              <Button type="button" variant="loading" size="small" class="!ps-1.5">
                <Loader class="size-3.5 shrink-0" />
                {t("automations.action.running")}
              </Button>
            </Show>
          </Show>
          <Show when={row().status !== "done"}>
            <Button
              type="button"
              variant="ghost-muted"
              size="small"
              disabled={props.busy}
              onClick={props.onTogglePause}
            >
              {t(row().status === "paused" ? "automations.action.resume" : "automations.action.pause")}
            </Button>
          </Show>
        </span>
      </div>
    </div>
  )
}

export function AutomationInspector(props: {
  entry: AutomationItem
  busy: boolean
  running: boolean
  context: string[]
  onBack: () => void
  onNew?: () => void
  onTogglePause: () => void
  onRunNow: () => void
  onFixInSession: () => void
  onOpenSession: (id: string) => void
  onDelete: () => void
}) {
  const language = useLanguage()
  const t = language.t
  const row = () => props.entry.row

  const event = createMemo(() => {
    const trigger = row().trigger

    return trigger.type === "event" ? trigger : undefined
  })

  const eventFilterTooltip = createMemo(() => {
    const value = event()?.args

    if (!value) return

    const entries = Object.entries(value)

    if (!entries.length) return

    if (entries.some(([, item]) => Predicate.isObject(item))) return JSON.stringify(value, null, 2)

    return entries.map(([key, item]) => `${key} = ${JSON.stringify(item)}`).join(", ")
  })

  const next = () => (row().status === "active" ? row().nextDueAt : undefined)
  const failed = () => row().lastOutcome === "failed" && row().status !== "done"
  const expired = () => row().status === "done" && row().lastOutcome === "expired"
  const scheduleSpan = createMemo(() => triggerTimeSpan(row(), props.entry.trigger))

  // Takes accessors: `Show` keeps its children when the selection moves to another automation.
  const link = (id: () => string, name: () => string) => (
    <button
      type="button"
      onClick={() => props.onOpenSession(id())}
      class="inline max-w-full text-start font-[530] text-v2-text-text-base underline decoration-v2-border-border-strong underline-offset-[3px] hover:decoration-current"
    >
      <bdi>{name()}</bdi>
    </button>
  )

  const action = () => {
    const value = row().action

    switch (value.type) {
      case "prompt": {
        const session = value.to.session

        return {
          type: "prompt" as const,
          summary: session
            ? language.rich("automations.do.prompt", {
                session: link(
                  () => session,
                  () => props.entry.recipient ?? t("automations.session.unknown"),
                ),
              })
            : t("automations.do.subagent", { agent: value.to.subagent ?? "" }),
          body: value.prompt,
        }
      }

      case "code":
        return {
          type: "code" as const,
          summary: language.rich("automations.do.code", {
            token: (
              <code class="rounded-[4px] border-[0.5px] border-v2-border-border-base bg-v2-background-bg-layer-01 px-1 py-px font-mono text-[11.5px] text-v2-text-text-base">
                send
              </code>
            ),
          }),
          body: value.code,
          args: value.args === undefined ? undefined : JSON.stringify(value.args, null, 2),
        }

      case "shell":
        return {
          type: "shell" as const,
          summary: t("automations.do.shell"),
          body: value.command,
        }
    }
  }

  const timeWithZone = (text: () => string) => (
    <Tooltip placement="top" value={row().tz} class="!inline-flex">
      <span class="cursor-default text-v2-text-text-base underline decoration-dotted decoration-v2-border-border-strong underline-offset-[3px]">
        {text()}
      </span>
    </Tooltip>
  )

  const relativeWithDate = (at: () => number) => <time>{relativeTime(at(), language)}</time>

  const live = () => row().status === "active" && !!event()

  const headerStatus = () => {
    if (props.running) return t("automations.status.running")

    if (failed()) return t("automations.note.failed")

    if (expired() && row().expires)
      return language.rich("automations.endedOn", {
        date: timeWithZone(() => formatDate(row().expires!, row().tz, language)),
      })

    if (live()) return t("automations.note.live")

    if (row().status === "paused") return t("automations.status.paused")

    return statusLabel(row(), t)
  }

  const scheduleInline = () => {
    const span = scheduleSpan()

    if (!span) return <bdi>{props.entry.trigger}</bdi>

    return (
      <bdi>
        {span.before}
        {timeWithZone(() => span.time)}
        {span.after}
      </bdi>
    )
  }

  const flowStage = () => (
    <div class="automation-stage">
      <div class="automation-stage-head">
        <span class="automation-stage-title">
          <span
            class="automation-stage-dot"
            data-live={live() || props.running || undefined}
            data-danger={failed() || undefined}
            aria-hidden="true"
          />
          {t("automations.view.diagram")}
        </span>
        <Show when={next()}>
          {(at) => (
            <span class="automation-stage-next">
              <Icon name="clock" class="size-3.5 shrink-0" />
              {t("automations.nextRunLabel")} <span>{relativeWithDate(at)}</span>
            </span>
          )}
        </Show>
      </div>
      <div class="automation-flow" aria-label={t("automations.view.diagram")}>
        <div class="automation-flow-node">
          <div class="automation-flow-node-head">
            <span class="automation-flow-node-icon">
              <Icon name={triggerIcon(row().trigger.type)} class="size-4" />
            </span>
            <span>{t("automations.when")}</span>
          </div>
          <p class="automation-flow-node-body">
            <bdi>{props.entry.trigger}</bdi>
          </p>
        </div>
        <div class="automation-flow-connector" data-live={live() || props.running || undefined} aria-hidden="true">
          <span class="automation-flow-line" />
          <span class="automation-flow-pulse" />
          <span class="automation-flow-arrow-badge">
            <Icon name="arrow-right" class="size-3.5" />
          </span>
        </div>
        <div class="automation-flow-node">
          <div class="automation-flow-node-head">
            <span class="automation-flow-node-icon">
              <Icon name={actionIcon(row().action.type)} class="size-4" />
            </span>
            <span>{t("automations.action")}</span>
          </div>
          <div class="automation-flow-node-body">{t(`automations.kind.${row().action.type}`)}</div>
        </div>
      </div>
      <p class="automation-flow-meta">
        <Show when={row().lastRunAt} fallback={<span>{t("automations.neverRun")}</span>}>
          {(at) => (
            <span>
              {t("automations.lastRun")} <span>{relativeWithDate(at)}</span>
            </span>
          )}
        </Show>
      </p>
    </div>
  )

  const actionCode = () => (
    <SubjectSection title={t("automations.action")} description={action().summary}>
      <ActionCodeBody entry={props.entry} />
    </SubjectSection>
  )

  const argsJson = createMemo(() => {
    const value = action()

    return value.type === "code" ? value.args : undefined
  })

  return (
    <article class="flex w-full flex-col gap-7">
      <button type="button" class="automations-back" onClick={props.onBack}>
        <Icon name="arrow-left" class="automations-back-icon size-3.5" />
        <span>{t("automations.back")}</span>
      </button>

      {/* Header: title, live status & inline schedule, then the run controls. */}
      <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 border-b-[0.5px] border-v2-border-border-base pb-6">
        <div class="min-w-[240px] flex-1">
          <h2 dir="auto" class="truncate text-[20px] leading-7 font-[640] tracking-[-0.13px] text-v2-text-text-base">
            {row().name}
          </h2>
          <p class="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[13px] leading-5 font-[440] tracking-[-0.04px] text-v2-text-text-muted">
            <span
              aria-live="polite"
              classList={{
                "inline-flex items-center gap-1.5 text-v2-text-text-base": props.running,
                "inline-flex items-center gap-1.5 text-v2-state-fg-danger": failed() && !props.running,
                "inline-flex items-center gap-1.5 text-v2-state-fg-success": live() && !failed(),
                "text-v2-text-text-base": row().status === "active" && !live() && !failed() && !props.running,
              }}
            >
              <Show
                when={props.running}
                fallback={
                  <Show when={failed() || live()}>
                    <span class="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
                  </Show>
                }
              >
                <Loader class="size-3 shrink-0 self-center" />
              </Show>
              {headerStatus()}
            </span>
            <span class="text-v2-text-text-faint">·</span>
            <Show
              when={!event()}
              fallback={
                <Show when={eventFilterTooltip()} fallback={<bdi class="break-words">{props.entry.trigger}</bdi>}>
                  {(filter) => (
                    <Tooltip
                      placement="top"
                      value={<span class="font-mono text-[11px]">{filter()}</span>}
                      class="!inline-flex"
                    >
                      <bdi class="cursor-default break-words text-v2-text-text-base underline decoration-dotted decoration-v2-border-border-strong underline-offset-[3px]">
                        {props.entry.trigger}
                      </bdi>
                    </Tooltip>
                  )}
                </Show>
              }
            >
              <span>{scheduleInline()}</span>
            </Show>
            <Show when={props.context.length > 0}>
              <span class="text-v2-text-text-faint">·</span>
              <Parts items={props.context} />
            </Show>
          </p>
        </div>

        <div class="flex shrink-0 flex-wrap items-center justify-end gap-2">
          <Show when={props.onNew}>
            <Button type="button" variant="neutral" size="small" onClick={props.onNew}>
              <Icon name="plus" size="small" />
              {t("automations.new")}
            </Button>
          </Show>
          <Show when={row().status === "active" && !event()}>
            <Show
              when={props.running}
              fallback={
                <Button type="button" variant="neutral" size="small" disabled={props.busy} onClick={props.onRunNow}>
                  {t("automations.action.runNow")}
                </Button>
              }
            >
              <Button type="button" variant="loading" size="small" class="!ps-1.5">
                <Loader class="size-3.5 shrink-0" />
                {t("automations.action.running")}
              </Button>
            </Show>
          </Show>
          <Show when={row().status !== "done"}>
            <Button type="button" variant="neutral" size="small" disabled={props.busy} onClick={props.onTogglePause}>
              {t(row().status === "paused" ? "automations.action.resume" : "automations.action.pause")}
            </Button>
          </Show>
          <Button type="button" variant="danger" size="small" disabled={props.busy} onClick={props.onDelete}>
            {t("automations.delete.button")}
          </Button>
        </div>
      </header>

      {/* Calm neutral failure card */}
      <Show when={failed()}>
        <div
          role="alert"
          class="flex items-start justify-between gap-4 rounded-[8px] bg-v2-background-bg-layer-01 px-4 py-3.5 shadow-[inset_0_0_0_0.5px_var(--v2-border-border-muted)]"
        >
          <div class="min-w-0 flex-1 text-[13px] leading-5 tracking-[-0.04px]">
            <div class="font-[530] text-v2-state-fg-danger">
              {row().status === "paused" ? statusLabel(row(), t) : t("automations.lastRunFailed")}
              <Show when={row().lastRunAt}>
                {(at) => <span class="font-[440] text-v2-text-text-muted"> · {relativeTime(at(), language)}</span>}
              </Show>
            </div>
            <Show when={row().lastOutput}>
              {(output) => (
                <pre
                  data-scrollable
                  dir="ltr"
                  class="m-0 mt-1.5 max-h-32 overflow-auto whitespace-pre-wrap break-words font-mono text-[12px] leading-5 text-v2-text-text-muted select-text"
                >
                  {output()}
                </pre>
              )}
            </Show>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <Button type="button" variant="neutral" size="small" onClick={props.onFixInSession}>
              {t("automations.action.fixInSession")}
            </Button>
            <Show when={row().status === "paused"}>
              <Button type="button" variant="neutral" size="small" disabled={props.busy} onClick={props.onTogglePause}>
                {t("automations.action.resume")}
              </Button>
            </Show>
          </div>
        </div>
      </Show>

      {/* Diagram first, on its own canvas; the code window follows below it. */}
      {flowStage()}
      {actionCode()}

      {/* Arguments section (separate from the action code block) */}
      <Show when={argsJson()}>
        {(args) => (
          <SubjectSection title={t("automations.args")} description={t("automations.argsHint")}>
            <CodeWindow name="args.json" icon="code" copyText={args()}>
              <FileCode code={args()} name="args.json" />
            </CodeWindow>
          </SubjectSection>
        )}
      </Show>

      {/* Last output (shown only when there is output and not already in the failure card) */}
      <Show when={!failed() ? row().lastOutput : undefined}>
        {(output) => (
          <SubjectSection
            title={t("automations.lastOutput")}
            description={
              <Show when={row().lastRunAt}>
                {(at) => (
                  <span class="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span>{relativeWithDate(at)}</span>
                    <span class="text-v2-text-text-faint">·</span>
                    <span>{timeWithZone(() => formatDate(at(), row().tz, language))}</span>
                  </span>
                )}
              </Show>
            }
          >
            <CodeWindow name="output.txt" icon="terminal" copyText={output()}>
              <pre
                data-scrollable
                dir="ltr"
                class="m-0 max-h-56 overflow-auto whitespace-pre-wrap break-words px-3.5 py-[10px] pe-3.5 font-mono text-[12px] leading-5 text-v2-text-text-base select-text"
              >
                {output()}
              </pre>
            </CodeWindow>
          </SubjectSection>
        )}
      </Show>

      {/* Quiet metadata tiles */}
      <dl class="automation-meta-grid">
        <Show when={next()}>
          {(at) => (
            <div class="automation-meta-tile">
              <dt>{t("automations.nextRunLabel")}</dt>
              <dd>
                <span>{relativeWithDate(at)}</span>
                <span class="text-v2-text-text-faint"> · </span>
                <span>{timeWithZone(() => formatDate(at(), row().tz, language))}</span>
              </dd>
            </div>
          )}
        </Show>

        <div class="automation-meta-tile">
          <dt>{t("automations.lastRun")}</dt>
          <dd>
            <Show
              when={row().lastRunAt}
              fallback={<span class="text-v2-text-text-muted">{t("automations.neverRun")}</span>}
            >
              {(at) => <span>{relativeWithDate(at)}</span>}
            </Show>
          </dd>
        </div>

        <div class="automation-meta-tile">
          <dt>{t("automations.folder")}</dt>
          <dd class="min-w-0">
            <CopyPathButton path={row().directory} />
          </dd>
        </div>

        <Show when={row().sessionID && props.entry.creator}>
          {(name) => (
            <div class="automation-meta-tile">
              <dt>{t("automations.creator")}</dt>
              <dd class="min-w-0">{link(() => row().sessionID!, name)}</dd>
            </div>
          )}
        </Show>

        <Show when={row().expires && row().status !== "done"}>
          <div class="automation-meta-tile">
            <dt>{t("automations.expires")}</dt>
            <dd class="text-v2-text-text-muted">
              {timeWithZone(() => formatDate(row().expires!, row().tz, language))}
            </dd>
          </div>
        </Show>
      </dl>
    </article>
  )
}

function ActionCodeBody(props: { entry: AutomationItem }) {
  const value = () => props.entry.row.action

  return (
    <Show when={value()} fallback={null} keyed>
      {(action) => {
        if (action.type === "prompt")
          return (
            <CodeWindow name="prompt.txt" icon="speech-bubble" copyText={action.prompt}>
              <div
                data-scrollable
                dir="auto"
                class="max-h-64 overflow-auto whitespace-pre-wrap break-words px-3.5 py-[10px] pe-3.5 text-[13px] leading-5 text-v2-text-text-base select-text"
              >
                {action.prompt}
              </div>
            </CodeWindow>
          )

        if (action.type === "shell")
          return (
            <CodeWindow name="command.sh" icon="terminal" copyText={action.command}>
              <pre
                data-scrollable
                dir="ltr"
                class="m-0 max-h-64 overflow-auto whitespace-pre-wrap break-words px-3.5 py-[10px] pe-3.5 font-mono text-[13px] leading-5 font-[440] tracking-[-0.04px] text-v2-text-text-base select-text"
              >
                {action.command}
              </pre>
            </CodeWindow>
          )

        return (
          <CodeWindow name="action.js" icon="code" copyText={action.code}>
            <FileCode code={action.code} name="action.js" />
          </CodeWindow>
        )
      }}
    </Show>
  )
}

function SubjectSection(props: { title: JSX.Element; description?: JSX.Element; children?: JSX.Element }) {
  return (
    <section class="flex flex-col gap-2.5">
      <div class="flex flex-col">
        <h3 class="text-[13px] leading-5 font-[530] tracking-[-0.04px] text-v2-text-text-base">{props.title}</h3>
        <Show when={props.description}>
          {(description) => (
            <div class="text-[13px] leading-5 font-[440] tracking-[-0.04px] text-v2-text-text-muted">
              {description()}
            </div>
          )}
        </Show>
      </div>
      {props.children}
    </section>
  )
}

function Parts(props: { items: string[] }) {
  return (
    <For each={props.items}>
      {(item, index) => (
        <>
          <Show when={index() > 0}> · </Show>
          <bdi>{item}</bdi>
        </>
      )}
    </For>
  )
}
