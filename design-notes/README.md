# Version three

**The idea.** The vintas of Zamboanga, in real 3D, on water that behaves like water, in front of the island with the pink beach. The sea is the first and the last thing on the page. In between the page is plain paper, and the colour comes from the sails: each project hangs its screenshots on its own piece of sailcloth.

`before/` is version two, `after/` is version three. Same pages, same widths, light and dark.

## What you can do

- **Wait, but not for long.** The home page opens with a sail coming down in front of it. It comes down as the sea behind it loads. A hint at the bottom says what to try. When the water moves, the wind takes the sail away.
- **Look.** Scroll and the camera climbs over the fleet. Take hold of a sail and pull. Click the water.
- **Sail.** Press Sail this boat and a boat is yours, on the same page. The crew sails it to the projects until you take the tiller with the arrow keys, a drag or a tap. Three moored boats are the three case studies, and you can land on the island.
- **Look inside.** Slide a line across the screen to see the same frame without its paint: the mesh, the forces on the sail, the mirror picture, the wake and the cloth. The wave code can be changed on the spot, and the water changes with it.

## What is real

- **The island** is Great Santa Cruz Island at its real size. The coastline, the lagoon, the reef and the colour of the shallows were measured in 24 Sentinel-2 satellite passes from 2022 to 2026. The height of the trees comes from a canopy map, one value for each square of 20 metres.
- **The sun.** Its height is worked out for Zamboanga City, for today's date and the time there. The page is pink at dawn, orange before sunset and dark at night, when it is so where John works.
- **The moon** has tonight's phase.
- **The wind and the amount of cloud** are the current reading from Open-Meteo. More wind means fuller sails, rougher water and faster boats.
- **The sailing.** Lift and drag on the sail, a keel, a rudder. You can't sail straight into the wind, so the crew tacks. The dial at the corner is the boat's speed in every direction, worked out from the same sums.
- **The clouds** have volume. The shader walks through them along each line of sight and asks at every step how much sunlight is left.
- **The numbers.** The camera looks over a fleet of exactly 30 boats, for the 30+ staff, on exactly 20,000 lights, for the students. The strip under How I work has 53 stripes, for the 53 stories.
- **The cloth.** Each big sail is 720 points tied together with threads.

## What is not

- The boats lie closer to the beach than they would, and the island is turned so that its beach faces the camera.
- The satellite sees 10 metres a pixel. The slope of the beach, the kinds of trees, the four cottages at the landing and the houses of the village are drawn by hand from descriptions. The beach is a shade pinker than it looks from space.
- Clouds cross the sky faster than real ones.

## How it is built

- About 40 kB of code after compression for the sea, the boats, the clouds, the island and the cloth, plus 6 kB for the picture of the reef. Another 14 kB comes in when someone starts to sail. No 3D library and no 3D model files.
- The page works without any of it. The first paint is a 28 pixel wide blur of the sea that sits in the HTML (under 450 characters per picture), then comes a still picture for the hour, taken from the same code. The live scene loads after everything else and only starts with a real graphics card. The page's own heading stays until the scene has faded in, so the name never dips.
- The sail of the splash is drawn in a worker, so it keeps moving while the page is busy. It isn't simulated: each point is found by walking down the cloth from the top and bending a little at every step, so it swings and folds over without stretching. About 4 kB after compression.
- Behind the splash the scene draws no pictures at all, only what has to be ready. That makes the wait shorter than it was without a splash.
- The splash is shown on the first look at the home page and when it is loaded again from the top. Skip, any key or a scroll opens the page at once, and after 9 seconds it opens by itself. It is left out with reduced motion, for links to a part of the page, and where WebGL is missing. If the script never arrives, the stylesheet opens the page.
- Shader programs are made side by side, and long sums stop every few milliseconds, so the page can be scrolled while the scene gets ready.
- Clouds are far too slow to work out for each pixel of each frame. A strip of the sky is done in each frame, and the last two finished skies are shown, moved along by the wind.
- It watches its own frame rate (`src/lib/sea/pace.ts`). If it is slow it draws fewer pixels, then every other frame so the motion stays even, and only then goes back to the still picture. If it has time to spare it draws more. While the splash covers the sea it times a few frames, so a slow phone starts at the right setting.
- A phone that saves power only gets 30 frames a second. An iPhone was taken for a slow phone that way and drew the sea 328 pixels wide on a screen of 1320. So before giving up any sharpness it now stops drawing for a moment and listens to the beat of the screen itself. `test/pace.test.ts` plays this through for made-up phones. It is no replacement for a real cheap phone, and I haven't had one to test on.
- The grain in the water, the clouds, the sand and the threads is read from a small table of random numbers instead of being worked out for every pixel (`src/lib/sea/grain.ts`). On a GTX 1650 SUPER, with nothing stored from an earlier visit, that took the opening of the splash from 7.3 to 3.3 seconds, because Windows needs far less time to translate the programs. One picture at phone size went from 3.1 to 1.3 milliseconds with this and the point below.
- Only what is in the picture gets drawn. On a phone that is about 170,000 triangles for each frame instead of 314,000, and 160 calls instead of 255.
- With reduced motion on, nothing moves by itself. The scene is a still, it changes only when you scroll or use the slider, and the button to sail is left out.

