// @ts-check
import { defineConfig } from "astro/config";

// Runs at the site root locally. The GitHub Pages workflow sets
// SITE_BASE=/stapled-roofing-demo at build time; every public file goes
// through asset() in src/data/site.ts or import.meta.env.BASE_URL.
// The roof poster frames in public/img/roof-*.jpg were captured from the live
// Three.js scene; see README.md to regenerate them.
export default defineConfig({
  site: "https://matthewstapley.github.io",
  base: process.env.SITE_BASE || "/",
  trailingSlash: "always",
  server: { host: "127.0.0.1", port: 4327 },
  devToolbar: { enabled: false },
});
