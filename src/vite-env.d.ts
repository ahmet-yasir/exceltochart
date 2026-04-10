/// <reference types="vite/client" />

/**
 * Ambient module declarations for bundled binary assets imported via
 * Vite's `?url` suffix (DuckDB WASM + its worker).
 */
declare module '*?url' {
  const url: string;
  export default url;
}
