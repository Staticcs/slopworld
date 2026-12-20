# 03 / Art book and image prompts

These prompts work as production instructions for Claude or as individual briefs for an image generator. Replace each bracketed field before rendering. For the first proof, make the plaza and three residents. Use approved art as references thereafter. Do not batch the rest until the first scene looks right.

## A. Opening plaza • map/slop-city-ground.webp

Attach the Slopworld banner as a color and linework reference. Use this prompt.

> Paint a polished playable 2D game environment in a wide landscape composition. A three-quarter overhead orthographic view, camera looking down about 35 degrees, no horizon. Slop City is a strange little island town made of ink-outlined candy-colored geology. Cobalt rocks sag under acid-lime turf. A strawberry-pink canal makes a broad S through the right third. A short cream bridge crosses toward a lime waterfall. A circular warm lavender plaza anchors the middle, with three generous paths and a crooked curb. Reserve the middle half for walking and the top-left, top-right and lower-right edges for separate buildings. Make paths at least three small creatures wide. Add a few hairline cracks, a dropped sugar cube and tufts of grass for scale. Keep contrast gentle under characters. Push rich detail to the borders. Bold hand-inked outer contours, restrained inner lines, two-tone cel shading, occasional cream glints. Light from upper left. Clean, continuous, edge-to-edge terrain. Exclude residents, buildings, faces on the ground, characters from the banner, typography, signage, UI, map pins, logos, grid lines and frames.

Review the image with a path overlay. If the artist has blocked a walking lane, edit that region or move the lane to match. Never assume an image model followed coordinates perfectly.

## B. Districts • map/[district]-ground.webp

Attach the approved plaza. Use the next prompt with one row per image.

> Paint another connected district of the same game world. Match the reference camera, line thickness, shadow direction, lightness of walkable surfaces and relative size of paving stones. Preserve generous crossing paths and entrances at the indicated edges. Keep the middle open for residents. Show [DISTRICT DESCRIPTION]. Leave an empty pad for the landmark. No text, residents, interface, logos or frame. Deliver one continuous landscape.

| District | District description |
|---|---|
| Factory | Blue rubber conveyor paths, round brass drains, lime steam vents, pink coolant channel. Main exit west. |
| Trenches | Sunken cobalt bowl with lime terraced seating, crooked striped track and a surprisingly pristine referee circle. Ramps north and east. |
| Prison | Licorice cliffs surround a pink exercise yard. Chalk hopscotch squares, tiny escape tunnel and a ceremonial gate pad. Exit south. |
| Mansion | Sweeping cream driveway around a kidney-shaped pink pool. Sculpted lime topiary and a single lost slipper. Exit east. |
| Void | Floating purple basalt islands tied together by thick cream causeways, stars below, one waterfall flowing upward. Exit west. |
| Graveyard | Midnight-blue orchard with sleeping stone pods, drooping lime willows and warm firefly glints. Exit north. |

Use a world overview with explicit portals between districts if their edges do not match. Do not stretch unrelated paintings until their seams meet.

## C. Buildings and props • landmarks/[name].png

Attach the plaza and generate one object per file.

> Draw one isolated [OBJECT] for the attached game world, seen from the identical three-quarter overhead angle with the entrance facing lower left. Make its function readable by silhouette alone. Chunky dark ink outline, cream specular marks, blue and lime forms with one pink accent, upper-left light. Keep the complete silhouette inside the canvas with generous transparent padding. True transparent background. No floor tile, baked ground shadow, readable letters, characters or backdrop. The base must sit flat on a path.

Generate each landmark separately when needed. Use a coffee-pot town hall with an espresso hatch, a factory shaped like a cracked egg in a hydraulic press, a boxing-glove arena, a giant padlock jail, a mansion inside a champagne cooler, a bent telescope observatory and a sleeping alarm-clock mausoleum. Props use the same prompt with a dripping streetlamp, a gummy willow, a bus stop shaped like a sardine tin, a crooked bench, a sugar-cube crate or a soda-can ferry.

## D. Three residents for the visual proof

Use each description with the portrait prompt below. Keep the logo and cartoon banner out of these image requests.

1. **Shrimplift Romano** — A knee-high scarlet mantis shrimp whose two forelimbs taper into scratched yellow steel forklift tines. Hydraulic pistons flex under translucent joint membranes. Two black bead eyes, one bent antenna, six little walking legs and a white collar. It delicately lifts one sugar cube outside a closed wholesale warehouse at dawn.
2. **Capybarista** — A solemn chestnut capybara with a brushed-steel espresso boiler growing along its back. One portafilter protrudes below its chin. A tiny oval pressure gauge sits between the ears. All four paws visible, wet whiskers, a half-lidded stare. It waits at a roadside café with a cup placed below its chin.
3. **Roombaccoon** — A cautious raccoon whose ribcage becomes a slightly battered graphite robot vacuum. A black mask, amber sensor, striped tail and two dexterous front paws emerge naturally from the housing. A single sugar wrapper is caught in the roller. It pauses under fluorescent lights in a nearly empty supermarket.

