/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'artifact' selects the Notion-connector repository; anything else uses the HTTP backend. */
  readonly VITE_RUNTIME?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
