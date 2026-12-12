import { createEffect, createMemo, createSignal, on, onCleanup, untrack } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { useCheckServerHealth } from "@/runtime/server/health"
import { ServerConnection, useServers } from "@/runtime/server/registry"
import { replaceServerConnection } from "@/servers/registry/management"
import {
  selectServerConnectView,
  startServerConnect,
  transitionServerConnect,
  type ServerConnectEffect,
  type ServerConnectEvent,
  type ServerConnectTarget,
  type ServerOriginal,
} from "./machine"

export type ServerConnectControllerOptions =
  | { readonly surface: "screen"; readonly target: Extract<ServerConnectTarget, { kind: "connect" }> }
  | {
      readonly surface: "dialog"
      readonly target: Exclude<ServerConnectTarget, { kind: "connect" }>
      /** The edited server as the registry lists it now; undefined once it is removed. */
      readonly original?: () => ServerOriginal | undefined
      readonly removeTabs: (key: ServerConnection.Key) => void
      /** Closes the dialog. `saved` is the server a successful save stored. */
      readonly onClose: (saved: ServerConnection.Http | undefined) => void
      /** True once the dialog starts closing, so a check that finishes during its exit animation saves nothing. */
      readonly closing?: () => boolean
    }

type ServerConnectIO = {
  pageHref?: string
  check: ReturnType<typeof useCheckServerHealth>
  servers: Pick<ReturnType<typeof useServers>, "list" | "add" | "remove">
}

function useServerConnectIO(): ServerConnectIO {
  const platform = usePlatform()

  return {
    pageHref: platform.platform === "web" ? location.href : undefined,
    check: useCheckServerHealth(),
    servers: useServers(),
  }
}

export function createServerConnectController(options: ServerConnectControllerOptions, io = useServerConnectIO()) {
  const language = useLanguage()
  const initial = startServerConnect(options.target)
  const [machine, setMachine] = createSignal(initial.state)
  let timer: ReturnType<typeof setTimeout> | undefined

  const dispatch = (event: ServerConnectEvent) => {
    const prev = untrack(machine)
    const next = transitionServerConnect(prev, event)

    if (next.state !== prev) setMachine(next.state)
    next.effects.forEach(run)
  }

  const run = (effect: ServerConnectEffect) => {
    if (effect.type === "timer.start") {
      clearTimeout(timer)
      timer = setTimeout(() => dispatch({ type: "submit.timed-out", attempt: effect.attempt }), effect.timeoutMs)

      return
    }

    if (effect.type === "timer.stop") {
      clearTimeout(timer)
      timer = undefined

      return
    }

    if (effect.type === "connect.http") {
      const failed = () =>
        dispatch({
          type: "submit.failed",
          attempt: effect.attempt,
          error: { type: "connection-failed", url: effect.http.url },
        })

      void Promise.try(() => io.check(effect.http)).then(
        (result) =>
          result.type === "healthy"
            ? dispatch({ type: "submit.succeeded", attempt: effect.attempt, http: effect.http })
            : failed(),
        failed,
      )

      return
    }

    if (effect.type === "save") {
      const action = effect.action
      const servers = io.servers

      if (action.type === "connect") {
        // Signing in again keeps the name the user gave this server.
        const existing = servers.list.find(
          (server): server is ServerConnection.Http => server.type === "http" && server.http.url === action.http.url,
        )

        servers.add(
          existing
            ? { ...existing, http: action.http }
            : { type: "http", displayName: action.displayName, http: action.http },
        )

        return
      }

      if (action.type === "add" || options.surface !== "dialog") return void servers.add(action.connection)
      replaceServerConnection(ServerConnection.Key.make(action.originalUrl), action.connection, {
        removeTabs: options.removeTabs,
        add: (server) => servers.add(server),
        remove: (key) => servers.remove(key),
      })

      return
    }

    if (options.surface === "dialog") options.onClose(effect.saved)
  }

  // Runs once the dialog is in the stack, so a server removed before then closes this dialog, not the one below.
  if (options.surface === "dialog" && options.original)
    createEffect(on(options.original, (original) => dispatch({ type: "original.synced", original })))

  if (options.surface === "dialog" && options.closing) {
    const closing = options.closing
    createEffect(() => {
      if (closing()) dispatch({ type: "disposed" })
    })
  }

  onCleanup(() => dispatch({ type: "disposed" }))
  initial.effects.forEach(run)

  const view = createMemo(() =>
    selectServerConnectView(machine(), {
      surface: options.surface,
      pageHref: io.pageHref,
      t: (key) => language.t(key),
    }),
  )

  return { view, dispatch }
}
