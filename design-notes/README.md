# Version three

**The idea.** The vintas of Zamboanga, in real 3D, on water that behaves like water, in front of the island with the pink beach. The sea is the first and the last thing on the page. In between the page is plain paper, and the colour comes from the sails: each project hangs its screenshots on its own piece of sailcloth.

`before/` is version two, `after/` is version three. Same pages, same widths, light and dark.

## What you can do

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
- The page works without any of it. First a still picture for the hour, taken from the same code. The live scene loads after everything else and only starts with a real graphics card.
- Shader programs are made side by side, and long sums stop every few milliseconds, so the page can be scrolled while the scene gets ready.
- Clouds are far too slow to work out for each pixel of each frame. A strip of the sky is done in each frame, and the last two finished skies are shown, moved along by the wind.
- It watches its own frame rate. If it is slow it draws fewer pixels, then only draws on scroll, then goes back to the still picture.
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
| Still pictures | `npm run stills` writes them to `public/sea/` |
| Caption phrases tied to a spot in a picture | `src/lib/figures.ts` |

@@CHECKS@@
