# Redesign v5

**The idea.** The portfolio is a field manual for the work: every screenshot is a numbered plate, and the words in its caption are wired to the exact spot in the picture they describe. The cover is rescue orange by day and goes red-lit like an operations room at night in dark mode, with the name in a textbook Clarendon and the rest in Public Sans, which looks like the typeface EAMS uses.

## Where it shows up

- **Keyed captions.** Point at a numbered phrase to outline that part of the screenshot, press it to zoom in, press again or hit Escape to go back. Boxes live in `src/lib/figures.ts`.
- **The campus border** from the EAMS live map is traced over the first screenshot, and is the drawing on the 404 page, where the pin sits outside it.
- **Thumb tabs** on the right edge of the home page (windows at least 1200 by 704px).
- **Tech stack** as a matrix, after the EAMS permission matrix.
- **Before and after table**: chat bubbles on the left, ticked records on the right.
- **Lot Selector**: drag from golden hour to night. Both shots were taken from the same camera.

## Removed

| Removed | Why |
| --- | --- |
| tsparticles background | Decoration, and it cost load time |
| Glass pill nav, film grain, glows, giant footer name | Template ingredients that said nothing about the work |
| Letter by letter name, italic title swaps, screenshot that follows the cursor | Hover tricks on words instead of on the work |
| Fraunces and periwinkle on black | Not tied to anything John does |
| Section numbers, "01 / 03" counters | The order carries no meaning |
| Pause motion button | Nothing loops any more. What moves is a one-time line and things you press |
| Collapse button on the tech stack | The new layout is short enough |

## Checks

- Lighthouse mobile, local build, slow container. Home: performance 89 to 95 across three runs. DRRMO case study: 97 and 99. Accessibility, best practices and SEO: 100 on both. The old home page scored 56 for performance and 96 for accessibility on the same machine.
- axe, all pages, both themes: one finding, the empty corner cell of the before and after table. It was already in the content.
- No sideways scroll from 320 to 1920px.
