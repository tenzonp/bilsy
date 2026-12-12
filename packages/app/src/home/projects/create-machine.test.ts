import { describe, expect, test } from "bun:test"
import {
  projectSlug,
  selectCreateProjectView,
  startCreateProject,
  transitionCreateProject,
  type CreateProjectEvent,
  type CreateProjectState,
} from "./create-machine"

function replay(events: readonly CreateProjectEvent[]) {
  return events.reduce<{ state: CreateProjectState; effects: { type: "create"; attempt: number; name: string }[] }>(
    (result, event) => {
      const next = transitionCreateProject(result.state, event)

      return { state: next.state, effects: [...result.effects, ...next.effects] }
    },
    { state: startCreateProject().state, effects: [] },
  )
}

describe("create project on server", () => {
  test("submitting a name starts one create attempt; a blank name cannot submit", () => {
    expect(replay([{ type: "submitted" }]).effects).toEqual([])

    const creating = replay([{ type: "name.changed", name: "My App" }, { type: "submitted" }])
    expect(creating.state).toMatchObject({ status: "creating", attempt: 1, name: "My App" })
    expect(creating.effects).toEqual([{ type: "create", attempt: 1, name: "My App" }])
    expect(selectCreateProjectView(creating.state)).toMatchObject({ busy: true, canSubmit: false })
  })

  test("a failure returns to editing with its message, and the retry is a new attempt", () => {
    const failed = replay([
      { type: "name.changed", name: "My App" },
      { type: "submitted" },
      { type: "create.failed", attempt: 1, message: "nope" },
    ])

    expect(failed.state).toMatchObject({ status: "editing", attempt: 1, error: "nope" })

    const retried = transitionCreateProject(failed.state, { type: "submitted" })
    expect(retried.state).toMatchObject({ status: "creating", attempt: 2 })
    // The first attempt's late success can no longer land.
    expect(transitionCreateProject(retried.state, { type: "create.succeeded", attempt: 1 }).state).toBe(retried.state)
  })

  test("disposing ignores everything after it", () => {
    const closed = replay([{ type: "name.changed", name: "My App" }, { type: "submitted" }, { type: "disposed" }])
    expect(closed.state.status).toBe("done")
    expect(transitionCreateProject(closed.state, { type: "create.succeeded", attempt: 1 }).state).toBe(closed.state)
  })

  test("slugs are filesystem-safe and unique against existing folders", () => {
    expect(projectSlug("My App!", [])).toBe("my-app")
    expect(projectSlug("  ", [])).toBe("project")
    expect(projectSlug("my-app", ["my-app", "my-app-2"])).toBe("my-app-3")
    expect(projectSlug("../etc", [])).toBe("etc")
  })
})