| What | File |
| --- | --- |
| The scene and its frame loop | `src/lib/sea/scene.ts` |
| Camera positions, boats on each page | `src/lib/sea/shots.ts` |
| Water, sky, sail and island shaders | `src/lib/sea/shaders.ts` |
| Clouds | `src/lib/sea/clouds.ts` |
| The island and its trees | `src/lib/sea/island.ts`, measured data in `coast.ts` and `reef.webp`, made by `scripts/island.py` |
| Waves, the same sum for boats and shader | `src/lib/sea/waves.ts` |
| Sail, keel and rudder, and the crew | `src/lib/sea/sailing.ts` |
| The trip around the bay | `src/lib/sea/voyage.ts` |
| Wake and spray | `src/lib/sea/ripples.ts`, `src/lib/sea/spray.ts` |
| Sun height, moon phase, sky colours | `src/lib/sea/sky.ts` |
| Cloth | `src/lib/sea/cloth.ts`, `src/lib/sea/sheet.ts` |
| Boats and sail patterns | `src/lib/sea/boats.ts` |
| Long sums in small parts | `src/lib/sea/parts.ts` |
| Still pictures | `npm run stills` writes them to `public/sea/` |
| Caption phrases tied to a spot in a picture | `src/lib/figures.ts` |

## Checks

Measured on a desktop with a GeForce GTX 1650 SUPER, Chrome, 1920 by 1080, on a 144 Hz screen:

| | Frames a second |
| --- | --- |
| Top of the page, clouds being worked out | 143, and 101 with about 60% of the card taken by other programs |
| Dragging the time slider from night to night | 143 |
| Foot of the page | 104, busy card |
| Sailing with the island ahead | 104, busy card |
| Turning all the way around | 112 to 144, busy card |
| From above | 144, busy card |

- The page opens 4.2 seconds after a first visit begins and 1.4 seconds after the next one, and the last of the sail is gone 1.4 seconds later. The longest pause while everything gets ready is 0.13 seconds.
- No errors in the console, on the page or under sail.

And on the local build:

- `npm test`: 14 checks on the sailing. The crew reaches every project and the island from every other, in light and strong wind, no boat runs aground, and the boats read the same waves as the shader.
- Lighthouse mobile, one run each: home scores 100 and the DRRMO EAMS case study 99 for performance, and both score 100 for accessibility and SEO. Layout shift is 0. **This measures the still picture**, because Lighthouse runs without a graphics card.
- Text over the sea was measured against the pixels behind it, clouds included, at 13 times of the day at 1440 and 9 at 390, with a half clouded and a fully clouded sky. All of it passes WCAG AA. For about four minutes a day, while the sky turns from light to dark and back, the name can dip to about 2.7 to 1 against the needed 3.
- axe on every page, both themes, and on the sailing and engine views. One finding, the empty corner cell of the before and after table, which comes from the content.
- No sideways scroll at 320, 360, 390, 768, 1024, 1280 and 1920.
- Keyboard: everything on the page and under sail works without a mouse. When the focus lands on words that the page has slid over, the page moves out of the way.

## Weak spots

- No real phone has been tested yet. Phones get fewer trees, shorter steps through the clouds and a lower resolution, and a slow one falls back to the still picture.
- In light wind the trip to the island can take over two minutes. That is what the sail and the wind make of it.
- The drone photos of the island could not be opened while building this, so everything the satellite is too coarse for is an interpretation.
- The boats are stylised. They follow the shape and the colours of a vinta, but nobody who builds them has checked them.
- Fig. 5 of the DRRMO EAMS case study is an old picture with test events in it, because the Site reports tab does not load in the demo.
