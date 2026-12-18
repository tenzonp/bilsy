import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { Loader } from "@opencode/ui/loader"
import { Tooltip } from "@opencode/ui/tooltip"
import { Predicate } from "effect"
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  on,
  onCleanup,
  onMount,
  Show,
  Switch,
  type JSX,
} from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { CodeWindow, CopyPathButton, FileCode } from "./code-block"
import { mountAutomationFlow, type FlowData, type FlowIconKind } from "./flow-canvas"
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

/** Mounts the React Flow canvas (React root isolated from Solid) and feeds it the current automation. */
function FlowCanvas(props: { data: FlowData; label: string }) {
  let host: HTMLDivElement | undefined
  let handle: ReturnType<typeof mountAutomationFlow> | undefined

  onMount(() => {
    if (host) handle = mountAutomationFlow(host, props.data)
  })
  createEffect(
    on(
      () => props.data,
      (data) => handle?.update(data),
    ),
  )
  onCleanup(() => handle?.dispose())

  return <div ref={host} class="automation-flow-canvas" aria-label={props.label} />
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

  const validateBody = () => {
    const value = row().action

    if (value.type === "code") return t("automations.process.validateCode")

    if (value.type === "shell") return t("automations.process.validateShell")

    return /\bgithub\b|\bgh\s|pull request/i.test(value.prompt)
      ? t("automations.process.github")
      : t("automations.process.validateSession")
  }

  const runBody = () => {
    const last = row().lastRunAt

    return last ? `${t("automations.lastRun")} ${relativeTime(last, language)}` : t("automations.process.waiting")
  }

  const completeBody = () => {
    if (props.running) return t("automations.status.running")

    if (failed()) return t("automations.note.failed")

    const last = row().lastRunAt

    return last ? `${t("automations.lastRun")} ${relativeTime(last, language)}` : t("automations.process.waiting")
  }

  const flowData = createMemo<FlowData>(() => {
    const action = row().action

    let actionFlowIcon: FlowIconKind = "terminal"

    if (action.type === "prompt") actionFlowIcon = "chat"

    if (action.type === "code") actionFlowIcon = "code"

    const isGithub = action.type === "prompt" && /\bgithub\b|\bgh\s|pull request/i.test(action.prompt)

    return {
      nodes: [
        {
          id: "trigger",
          kind: "process",
          icon: triggerIcon(row().trigger.type),
          label: t("automations.when"),
          body: props.entry.trigger,
          x: 0,
          y: 150,
          width: 200,
        },
        {
          id: "run",
          kind: "process",
          icon: "bolt",
          label: t("automations.process.start"),
          body: runBody(),
          x: 260,
          y: 150,
          width: 200,
        },
        {
          id: "validate",
          kind: "process",
          variant: "validate",
          icon: isGithub ? "globe" : "check",
          label: t("automations.process.validate"),
          body: validateBody(),
          tone: failed() ? "danger" : undefined,
          x: 520,
          y: 150,
          width: 200,
        },
        {
          id: "decision",
          kind: "decision",
          label: t("automations.process.valid"),
          x: 775,
          y: 125,
          width: 170,
        },
        {
          id: "action",
          kind: "process",
          icon: actionFlowIcon,
          label: t("automations.action"),
          body: t(`automations.kind.${action.type}`),
          x: 1000,
          y: 150,
          width: 200,
        },
        {
          id: "complete",
          kind: "process",
          icon: "checkCircle",
          label: t("automations.process.complete"),
          body: completeBody(),
          tone: row().lastOutcome === "fired" && !failed() ? "success" : undefined,
          x: 1260,
          y: 150,
          width: 200,
        },
        {
          id: "pause",
          kind: "process",
          variant: "pause",
          icon: "pause",
          label: t("automations.process.pause"),
          body: t("automations.process.pauseBody"),
          tone: failed() || row().status === "paused" ? "danger" : undefined,
          x: 775,
          y: 410,
          width: 200,
        },
        {
          id: "rerun",
          kind: "process",
          variant: "rerun",
          icon: "refresh",
          label: t("automations.process.rerun"),
          body: t("automations.process.rerunBody"),
          x: 520,
          y: 410,
          width: 200,
        },
      ],
      edges: [
        { id: "e-trigger-run", source: "trigger", target: "run" },
        { id: "e-run-validate", source: "run", target: "validate" },
        { id: "e-validate-decision", source: "validate", target: "decision" },
        {
          id: "e-decision-action",
          source: "decision",
          target: "action",
          sourceHandle: "yes",
          label: t("automations.process.yes"),
          animated: true,
        },
        { id: "e-action-complete", source: "action", target: "complete" },
        {
          id: "e-decision-pause",
          source: "decision",
          target: "pause",
          sourceHandle: "no",
          label: t("automations.process.no"),
        },
        { id: "e-pause-rerun", source: "pause", target: "rerun", sourceHandle: "left", targetHandle: "right" },
        {
          id: "e-rerun-validate",
          source: "rerun",
          target: "validate",
          sourceHandle: "top",
          targetHandle: "loop",
          label: t("automations.process.rerun"),
          animated: true,
        },
      ],
    }
  })

  const processDiagram = () => (
    <div class="automation-canvas-wrap">
      <FlowCanvas data={flowData()} label={t("automations.view.diagram")} />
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

  const [mode, setMode] = createSignal<"diagram" | "code">("diagram")

  return (
    <article class="automation-detail-root">
      <div class="automation-detail-top">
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
                <Button
                  type="button"
                  variant="neutral"
                  size="small"
                  disabled={props.busy}
                  onClick={props.onTogglePause}
                >
                  {t("automations.action.resume")}
                </Button>
              </Show>
            </div>
          </div>
        </Show>

        {/* Full-screen process diagram first; the actual code and prompt details live in the code view. */}
        <div class="flex items-center gap-1">
          <Button
            type="button"
            variant={mode() === "diagram" ? "neutral" : "ghost-muted"}
            size="small"
            aria-pressed={mode() === "diagram"}
            onClick={() => setMode("diagram")}
          >
            {t("automations.view.diagram")}
          </Button>
          <Button
            type="button"
            variant={mode() === "code" ? "neutral" : "ghost-muted"}
            size="small"
            aria-pressed={mode() === "code"}
            onClick={() => setMode("code")}
          >
            <Icon name="code" size="small" />
            {t("automations.view.code")}
          </Button>
        </div>
      </div>
      <div class="automation-detail-body">
        <Switch>
          <Match when={mode() === "diagram"}>{processDiagram()}</Match>
          <Match when={mode() === "code"}>
            <div class="automation-code-scroll" data-scrollable>
              <div class="automation-code-view">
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
              </div>
            </div>
          </Match>
        </Switch>
        <aside class="automation-side-panel">
          <div class="automation-side-head">
            <span
              class="automation-stage-dot"
              data-live={live() || props.running || undefined}
              data-danger={failed() || undefined}
              aria-hidden="true"
            />
            <span>{t("automations.panel.performance")}</span>
          </div>

          <section class="automation-side-section">
            <dl class="automation-side-metrics">
              <div>
                <dt>{t("automations.status.active")}</dt>
                <dd>
                  <span
                    classList={{
                      "text-v2-state-fg-danger": failed() && !props.running,
                      "text-v2-state-fg-success": live() && !failed(),
                    }}
                  >
                    {props.running
                      ? t("automations.status.running")
                      : failed()
                        ? t("automations.note.failed")
                        : live()
                          ? t("automations.note.live")
                          : statusLabel(row(), t)}
                  </span>
                </dd>
              </div>
              <div>
                <dt>{t("automations.lastRun")}</dt>
                <dd>
                  <Show when={row().lastRunAt} fallback={<span>{t("automations.neverRun")}</span>}>
                    {(at) => <span>{relativeWithDate(at)}</span>}
                  </Show>
                </dd>
              </div>
              <Show when={next()}>
                {(at) => (
                  <div>
                    <dt>{t("automations.nextRunLabel")}</dt>
                    <dd>
                      <span>{relativeWithDate(at)}</span>
                      <span class="text-v2-text-text-faint"> · </span>
                      <span>{timeWithZone(() => formatDate(at(), row().tz, language))}</span>
                    </dd>
                  </div>
                )}
              </Show>
              <div>
                <dt>{t("automations.panel.runs")}</dt>
                <dd>{language.plural("automations.runCount", row().runCount)}</dd>
              </div>
            </dl>
          </section>

          <section class="automation-side-section">
            <h3 class="automation-side-title">{t("automations.flow")}</h3>
            <ol class="automation-side-steps">
              <For
                each={[
                  {
                    icon: triggerIcon(row().trigger.type),
                    label: t("automations.when"),
                    value: props.entry.trigger,
                  },
                  {
                    icon: "bolt" as const,
                    label: t("automations.process.start"),
                    value: runBody(),
                  },
                  {
                    icon: "check" as const,
                    label: t("automations.process.validate"),
                    value: validateBody(),
                  },
                  {
                    icon: actionIcon(row().action.type),
                    label: t("automations.action"),
                    value: t(`automations.kind.${row().action.type}`),
                  },
                  { icon: "check" as const, label: t("automations.process.complete"), value: completeBody() },
                ]}
              >
                {(step) => (
                  <li class="automation-side-step">
                    <span class="automation-side-step-icon">
                      <Icon name={step.icon} class="size-3.5" />
                    </span>
                    <span class="min-w-0">
                      <span class="automation-side-step-label">{step.label}</span>
                      <span class="automation-side-step-value">
                        <bdi>{step.value}</bdi>
                      </span>
                    </span>
                  </li>
                )}
              </For>
            </ol>
          </section>

          <section class="automation-side-section">
            <h3 class="automation-side-title">{t("automations.panel.details")}</h3>
            <dl class="automation-side-metrics">
              <div>
                <dt>{t("automations.folder")}</dt>
                <dd class="min-w-0">
                  <CopyPathButton path={row().directory} />
                </dd>
              </div>
              <Show when={row().sessionID && props.entry.creator}>
                {(name) => (
                  <div>
                    <dt>{t("automations.creator")}</dt>
                    <dd class="min-w-0">{link(() => row().sessionID!, name)}</dd>
                  </div>
                )}
              </Show>
              <Show when={row().expires && row().status !== "done"}>
                <div>
                  <dt>{t("automations.expires")}</dt>
                  <dd>{timeWithZone(() => formatDate(row().expires!, row().tz, language))}</dd>
                </div>
              </Show>
            </dl>
          </section>
        </aside>
      </div>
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