## E. Character portrait • residents/[id]/portrait.png

> Make a square, photorealistic field photograph of one impossible living creature. [VISUAL DESCRIPTION]. The animal and object are one organism. Show exactly where tissue becomes material and how the hybrid moves, bears weight or operates. Use believable joints, worn edges, slight asymmetry, real fur or shell and subtle dirt where surfaces meet. Let one ordinary physical detail sell the absurdity. The creature takes its situation completely seriously. Photograph it in [LOCATION] doing [ACTION]. Natural perspective, soft directional daylight from upper left, quiet background, believable contact shadow. Show the full silhouette including feet, antennae and tail within the central 82% of a square frame. Keep the face and defining object separated and readable at thumbnail size. Preserve [LOCKED FEATURES]. No extra subjects, captions, brands, frames, cartoon outlines, glossy collectible-toy finish or duplicate limbs. The only unusual anatomy is the anatomy specified.

For machines and inanimate concepts, use the same rule of physical function and avoid adding arbitrary fur, eyes or limbs. Derive a tighter token thumbnail from the approved portrait with a crop that preserves both halves of the joke.

## F. World cutout • residents/[id]/world.png

If the original pose already fits, isolate the approved subject with a reliable background-removal tool and retain its actual pixels. If the pose needs to change, pass the approved portrait as an image reference with this edit prompt.

> Use the attached photograph as the identity reference. Preserve this exact subject's face, proportions, count of visible limbs, distinctive marks, materials, colors and [LOCKED FEATURES]. Repose only as needed to show a relaxed three-quarter view facing lower right from the same elevated camera as the plaza, roughly 35 degrees above the ground. Show the entire body. Keep the defining object clear of the face. Soft upper-left light. Fully isolate the subject on true transparent pixels with clean fine edges. Keep about 10% transparent space around it. Omit floor, scenery, cast shadow, reflection, outline, border and checkerboard pattern. Maintain the original photorealism.

Request a transparent PNG when supported. Verify actual alpha, inspect over both plum and cream, remove edge halos, record the foot anchor and add a small independent contact shadow in the renderer.

## G. Motion frames • residents/[id]/poses/

> Edit the approved cutout. Keep camera, framing, ground plane, subject identity, markings, proportions and light fixed. Change only [POSE]. Preserve true transparency. Output one full-body frame at the original scale.

For legs, try left contact, passing, right contact and passing. For machines, rotate wheel details and animate a scanner. For hovering creatures, change appendage positions. Align the contact points, check for flicker and reject shifting identity. Start with a static cutout and believable movement if extra renders are outside budget.

## H. Wide profile scene and news photography

> Photograph the exact creature in the supplied reference during [CONFIRMED EVENT OR CHARACTER ROUTINE] in [PLACE]. Preserve all distinctive features, materials and scale. Show one decisive, funny action in a mundane documentary style. Compose a wide landscape with the subject near the middle-right and quiet negative space on the left for later interface text. Maintain readable faces in a mobile crop. Natural environmental light, tactile surfaces, convincing contact with nearby objects. No embedded type, watermark or graphic overlays.

For a news story attach references for the actual participants only. State which participant performs which action. Caption the result as an illustration. Keep invented incidents out of the news record.

## I. Loading screen and icons

**Loading screen** — “Using the supplied banner as the style reference, paint a wide view looking down an empty pink river into a distant glowing city. A lime drip hangs in the foreground like a stage curtain. Keep the center quiet for an interface message. Flat expressive ink work, three layers of depth, no words, logo or residents.” Place real loading status in HTML.

**Navigation icons** — “Create one isolated [SYMBOL] on transparency with the same rounded ink contour as the logo, cream fill, one lime accent and no fine interior detail. Use generous padding, a single readable silhouette and no letters.” Use a tiny globe, cracked egg, binoculars, folded newspaper, ticket stub and paw print. Check legibility at 24 pixels. Keep accessible text labels.

## Approval checklist

- Can someone identify the animal and the object at 64 pixels without reading the name?
- Does the same individual appear in portrait, map and profile? Compare eye count, colors, silhouette and defining marks.
- Is the joke obvious from a physical detail rather than a paragraph of lore?
- Is it clear where the feet touch the ground, even behind a building?
- Can the user read the interface over bright artwork and find Create on a phone?
- When a check fails, change one thing at a time. Keep the last approved version and document the rejected issue.
