import { address, field, screenLab, submit, token } from "./connect.fixture"

export default {
  title: "App/Servers/Connect to Server",
  id: "app-connect-to-server",
  parameters: { layout: "fullscreen" },
}

export const Default = screenLab()

export const WithServerAddress = screenLab({ url: address })

export const AutoConnectsOnSignIn = screenLab({ events: [token()] })

export const Checking = screenLab({ events: [field("url", address), token(), submit], check: "pending" })

export const ConnectionFailed = screenLab({ events: [field("url", address), token(), submit], check: "unreachable" })

export const InvalidAddress = screenLab({ events: [field("url", "file:///example"), token(), submit] })

export const SignedOut = screenLab({ url: "https://saved.example.test" })
