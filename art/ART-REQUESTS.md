# Art requests

Status of everything visual, plus the exact prompts for what is still needed. Nothing here has been generated; no image spend has happened.

## Direction change you should know about

The art book in the brief was written around the cartoon logo and banner from the pack (ink outlines, lime drips). The logo and banner you supplied in chat are **photoreal**: a pufferfish planet with a grazing cow and a ring, and a lineup of photoreal hybrids floating over Earth. I've treated those as canonical:

- **Residents** stay photoreal (unchanged from the brief).
- **The world** is now the mossy crown of the pufferfish planet, painted as a photoreal miniature seen from above. Its spiny orange skin and open space show at the edges, and a strawberry-milk river spills off the rim. That replaces the cartoon environment style in art-book sections A–C.
- **Palette** comes from the new art: deep space `#05070F`, sun flare `#FFA23A` (primary action, ink text), pufferfish orange `#F06A1C`, belly cream `#F7E9D2`, moss `#9CC04A`, strawberry milk `#F3A6C2`, rim blue `#4B8DFF`. The brief's lime-and-plum palette fit the old cartoon art.

The prompts below are rewritten for this direction. **Owner decision:** confirm this direction, or tell me to go back to the cartoon environment.

## What's in the proof today

| Asset | Status | Why it's temporary |
|---|---|---|
| Logo, banner | Your originals, intact | — |
| Slop City ground (3600×2400) | Procedurally painted, proof v1 | Good enough to judge layout and scale. An AI-painted or hand-painted ground would add realism (request A). |
| 8 residents | Cut out of your banner/logo | Small source (≤610 px), some parts hidden behind neighbours in the banner. Replace with proper portrait + cutout pairs (requests D–E). |
| Sugar cube, bridge rail | Procedural | Fine for now. |
| Buildings | **Missing**: three lots are reserved and empty | Request C. |

## A. Slop City ground: `public/art/map/slop-city-ground.webp` (optional upgrade)

Reference: attach the current `slop-city-ground` tiles (stitched) and `src/world/walk.json` rendered with `?debug=1` as a layout guide.

> Photograph a miniature diorama from directly above at a slight 35° tilt, wide landscape, no horizon. It is the grassy crown of a giant orange pufferfish floating in space. Short dense moss-green turf with tiny pink, white and yellow wildflowers. A circular plaza of small lavender-grey cobbles with a cream inner disc in the middle. Four packed-dirt paths, each wide enough for three small animals, leave the plaza west, north, south-west and east. A glossy strawberry-milk river runs in a gentle S through the right third. It rises from an oval spring pond near the top and pours off the bottom-right edge of the crown into space. A short cream-painted timber footbridge carries the east path over the river. Round shrubs, a few trees and pale lichen-spotted boulders crowd the borders. Three open lawns are left empty at top-left, top-right and lower-right. Beyond the turf, the pufferfish's speckled orange skin curves away, studded with pale conical spines, fading to black space with stars and a thin blue rim light at the lower right. Warm sunlight from the upper left. Tilt-shift realism, tactile textures, gentle contrast on the walkways. No animals, people, buildings, text, signage, UI or frames.

Then re-align `walk.json` with the debug overlay. Never assume the model kept the paths where they were asked to be.

## B. Other districts: `public/art/map/[district]-ground.webp`

Same prompt as A, attach the approved Slop City ground, replace the middle with:

| District | Description |
|---|---|
| Factory | Blue rubber conveyor paths, round brass drains, steam vents, a pink coolant channel. Main exit west. |
| Trenches | Sunken bowl of packed earth with terraced moss seating, a crooked striped track and a pristine referee circle. Ramps north and east. |
| Prison | Dark licorice-black rock cliffs around a pink gravel exercise yard, chalk hopscotch, a tiny escape tunnel, a ceremonial gate pad. Exit south. |
| Mansion | Sweeping cream gravel drive around a kidney-shaped strawberry-milk pool, sculpted topiary, one lost slipper. Exit east. |
| Void | Floating purple basalt islands joined by thick cream causeways, stars below, one waterfall flowing upward. Exit west. |
| Graveyard | Midnight-blue orchard with sleeping stone pods, drooping willows, warm firefly glints. Exit north. |

