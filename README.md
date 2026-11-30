# Ridge & Row Roofing — Stapled. concept demo

A website concept for a fictional slate re-roofing business in Leeds.
Astro 7.3 (static) + Three.js. The quote form sends nothing: entries stay in the browser tab.

Public preview: https://matthewstapley.github.io/stapled-roofing-demo/
Pushing to `main` deploys it (`.github/workflows/deploy.yml`, built with
`SITE_BASE=/stapled-roofing-demo`).

```bash
npm install
npm run dev       # http://127.0.0.1:4327
npm run build && npm run preview -- --port 4328 --host 127.0.0.1
SITE_BASE=/stapled-roofing-demo npm run build   # as GitHub Pages builds it
```

## What's where

| Part | File |
| --- | --- |
| Business details, featured project, services, area | `src/data/site.ts` |
| 3D roof (procedural, every slate an instance) | `src/scripts/roof-scene.ts` |
| Scroll timeline for the roof | `src/scripts/roof-phases.ts` |
| Scroll controller, hero hand-off, slate counter | `src/scripts/assembly.ts`, `src/components/Assembly.astro` |
| Before/after comparison | `src/components/Featured.astro` |
| Demo quote flow (in-memory only) | `src/components/Quote.astro`, `src/scripts/quote.ts` |

## Adapting it for a real roofer

1. Edit `src/data/site.ts`: name, phone, email, area postcodes and towns, project copy and spec.
2. Replace `public/img/project-before-*.jpg` and `project-after-*.jpg` with the roofer's own
   drone shots, taken from the same spot so the comparison lines up (2000 px and 1100 px wide).
   Update `featured.width/height` if the ratio changes.
3. Replace `public/img/service-*.jpg` with real tiled, flat and repair photos.
4. Wire `src/scripts/quote.ts` to a real endpoint only once the client has a privacy notice.
   Remove the demo bar in `src/components/Header.astro` and the "About this demo" footer.

## Honesty notes

- All project and service photos are AI-generated illustrations (labelled on the page).
- Phone number 0113 496 0418 is in Ofcom's drama range; the email uses a reserved `.example` domain.
- No reviews, accreditations, guarantees, prices or years-in-business claims.

## Poster frames

`public/img/roof-start-*.jpg` and `roof-end-*.jpg` are frames rendered from the live scene,
shown before Three.js loads and as the reduced-motion / no-WebGL still. If you change the
camera or materials, re-render them: render the scene full-viewport at 1440×900 (landscape)
and 430×900 (portrait), at progress 0 and 0.93, and save the canvas with `toDataURL`.
