/**
 * The create-project-on-server form. `creating` carries its attempt so a result landing after the user edited the
 * name again (or the dialog closed) is ignored instead of opening a session for a stale name.
 */
export type CreateProjectState =
  | { readonly status: "editing"; readonly attempt: number; readonly name: string; readonly error?: string }
  | { readonly status: "creating"; readonly attempt: number; readonly name: string }
  | { readonly status: "done"; readonly attempt: number; readonly name: string }

export type CreateProjectEvent =
  | { readonly type: "name.changed"; readonly name: string }
  | { readonly type: "submitted" }
  | { readonly type: "create.succeeded"; readonly attempt: number }
  | { readonly type: "create.failed"; readonly attempt: number; readonly message: string }
  | { readonly type: "disposed" }

export type CreateProjectEffect = { readonly type: "create"; readonly attempt: number; readonly name: string }

export type CreateProjectTransition = {
  readonly state: CreateProjectState
  readonly effects: readonly CreateProjectEffect[]
}

export function startCreateProject(): CreateProjectTransition {
  return { state: { status: "editing", attempt: 0, name: "" }, effects: [] }
}

export function transitionCreateProject(state: CreateProjectState, event: CreateProjectEvent): CreateProjectTransition {
  const same = { state, effects: [] }

  if (event.type === "disposed") return { state: { status: "done", attempt: -1, name: "" }, effects: [] }

  if (state.status === "done") return same

  if (event.type === "name.changed") {
    if (state.status !== "editing") return same

    if (state.name === event.name && !state.error) return same

    return { state: { status: "editing", attempt: state.attempt, name: event.name }, effects: [] }
  }

  if (event.type === "submitted") {
    if (state.status !== "editing" || !projectName(state.name)) return same
    const attempt = state.attempt + 1

    return {
      state: { status: "creating", attempt, name: state.name },
      effects: [{ type: "create", attempt, name: state.name }],
    }
  }

  if (state.status !== "creating" || event.attempt !== state.attempt) return same

  if (event.type === "create.succeeded")
    return { state: { status: "done", attempt: state.attempt, name: state.name }, effects: [] }

  if (event.type === "create.failed")
    return { state: { status: "editing", attempt: state.attempt, name: state.name, error: event.message }, effects: [] }

  return same
}

export function projectName(value: string) {
  return value.trim()
}

/** The folder a project name creates on the server: `projects/<slug>`, unique against the names already there. */
export function projectSlug(value: string, existing: Iterable<string>) {
  const base =
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "project"

  const taken = new Set(existing)
  let candidate = base
  let suffix = 2

  while (taken.has(candidate)) candidate = `${base}-${suffix++}`

  return candidate
}

export function selectCreateProjectView(state: CreateProjectState) {
  return {
    name: state.status === "done" ? "" : state.name,
    busy: state.status === "creating",
    canSubmit: state.status === "editing" && projectName(state.name).length > 0,
    error: state.status === "editing" ? state.error : undefined,
  }
}

export type CreateProjectView = ReturnType<typeof selectCreateProjectView>
