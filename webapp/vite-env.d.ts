/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Cloudflare Worker presign endpoint, e.g. https://bleep-upload-worker.<sub>.workers.dev */
  readonly VITE_R2_WORKER_URL: string;
  /** Email shown to participants for withdrawal / contact. */
  readonly VITE_CONTACT_EMAIL: string;
  /** Prolific completion URL base, e.g. https://app.prolific.com/submissions/complete */
  readonly VITE_PROLIFIC_COMPLETE_URL: string;
  /** Prolific return-without-consent code. */
  readonly VITE_PROLIFIC_NOCONSENT_URL: string;
  /** Fixed completion code Prolific assigns to this study. */
  readonly VITE_PROLIFIC_COMPLETION_CODE: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
