import { address, field, serverLab, token } from "./connect.fixture"
import type { ServerConnectTarget } from "./machine"

const edit = {
  kind: "edit",
  original: { url: address, displayName: "Build cluster", token: "fixture-token", unauthorized: false },
} satisfies ServerConnectTarget

const signedOut = {
  kind: "edit",
  original: { url: address, displayName: "Build cluster", token: undefined, unauthorized: true },
} satisfies ServerConnectTarget

export default {
  title: "App/Dialogs/Add Server",
  id: "app-dialog-add-server",
}

export const AddServer = serverLab()

export const AddServerFilled = serverLab({ events: [field("url", address), token()] })

export const EditServer = serverLab({ target: edit })

export const SignedOutServer = serverLab({ target: signedOut })
