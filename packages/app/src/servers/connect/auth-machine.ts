/**
 * The sign-in panel's lifecycle. `working` carries the attempt it belongs to, so a result that lands after the user
 * started something else (or signed out) is rejected instead of resurrecting a stale error or session. OAuth leaves
 * the page, so its attempt never settles here; the returning page load finds the session and dispatches
 * `session.found`.
 */
export type SupabaseAuthState =
  | { readonly status: "idle" }
  | { readonly status: "working"; readonly attempt: number }
  | { readonly status: "signed-in"; readonly email: string | undefined }
  | { readonly status: "confirm-email" }
  | { readonly status: "error"; readonly message: string }

export type SupabaseAuthEvent =
  | { readonly type: "request.started"; readonly attempt: number }
  | { readonly type: "request.succeeded"; readonly attempt: number; readonly email: string | undefined }
  | { readonly type: "request.confirm-email"; readonly attempt: number }
  | { readonly type: "request.failed"; readonly attempt: number; readonly message: string }
  | { readonly type: "session.found"; readonly email: string | undefined }
  | { readonly type: "session.lost" }

export function startSupabaseAuth(): SupabaseAuthState {
  return { status: "idle" }
}

export function transitionSupabaseAuth(state: SupabaseAuthState, event: SupabaseAuthEvent): SupabaseAuthState {
  if (event.type === "session.found") {
    if (state.status === "signed-in" && state.email === event.email) return state

    return { status: "signed-in", email: event.email }
  }

  if (event.type === "session.lost") return state.status === "idle" ? state : { status: "idle" }

  if (event.type === "request.started") {
    if (state.status === "working" || state.status === "signed-in") return state

    return { status: "working", attempt: event.attempt }
  }

  if (state.status !== "working" || state.attempt !== event.attempt) return state

  if (event.type === "request.succeeded") return { status: "signed-in", email: event.email }

  if (event.type === "request.confirm-email") return { status: "confirm-email" }

  return { status: "error", message: event.message }
}

export function selectSupabaseAuthView(state: SupabaseAuthState) {
  return {
    busy: state.status === "working",
    signedIn: state.status === "signed-in",
    email: state.status === "signed-in" ? state.email : undefined,
    error: state.status === "error" ? state.message : undefined,
    confirmEmail: state.status === "confirm-email",
  }
}

export type SupabaseAuthView = ReturnType<typeof selectSupabaseAuthView>
