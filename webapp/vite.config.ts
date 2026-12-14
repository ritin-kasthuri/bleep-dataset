import { defineConfig } from 'vite';

// No COOP/COEP headers on purpose: the AudioWorklet streams frames to the main
// thread via port.postMessage rather than a SharedArrayBuffer, so cross-origin
// isolation is not needed (and would complicate the direct PUT to R2).
export default defineConfig({
  root: '.',
  build: {
    target: 'es2022',
    outDir: 'dist',
    // Off in production: a deployed source map reconstructs the original TS
    // (names, comments, structure) for anyone with DevTools. The minified bundle
    // is still readable, but we don't hand out the annotated source.
    sourcemap: false,
  },
  server: {
    // Must match an origin allowed by the R2 bucket CORS policy (localhost:3000
    // / :5000) so the browser's direct PUT to R2 is not blocked. strictPort
    // fails loudly rather than silently falling back to another port.
    port: 3000,
    strictPort: true,
    // getUserMedia requires a secure context; localhost counts as secure.
    host: 'localhost',
  },
  preview: {
    port: 5000,
    strictPort: true,
    host: 'localhost',
  },
});
