# John Fredrick Lim, portfolio

Vite, React and TypeScript. The earlier Astro version is set aside in `_astro-old/` and is not used.

```bash
npm install
npm run dev      # http://localhost:5180
npm run build    # type check, then prerendered static site in dist/
npm run preview  # http://localhost:5181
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

`[TODO: ...]` text shows highlighted on the page. See `TODO.md`.

Screenshots: put the image in `public/images/<case-study>/` and set `screenshot.src` and `screenshot.caption` in the MDX file. Every build makes small WebP copies in `public/_img/` (not committed). To number words in a caption, add boxes for that image in `src/lib/figures.ts`. If you retake a screenshot, check its boxes there.

The design: see `design-notes/README.md`.

Netlify: `netlify.toml` is set up. Set `SITE_URL` to the real address so canonical links, sitemap and the share image resolve.