## C. Landmarks: `public/art/landmarks/[name].png` (one per file, transparent)

Lots: top-left (640, 560), top-right (3080, 560), lower-right (3080, 1880), radius ≈ 280 world px each.

> Photograph one isolated miniature building for a tilt-shift diorama, seen from above at 35°, entrance facing lower-left: [OBJECT]. Real materials: worn enamel, brass, painted timber, glass. Make its function readable from its silhouette alone. Warm light from the upper left. Keep the full silhouette inside the frame with generous padding, on a true transparent background. No ground tile, baked shadow, readable letters, animals or backdrop. The base sits flat.

Objects: a coffee-pot town hall with an espresso hatch (top-left lot), a cracked egg in a hydraulic press (Factory), a boxing-glove arena, a giant padlock jail, a mansion inside a champagne cooler, a bent telescope observatory, a sleeping alarm-clock mausoleum. Props: a dripping streetlamp, a sardine-tin bus stop, a crooked bench, a sugar-cube crate, a soda-can ferry.

## D. The brief's three proof residents (portraits): `public/art/residents/[id]/portrait.png`

Prompt = art book E, filled in. Recommended model: test `openai/gpt-image-2.6-sunburst` against one faster OpenRouter image model with these same three briefs. Budget and model choice are your call.

**Shrimplift Romano**: a full-resolution replacement for the banner cutout (keep the banner's look):
> Make a square, photorealistic field photograph of one impossible living creature. A knee-high orange-red shrimp whose body is fused into the seat and mast of a scratched yellow industrial forklift: two black bead eyes, long antennae, six walking legs gripping the cage, steel tines in front. The animal and object are one organism. Show exactly where shell becomes painted steel and how it drives. Believable joints, worn edges, slight asymmetry, subtle dirt. It delicately lifts one sugar cube on its tines outside a closed wholesale warehouse at dawn. Natural perspective, soft directional daylight from the upper left, quiet background, believable contact shadow. Show the full silhouette, including wheels and antennae, within the central 82% of the frame. Keep the face and the tines separate and readable at thumbnail size. No extra subjects, captions, brands, frames, cartoon outlines, glossy toy finish or duplicate limbs.

**Capybarista** (new):
> …one impossible living creature. A solemn chestnut capybara with a brushed-steel espresso boiler growing along its back, one portafilter protruding below its chin, a tiny oval pressure gauge between the ears, all four paws visible, wet whiskers, a half-lidded stare. … It waits at a roadside café with a cup placed below its chin. … Preserve: chestnut coat, oval gauge between ears, single chin portafilter.

**Roombaccoon** (new):
> …one impossible living creature. A cautious raccoon whose ribcage becomes a slightly battered graphite robot vacuum: black mask, amber sensor, striped tail and two dexterous front paws emerging naturally from the housing, one sugar wrapper caught in the roller. … It pauses under fluorescent lights in a nearly empty supermarket. … Preserve: black mask, amber sensor, striped tail.

The banner residents (Toasted Earl, Goose GT, Big Ribbit, Bananaffe, Hippocrates, Discopus, The Cow) need the same treatment. Describe each from its banner look and attach its current cutout as a reference.

## E. World cutouts: `public/art/residents/[id]/world.png`

Use art book F unchanged: the approved portrait as reference, a three-quarter view facing lower-right from 35° above, true alpha, ~10% padding. Then verify the alpha in software, check the edges over dark and cream, and record the foot point in `art/manifest.json`.

## F. Navigation icons

Art book I, restyled: "photographed miniature object on transparency, warm rim light, single readable silhouette at 24 px". Objects: a tiny globe, a cracked egg, binoculars, a folded newspaper, a ticket stub, a paw print. Stroke icons in `src/ui/Icon.tsx` stand in until then.
