interface ImportMetaEnv {
  /** Vite's `base`, the path the build is served under, such as `/opencode/`; `/` at the root. */
  readonly BASE_URL: string
  readonly VITE_OPENCODE_SERVER_MODE?: "none" | "origin"
  readonly VITE_OPENCODE_SERVER_HOST: string
  readonly VITE_OPENCODE_SERVER_PORT: string
  readonly VITE_OPENCODE_CHANNEL?: "local" | "dev" | "beta" | "prod"
  /** The release of the CLI whose server embeds this build. Absent in the hosted web app. */
  readonly VITE_OPENCODE_VERSION?: string
  /** Server the connect screen points at when no server is saved yet, for hosted deployments. */
  readonly VITE_OPENCODE_DEFAULT_SERVER_URL?: string
  /** Locks the UI to one provider's models/integrations (for example `deepseek`). Absent means no lock. */
  readonly VITE_OPENCODE_LOCKED_PROVIDER?: string

  /** Supabase project URL for web sign-in; pair with the publishable key below. Absent means sign-in is disabled. */
  readonly VITE_SUPABASE_URL?: string
  /** Supabase publishable (anon) key. Public by design; never put a secret or service-role key in a VITE_ variable. */
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_SENTRY_DSN?: string
  readonly VITE_SENTRY_ENVIRONMENT?: string
  readonly VITE_SENTRY_RELEASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module "*.png" {
  const src: string
  export default src
}

declare module "*.mp4" {
  const src: string
  export default src
}

export declare module "solid-js" {
  namespace JSX {
    interface Directives {
      sortable: true
    }

    // The Element Timing attribute, which Solid's DOM types do not list.
    interface ImgHTMLAttributes<T> {
      elementtiming?: string
    }
  }
}
