# John Fredrick Lim, portfolio

Vite, React and TypeScript, prerendered to plain HTML. The sea is WebGL 2 written by hand, with no 3D library.

```bash
npm install
npm run dev      # http://localhost:5180
npm run build    # type check, then prerendered static site in dist/
npm run preview  # http://localhost:5181
npm run stills   # take the still pictures of the sea again (needs Chrome)
npm test         # the sailing, the trips around the bay and the waves
```

| What | File |
| --- | --- |
| Email, LinkedIn, CV link, hours | `src/lib/site.ts` |
| Home page copy | `src/lib/content.ts` (hero line: `description` in `src/lib/site.ts`) |
| Case studies | `src/content/work/*.mdx` |
| /now list | `src/pages/Now.tsx` |
| Project diagrams | `src/components/Art.tsx` |
| Which caption words point at which part of a screenshot | `src/lib/figures.ts` |
| Tech stack | `src/lib/stack.ts` |
| Colours, type, motion | `src/styles.css` |
| The sea, the boats, the sky, the clouds, the island | `src/lib/sea/` |
| Sailing and the view inside the engine | `src/components/Stage.tsx`, `src/components/Engine.tsx` |

`[TODO: ...]` text shows highlighted on the page.

Screenshots: put the image in `public/images/<case-study>/` and set `screenshot.src` and `screenshot.caption` in the MDX file. Every build makes small WebP copies in `public/_img/` (not committed). To number words in a caption, add boxes for that image in `src/lib/figures.ts`. If you retake a screenshot, check its boxes there.

The sea: the page opens on a small blur that `scripts/prerender.mjs` makes from the still picture in `public/sea/`, then shows that picture, and the live scene fades in over it. If you change anything in `src/lib/sea/`, run `npm run stills` and commit the new pictures, or the page will jump when the live scene takes over. To see the live scene on a computer without a graphics card, add `?sea=force` to the address.

The splash: `src/components/Splash.tsx` has the hints and the longest wait, `src/lib/splash/print.ts` has the stripes and what is printed on them. The words come from the case studies and `src/lib/content.ts`. To see it again in the same tab, reload the home page from the top.

Great Santa Cruz Island comes from satellite data. `scripts/island.py` turned it into `src/lib/sea/coast.ts` and `reef.webp`, which are in the repository, so the build doesn't need Python. Keep these credits if you reuse them: contains modified Copernicus Sentinel data 2022-2026; tree heights by Meta and the World Resources Institute, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The wind and the clouds come from [Open-Meteo](https://open-meteo.com/), called from the visitor's browser. No key. It is free for non-commercial use and asks for the credit link that is on the clock card.

The design: see `design-notes/README.md`.

Netlify: `netlify.toml` is set up. Set `SITE_URL` to the real address so canonical links, sitemap and the share image resolve.
