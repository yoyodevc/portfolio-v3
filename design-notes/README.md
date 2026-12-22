# Version three

**The idea.** The vintas of Zamboanga, in real 3D, on water that behaves like water. The sea is the first and the last thing on the page. In between the page is plain paper, and the colour comes from the sails: each project hangs its screenshots on its own piece of sailcloth.

`before/` is version two, `after/` is version three. Same pages, same widths, light and dark.

## What is real

- **The sun.** Its height is worked out for Zamboanga City, for today's date and the time there. The page is pink at dawn, orange before sunset and dark at night, when it is so where John works.
- **The moon** has tonight's phase.
- **The wind and the clouds** are the current reading from Open-Meteo. More wind means fuller sails and rougher water.
- **The numbers.** Scroll and the camera climbs over a fleet of exactly 30 boats, for the 30+ staff, on exactly 20,000 lights, for the students. The strip under How I work has 53 stripes, for the 53 stories.
- **The cloth.** Each big sail is 720 points tied together with threads. Take hold of one and pull. Click the water and it ripples.
- **The slider** on the clock card moves the sun yourself.

## How it is built

- About 18 kB of code after compression for the sea, the boats, the sky and the cloth. No 3D library and no 3D model files: the hull, the outriggers and the sails are made in code.
- The page works without any of it. First a still picture for the hour, taken from the same code. The live scene loads after everything else and only starts with a real graphics card.
- It watches its own frame rate. If it is slow it draws fewer pixels, then only draws on scroll, then goes back to the still picture.
- With reduced motion on, nothing moves by itself. The scene is a still, and it changes only when you scroll or use the slider.

| What | File |
| --- | --- |
| The scene and its frame loop | `src/lib/sea/scene.ts` |
| Camera positions, boats on each page | `src/lib/sea/shots.ts` |
| Water, sky and sail shaders | `src/lib/sea/shaders.ts` |
| Sun height, moon phase, sky colours | `src/lib/sea/sky.ts` |
| Cloth | `src/lib/sea/cloth.ts`, `src/lib/sea/sheet.ts` |
| Boats and sail patterns | `src/lib/sea/boats.ts` |
| Still pictures | `npm run stills` writes them to `public/sea/` |
| Caption phrases tied to a spot in a picture | `src/lib/figures.ts` |

## Checks

- Lighthouse mobile on the local build, one run each: home and the DRRMO EAMS case study score 100 for performance, accessibility, best practices and SEO. Layout shift is 0. **This measures the still picture**, because Lighthouse runs without a graphics card.
- Script time per frame, with the drawing itself left out: about 2.4 ms on a desktop and 8 ms on a phone four times slower. Starting the scene takes one pause of about half a second on that slow phone, after the page is ready.
- Text over the sea was measured against the pixels behind it, at 13 times of the day at 1440 and 11 at 390. All of it passes WCAG AA. For about four minutes a day, while the sky turns from light to dark and back, the name can dip to about 2.7 to 1 against the needed 3.
- axe on all six pages, both themes, at 1440 and 390. One finding, the empty corner cell of the before and after table, which comes from the content.
- No sideways scroll at 320, 390, 768, 844 (a phone on its side), 1280, 1440 and 1920.
- Keyboard: when the focus lands on words that the page has slid over, the page moves out of the way. Also skip link, theme switch, time slider, caption zoom, tech stack filter.

## Weak spots

- The live scene has only been tested with software rendering. It has not run on a real graphics card or a real phone yet, so its smoothness there is an estimate.
- The Open-Meteo call was tested with a made-up answer in the documented format, not against the real service.
- The boats are stylised. They follow the shape and the colours of a vinta, but nobody who builds them has checked them.
- Fig. 5 of the DRRMO EAMS case study is an old picture with test events in it, because the Site reports tab does not load in the demo.
