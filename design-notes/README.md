# Version three

**The idea.** The surname is set in glass and a beam of white light goes through it. The light is traced for real in the browser, and each project takes one colour from the spectrum: red for DRRMO EAMS, green for Personal Password, blue for Lot Selector. Everything else stays quiet so the light and the screenshots do the talking.

`before/` is version two, `after/` is version three. Same pages, same widths, dark and light.

## What changed from version two

- **Lighter headings.** One thin, wide weight of Archivo for every heading. The heavy ones shouted over the screenshots.
- **The strongest facts come first.** Who DRRMO EAMS is for sits right under the first screen, on a field of exactly 20,000 dots for the students and 30 lights for the staff. The capstone award is next to it.
- **Less repetition.** The Past teaching section is gone, because Experience already says it. So are the big "1", "CI", "1" numbers, which repeated the paragraph above them. The 53 stories are drawn as 53 bars instead.
- **A shorter phone page.** 8,144px at 390 wide, down from 11,243px. Smaller things and the Personal Password screens swipe sideways, and project details run on instead of stacking.
- **A phone version of the glass name.** Taller, narrower letters, so the name fills the screen instead of shrinking to a strip.
- **No gap in the project cards.** Details and buttons sit together, centred on the picture.
- **New DRRMO EAMS pictures** from the read-only demo, including the live map with people on duty.
- **Readable phone screens in the Personal Password case study.** On a phone the row swipes, and pressing a phrase in the caption slides to the screen it talks about.

## Where things are

| What | File |
| --- | --- |
| Live light | `src/lib/light.ts`, scenes in `src/lib/scenes.json`, glass shapes in `src/lib/shapes.json` |
| Still pictures of the light (first paint, reduced motion, no WebGL) | `node scripts/light.mjs <scene>` writes them to `public/light/` |
| Dots and lights | `src/components/Crowd.tsx` |
| Caption phrases tied to a spot in a picture | `src/lib/figures.ts` |

Change a scene or a shape and its still picture has to be rendered again, or the page will jump when the live light takes over.

## Checks

- Lighthouse mobile on the local build, one run each. Home and the DRRMO EAMS case study both score 100 for performance, accessibility, best practices and SEO. Layout shift is 0.
- axe on all six pages, both themes, at 1440 and 390. One finding, the empty corner cell of the before and after table, which comes from the content.
- No sideways scroll from 320 to 1920px.
- Keyboard: skip link, theme switch, caption zoom and Escape, tech stack filter, vault demo.

## Weak spots

- The live light has only been tested with software rendering. It still needs a look on a real phone and a real graphics card. It turns itself off if it runs too slowly.
- Fig. 5 of the DRRMO EAMS case study is an old picture with test events in it, because the Site reports tab does not load in the demo.
- Without JavaScript the dots do not show. The sentence does.
