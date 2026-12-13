/// <reference types="vite/client" />

// FR40 — identité du build, injectée par vite.config.ts (define)
declare const __APP_VERSION__: string
/** Identifiant unique du build (date ISO), comparé à /version.json */
declare const __BUILD_ID__: string
declare const __BUILD_DATE__: string
/** Commit court (CI) ; vide en local */
declare const __BUILD_COMMIT__: string
