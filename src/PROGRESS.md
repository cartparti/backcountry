# Backcountry: progress log and how to resume

## Layout
- `index.html`, `game.js`, `human.js`: the game (three.js 0.170 via importmap).
- `assets.json`: world, vehicle and animal models. Made by `src/blender/build_voxels.py` (Blender 5.x bpy) as glTF with an embedded base64 buffer.
- `human.json`: MakeHuman CC0 base body. Made by `src/blender/build_human.py`. Needs the MakeHuman 1.x `data/` folder (base.obj, targets, default.mhskel, default_weights.mhw, eyes).
- `src/test/*.js`: Playwright checks.
  - Serve `game/` on :8123 and run `node <name>.js` from a folder with `three@0.170` in `node_modules`.
  - Each check routes the jsdelivr CDN to the local copy.
  - Main checks: func, ui, wm, phys, mobile, hunt, motion, views, human2.

## Roadmap (user approved "start all", 2026-12-21)
1. Game feel: sound, camera, water, fog, night sky.
2. Hunting and fishing depth.
3. Progression: missions, seasons, tags, skills, survival.
4. Overlanding: damage and repair, flats, hi-lift jack, named trails, photo mode.
5. Bigger real-scale regions.
6. Platform: save slots, touch layout and graphics settings, Steam Deck layout.

## Done
- Mobile loading: base64 glTF is decoded to GLB in the browser.
- Mobile hotbar is tappable.
- **Increment 1, procedural sound:**
  - Compressor bus and convolution reverb.
  - Spatial `atPos()` calls.
  - Gusting wind by altitude and storm.
  - Water ambience.
  - Footsteps by surface (snow, mud, water, rock, dirt).
  - Rifle report with canyon echo: `echoK()` measures the terrain relief around the player.
  - Bird song variety, plus owls and coyotes at night.
  - Bull elk bugles from real elk positions.
  - Richer engine.
- **Increment 1, hunting:**
  - Shot placement via `classifyHit()`: heart, lungs, neck and head kill on the spot.
  - Liver, gut and leg hits wound the animal. It runs, leaves blood drops and hoof prints (`addSign` instanced decals), beds down, then expires.
  - The player gets blood-sign reading hints.
  - A follow-up shot finishes it.
  - Journal tracks clean kills, wounded, tracked and recovered, and lost.

- **Increment 2, wind and ballistics:**
  - `S.wind` veers and gusts with the weather.
  - The HUD pill shows wind direction and speed, and warns when game can smell you.
  - Animals straight downwind within 35 m + 10×speed catch your scent after about 1 s, then snort and run.
  - Approaching from upwind shrinks how far they hear you.
  - Scoped shots drop (zeroed at 150 m, 820 m/s) and drift with the crosswind via `ballistic()`.
  - Scope rangefinder shows the hold-over.
  - Tests: `src/test/wind.js`, `src/test/hunt.js`.
- **Increment 3, flat tyres:**
  - `puncture()` can trigger on underbody scrapes, hard crunches and fast driving over rock.
  - A flat wheel loses grip, sits low, caps speed at 60% and pulls the rig to one side.
  - Near the rig, "Change the flat tyre" uses a spare: 1 by default, +1 with the tyre carrier.
  - Garage repair fixes the tyre and restocks spares.
  - Test: `src/test/flat.js`.
- **Increment 4, separate regions and big terrain** (user request):
  - Each region is its own map, about 2 km across. Region centres are in `REGION_AT`, thousands of metres apart.
  - Landmarks are spread out ×2.7 (`SPREAD`). Travel is only through the world map, and `edgeClamp()` stops you at the rim.
  - Each region has its own terrain generator in `GEN`:
    - **basin:** rolling sagebrush plain with ranges around the rim.
    - **wasatch:** ridged granite peaks over 500 m.
    - **salt:** flat pan with desert ranges around it.
    - **redcanyon:** terraced mesas with canyons cut through them.
    - **silver:** tilted sandstone reefs.
  - `openK()` keeps roads and landmarks in valleys, using a 16 m distance field per region.
  - Each region has its own road grid and road network (`R.roadG`).
  - Far terrain: a coarse whole-region mesh plus instanced crown trees. It sinks under the square of detailed chunks (`FAR_U.uBox`).
  - Fog reaches 2.6 km, and clouds sit at about 600 m.
  - Snowline (`R.snow`), treeline and rock thresholds are scaled up to match.
  - World map paints each region inside its own circle (`R.mx/mz/dr`, `toMap()`).
  - Saves are now v4: older saves restart at the trailhead.
  - The overhead camera tilts with a vertical drag (`S.isoPitch`).
  - Footsteps are much quieter and softer.
  - Test: `src/test/regions.js`.

- **Increment 5, real rigs, the 3D workshop and the home property** (user requests):
  - `blender/build_cars.py` builds `cars.json`. It has 9 rigs at real size, made of bevelled profile prisms rather than voxels. Each rig is split into `_paint`, `_trim` and a hinged `_hood`, and has a real engine bay.
  - The rigs are fictional names on real shapes:
    - **Ridgeback:** early-90s full-size pickup.
    - **Trailrunner:** 2000 4Runner.
    - **Juniper:** early Bronco.
    - **Ur-Rallye:** Ur-quattro.
    - **Kanto Cruiser 80:** LC80.
    - **Highland 110:** Defender.
    - **Kanto 70:** LC70 tray-back.
    - **Geländer:** W460.
    - **Basin:** expedition truck.
  - Factory parts come from `CHASSIS[id].stock`.
  - Modelled wheels: `wheel_std`/`wheel_bead`, with `_a` the tinted rim and `_t` the rubber.
  - Normals are rebuilt at load with `toCreasedNormals`, which keeps the files small.
  - Workshop (`openShop`, from any garage door):
    - A separate lit scene with a two-post lift and props.
    - Each category frames the camera on its part of the rig (`shopFrame`). The lift raises for suspension and armour; the bonnet opens for the engine.
    - Tapping a part previews it on the rig and shows stat deltas; buy to fit it.
    - Installs animate with an impact gun, ratchet and sparks. Paint fades on.
    - Drag or pinch to orbit; LB/RB switch bays.
  - Home region **Cedar Hollow** (`home`), the new-game start:
    - Log cabin, built from Blender logs. Inside, the roof lifts and the walls drop.
    - Bed, wardrobe (opens the creator), fireplace (`relax`), gun rack and map table (world map).
    - Trophy wall: your best six heads, carved from the animal models. `scoreTrophy` runs at field dressing, and there is a new Trophies tab.
    - Workshop building that opens the shop, and your other rigs parked in a row.
    - Gate to the world map, plus a fire pit, woodpile, fence and flag.
  - Tests: `src/test/shop.js`, `home.js`, `cars.js`. The old tests travel with `__bc.travel('basin')`.

- **Increment 6, View button and optics** (user request):
  - The `fpView` toggle: V, R3, or the View touch button.
    - On foot it gives a first-person eye camera with head bob (`eyeCamera`).
    - In a rig it gives the driver's seat (`cabCamera`). The solid body shell is hidden there, and a built cockpit takes its place: dash, A/B-pillars, doors, mirrors, headliner and a steering wheel that turns.
  - Aim with empty hands to glass with binoculars; aim with the rifle to look through the fitted scope (`aimState()`).
  - The SVG `#optic` overlay draws the binocular, duplex, mil-dot and iron-sight views.
  - `OPTICS` lists every optic, with `S.optics` holding what you own and use:
    | Optic | Price | Notes |
    |---|---|---|
    | iron sights | free | — |
    | 4× | free | — |
    | 3–9× | $380 | — |
    | 4–16× | $950 | rangefinder and holdover readout |
    | 8× binoculars | free | — |
    | 12× binoculars | $320 | — |
    | 10× rangefinding binoculars | $680 | range and a trophy score estimate |
  - Buy optics in the Optics tab, at a trading post or at home. Zoom with the wheel, LB/RB or the +/− buttons.
  - Breathing and heart-rate sway move the reticle, and so the shot. Shift/L3 holds your breath for about 5 s.
  - Binoculars name what is under the reticle.
  - Test: `src/test/optics.js`.

- **Increment 7, muscles and ragdoll** (user request, in `human.js`):
  - The upper body (spine, chest, neck, head, clavicles, arms, hands) is driven by damped angular springs (`MUSCLE`), so it carries momentum and takes impulses. The legs stay on their IK.
  - `impulse(bone, x, y, z)`: rifle recoil goes through the chest, spine and shoulder. `land(v)` compresses the pelvis and folds the spine on landings over about 5 m/s.
  - Feet pitch and roll to the slope under them while planted. The torso leans into hills. Breathing deepens with exertion (`st.exert`).
  - The ragdoll (`startRagdoll(vel, spin)`, `ragStep`, `ragPose`, `endRagdoll`) is a verlet system of 27 particles at the joints plus the head, hand and foot ends and the eyes.
    - Bones are distance constraints. The pelvis, ribcage, head and feet are rigid groups.
    - Soft limits keep the spine from folding or twisting too far.
    - Knees and elbows are hinges. Hip extension is limited.
    - It collides with terrain (with friction) and, through `rag.hook`, with world colliders, trees, rocks and the rig.
    - Particles drive the bones through their rest frames (`frameQ`), so the skinned body follows. `R.hook` is the attachment point for climbing ropes.
  - Triggers in game.js:
    - a landing faster than 14 m/s (`landed`);
    - bailing out of a rig above 6 m/s (`exitTruck`);
    - collapsing from cold or hunger.
  - The body settles, then gets up: the pose eases from where you lie over 0.9 s and the pelvis rises. Thud sounds play on impacts.
  - Test: `src/test/rag.js`.

- **Increment 8, climbing** (user request, in game.js under `CL`):
  - Any face steeper than about 53° is climbable ("Climb the rock face" when facing one).
  - You move over the real terrain surface: up along the fall line (`gradAt`) and across along the contour. Topping out or stepping off happens on its own.
  - Grip stamina drains with steepness, effort and cold, and comes back on ledges. When it runs out, you come off.
  - Use clips a quickdraw (10 carried; they are cleaned when you finish).
  - Falling or letting go starts the ragdoll, with the harness (hips particle) tied through the last quickdraw. The dynamic rope is a soft constraint through `ropeHook`, so it catches you, stretches and swings.
  - While hanging, Act grabs the rock again and Use lowers you to the ground. A fall with no protection is scored by impact speed and can knock you out.
  - At edges: "Rappel down the cliff" (rappel mode: S feeds rope) and "Bungee jump" (an elastic cord at the ankles with a long stretch; the crew lowers you after).
  - The rope is a tube mesh through the belay, the quickdraws and the harness. HUD: `#climbui`.
  - `findCliff()` finds routes for tests.
  - Test: `src/test/climb.js`.

- **Increment 9, premium HUD skin** (user request: it looked like a cheap mobile game):
  - Barlow Condensed and Barlow replace Lilita One and Nunito.
  - SVG line icons (`SVG_ICONS`, `svgIcon`; `paintIcons` swaps any old `canvas[data-icon]`) replace the pixel sprites.
  - The "PREMIUM SKIN" block at the end of the `<style>` holds all of the new look:
    - **Surfaces:** glass panels with hairline borders; flat buttons in uppercase tracked type.
    - **Corners:** time, place and money as plain type over soft corner scrims; vitals as labelled hairline meters that pulse red when low.
    - **Compass and minimap:** a fading tick-strip compass, and a clean minimap disc with a north marker.
    - **Hotbar:** slim glass keys, with the active one lit by an amber underline.
    - **Messages:** key-cap prompts, hairline toasts, a cinematic region banner and a "Discovered" card.
    - **Panels:** underlined tab rows.
    - **Touch controls:** glass rings.
  - Phone layout rules are at the end.
  - Test: `src/test/hud.js`.

- **Increment 10, hair, clothing, facial hair and motion-captured animation** (user request: "find better hair, clothing, facial hairs and animations or make them in Blender"):
  - **Animation:** real motion capture from the CMU Graphics Lab Motion Capture Database (free for any use).
    - `src/blender/build_anim.py` retargets the walk (07_01), jog (02_03), run (09_01) and standing idle (77_02) BVH clips onto the game's 21-bone skeleton.
    - Each clip is cut into a seamless loop at heel strikes and written to `anim.json`.
    - human.js blends walk, jog and run by speed and scales cadence and stride to match the speed. The idle loop plays when standing.
    - Procedural foot planting on slopes, tool and aim poses, swimming, climbing and ragdoll still layer on top.
  - **Hair** (`hair.js`): thousands of textured hair cards grown from the scalp, in place of painted blobs.
    - Each style has its own flow: crown whorl for short and curly, swept back, centre-parted long, and gathered ponytail and bun with a hair tie.
    - Cards hug the head with a per-style slack and collide with the surface.
    - Strand texture atlas; alpha-to-coverage. Long hair and ponytails sway with movement.
  - **Facial hair:** mustache, goatee, full and mountain beards and the eyebrows are strand cards too. Stubble stays painted.
  - **Clothing:**
    - `cloth.js` drapes garments: shirts hang straight from the chest and fall past the waist, sleeves and trouser legs hang as tubes instead of shrink-wrapping the body. Looseness is set per garment.
    - Fold shading at the elbows, knees, waist and boot tops.
    - Woven buffalo-check flannel; button plackets, chest pockets and zips drawn in the shader.
    - Shirts hang over the waistband with a clean hem; the tee's ribbed collar and cuffs are its own colour.
  - **Boots:** `src/blender/build_wear.py` models four footwear styles in Blender (hiking boots, cowboy boots with a riding heel and pull loops, muck boots, runners) as subdivision surfaces with separate soles and laces, exported to `wear.json`.
    - Each boot is fitted to the wearer's measured foot and skinned to the shin, foot and toe bones.
    - The foot inside is tucked away.
  - **Dev viewer:** `dev/human.html` (not shipped) with `src/test/dev.js` to film the character from any angle.

- **Increment 11, phone layout and driving controls** (user request: the screen was far too cluttered and driving needed better controls):
  - **Driving on a phone:**
    - A steering wheel on the left: drag left and right to steer; it springs back to centre when you let go.
    - Gas and brake pedals on the right. Brake slows the truck, then reverses once it has stopped. Short vibration on press.
    - Pill toggles above the pedals for 4LO, Lock and Winch (shown only when the rig has lockers or a winch), plus Exit, which turns into whatever the current action is.
  - **Less on screen:**
    - The vehicle panel is now one slim strip (speed, 4HI/4LO, grip).
    - While driving, only the fuel bar shows.
    - View, Map and Pack are small round icon buttons under the minimap. The compass is hidden on phones.
    - Messages are smaller, two at a time at most. The "Discovered" card is smaller and sits clear of the messages.
    - The on-foot buttons are a compact cluster around a round Use button. You can tap the action prompt itself.
  - **Clothing finish:**
    - Turned-down shirt collars with pointed tips (flannel, camo).
    - A dropped hood slumped on the back (hoodie, parka), and a fur ruff on the parka.
    - Hems sit flush on the skin, and colour edges against skin are crisp.
    - The shirt hangs cleanly over shorts. Fold shading stays on the cloth.
  - Test: `src/test/mobile.js` now drives with the wheel and gas pedal (two-finger touch) and checks that the truck moves and turns.


- **Increment 12, visual polish pass** (user request: a premium indie outdoor look, done area by area, each checked on phone and desktop with before and after shots):
  1. **Lighting and atmosphere:** `post.js` adds an HDR post chain:
     - bloom on bright skies and lamps;
     - light shafts from the sun through gaps;
     - ambient occlusion (High quality only);
     - distance haze that warms toward the sun;
     - a time-of-day colour grade (golden hour, noon, dusk, night);
     - ACES tone mapping, a vignette and FXAA.
     A **Quality** setting (High / Medium / Low) is under Settings; phones default to Medium. Shadows are softer (PCF with a blur radius).
  2. **Terrain:**
     - Every ground layer has relief: the detail texture is read as a height field and bends the lighting normal.
     - Large-scale colour drift means no field is one flat colour.
     - A track map (64 m around you) records boot prints and tyre ruts on dry ground; they fade with time and rain.
     - After rain the ground darkens and puddles collect in flat low spots, reflecting the sky.
     - Snow has wind-carved drifts, ripples and ice sparkle. Standing water is a dark sky mirror with rain rings. Wet mud has a sheen.
  3. **Vegetation:**
     - Gusts roll across fields as waves along the wind direction, and every plant bends downwind.
     - Each plant gets its own shade; grass follows the same colour patches as the ground.
     - Trees vary in height, width and lean.
     - Grass grows in clumps and is denser.
     - Ground cover thins out near tracks.
  4. **Vehicles:**
     - Glossy Phong paint with a sky reflection.
     - Mud climbs up from the sills as the rig gets dirty, with spatter and dried edges. Snow settles on the upward faces only.
     - The body rides on its springs: it heaves over bumps, leans out of turns and dips under braking. Shocks change how much.
     - Soft dust clouds come off the tyres on dry ground, and powder in snow.
     - Head and tail lamp lenses glow at night (bright enough to bloom), and the brake lights brighten.
  5. **UI motion:**
     - Every overlay (menus, map, shop, creator, prompt, vehicle strip and more) eases in and out. The hidden property is wrapped, so game code still sets `el.hidden`.
     - Buttons scale down when pressed, and brighten on hover on desktop.
     - Messages fade out.
     - On phones the title-screen credit no longer overlaps the tip.
  6. **Camera:**
     - A critically damped spring follow.
     - A high, wide ease-in when you arrive somewhere.
     - Lean into turns.
     - At speed, the field of view widens and a radial blur touches the frame edges.
     - Smooth noise-based shake on impacts and hard landings.
  7. **Sound:**
     - The engine runs a five-speed box: revs climb through each gear and drop on the change. It has a detuned second voice, a loping idle and intake hiss.
     - Tyre noise is tuned per surface, and gravel pings the arches.
     - Crickets at night; cicadas on hot afternoons in the desert and sage.
     - Each region has its own birds (canyon wren and raven in the desert, chickadee and jay up high, meadowlark in the basin), with a dawn chorus.
     - Footsteps on grass and sand.
     - Wind is quieter inside the truck.
  - Tests: `src/test/shots.js`, `terrain.js`, `veh.js` and `feel.js` take the before and after shots and log revs and UI states.

## Next up (user requests, in order)

## Increment 13: blocky characters, big wardrobe, simpler creator
- The user found realistic faces creepy and asked for "slightly blocky, simplified" characters that keep lots of customisation and the physics.
- New `blocky.js`: the body, clothes and accessories are soft-edged blocks skinned to the SAME 21-bone skeleton. Mocap, foot IK, climbing and ragdoll are unchanged. Everything is one skinned mesh (one draw call), plus a swinging ponytail or bun. `BLOCKY` in human.js switches back to the MakeHuman body.
- Cel-shaded material (`toonify` in hair.js) with cloth patterns in the shader: flannel, buffalo check, camo, quilted, knit, denim, rugby stripe, fleece, and a glow for the headlamp.
- Block faces: 5 eye shapes, 5 brows, 4 noses, 4 mouths, cheeks, ears.
- Hair: 13 styles. Facial hair: 7.
- Clothing: 16 tops, 11 bottoms, 7 footwear, 4 gloves.
- Gear: 16 headwear, 6 eyewear, 4 neckwear, 7 packs, 6 belt and chest extras.
- SUGGEST gives each item a starting colour. Old saves map `bandana: true` to `neck: 'bandana'`.
- Creator: 5 tabs (Body, Face, Hair, Clothes, Gear). Each row is a one-line scrolling strip with a single colour strip and a Main/Accent toggle. Seven Quick Looks presets (Hunter, Angler, Rancher, Climber, Snow, Desert, Camp). Compact phone header.
- Ragdoll head radius was raised for the bigger head.
- Tests: func, mobile, hud, rag, climb, shop and ui pass (ui.js updated for the new tab names). cr.js takes creator shots.

## Increment 14: minigames and living ecosystems
- The user asked for "all sorts of mini games for the hunting, fishing, climbing, repairing your car and anything else interesting", each one unique, plus accurate regional ecosystems and lots of fitting animal species.
- New `minigames.js`: a modal 2D canvas (720×405) with one input layer for mouse, touch, keys and gamepad. `MG.run(id, opts)` returns a Promise. While it is open the world pauses. `MG.auto = true` makes runs resolve at once (the tests use this).
  - **Field dressing:** trace three cuts with the knife, steering clear of the organs. A fast knife wobbles. Meat yield scales with the result.
  - **Game calls:** blow a call by following its pitch contour (elk bugle, cow call, turkey yelp, coyote howl, deer grunt). A good call brings animals in.
  - **Fish fight:** five fight styles (jumper, runner, diver, bulldog, shaker). Keep the rod on the side away from the run, ease off when the fish leaps, and net it at the bank.
  - **Fly casting:** time the back cast, mend the drift and set the hook on the rise. Used in the Wasatch and Cedar Hollow.
  - **The crux:** on a climb, move one limb at a time and keep your weight inside the support triangle, with a grip timer and chalk. Failing it means a fall.
  - **Flat tyre:** pump the jack, spin the nuts off, then torque them on in a star pattern.
  - **Misfire:** pull plug wires one at a time and listen for the dead cylinder (4, 6 or 8). After hard hits the truck can lose 28% of its power until fixed.
  - **Welding:** follow the seam with the torch and keep the heat in the green. Shop repairs use it.
  - **Campfire:** throw sparks with a ferro rod, blow the ember to life, add kindling. Camps now start unlit.
  - **Gold and silver panning:** swirl the pan and tip the light sand out over the lip. Works at the mine tailings once a day and in the shallows of the Silver Reef, Wasatch and Red Canyon regions. 7 or more flakes gives a nugget.
  - **Cooking:** flip each piece when it is golden, then plate it. Burnt pieces are lost.
- New `fauna.js`: about 60 species placed by region, habitat (water, cliffs, rocks, flats, snow, shore, wetland, air) and time of day.
  - Each animal is one skinned mesh with its own body plan (four-legged mammals, birds, snakes, lizards, tortoises, spiders) and its own behaviour: grazing, flocking, perching, soaring, burrowing, freezing, bluff charges, real charges, pounces, rattlesnake strikes, skunk spray and porcupine quills.
  - Animals hear and see the player, flee or come in to calls, and fall from the sky when shot. Protected species cost a $500 fine.
  - Field guide tab: species seen in the current region, a fact for each, and "? ? ?" cards for species not yet seen.
- New `flora.js`: 14 regional plants built in code.
  - Silver Reef (the Mojave edge): Joshua trees, creosote, cholla, Mojave yucca, prickly pear.
  - Red Canyon slickrock: blackbrush and cliffrose.
  - Along every shoreline: Fremont cottonwoods, coyote willow and cattails.
  - Salt flats fringe: greasewood and red pickleweed.
  - Bristlecone pines at timberline, and Gambel oak thickets in Cedar Hollow.
- Fishing is regional: brook trout and grayling up high; walleye, striper, catfish and carp lower down. The salt lake has no fish.
- Tests:
  - `eco.js` (wildlife per region, day and night), `zoo.js` (species lineups) and `flora_t.js` (plant lineups).
  - `mg.js` (every minigame, on PC and phone).
  - The other tests set `MG.auto`.

## Increment 15: feedback round (scope, light, fire, buildings, guns, motion, selling, engine)
- **Scope:** the optic overlay no longer sticks on screen after you leave aim (the overhead and chase cameras now hide it). Aiming is smoother:
  - The HUD's background blur is switched off while aiming (it cost the most on phones).
  - The rangefinder uses fewer ground samples.
  - Look speed scales with zoom.
- **Flashlight:** T, D-pad ↑ or the Light button. In first-person views it follows the camera; otherwise it is held at chest height. Storms now count as dark, so it is useful in bad weather too.
- **Campfires anywhere:** C, Y or the Fire button stacks a stone ring in front of you. It refuses water, steep ground, brush and buildings.
  - Light it with the fire minigame. It burns about 7 minutes (faster in rain); you can add wood, cook, warm up or put it out.
  - Up to 8 rings are saved.
- **Buildings:** every building now sits on the lowest ground under its footprint, with no gap.
  - The home cabin was rebuilt in Blender as a 1½-storey cabin (8.6 × 7.6 m, steep roof, loft windows), with a matching garage.
  - The player stands on the cabin floor and porch.
- **Guns (`guns.js`):** 11 guns, each with its own calibre, muzzle velocity, zero, power, magazine, cycle time, reload, recoil, sound and model:
  - Bolt rifles: .30-06, .243, .300 Win Mag.
  - Lever guns: .30-30, .45-70.
  - .223 semi-auto and .22 LR.
  - 12-gauge pump and 20-gauge side-by-side.
  - .50 muzzleloader.
  - .44 revolver.

  Ammunition is kept per calibre. Light guns only wound big game. Shotguns fire pellet patterns.
  - New Guns tab: buy, carry and ammo boxes. Select the rifle slot twice to swap guns.
- **Selling:** the Trade tab lists every item kind with Sell 1 / Sell all, and every fish on its own by species and weight, plus Sell all fish and Sell everything.
- **Engine:** the buzzy saw and square synth was replaced with an engine voice built from exhaust pulses:
  - One looped engine cycle (an exhaust pulse per cylinder: V8, straight-six, five or four by rig, uneven for a V8's lope; a misfire drops a cylinder) is pitched by revs.
  - Soft saturation, a low exhaust resonance, and a lowpass that opens with throttle.
  - Quieter in the cab view.
- **Motion:**
  - Player: momentum (a few steps to reach speed, a step or two to stop), turning that widens at a sprint, and the animation follows actual speed.
  - Fauna quadrupeds: real gaits (four-beat walk, trot, rotary gallop with flight), legs that plant and sweep then fold at the knee, body bob and rock, breathing at rest, slope tilt, turn rate limits and banking, heads that nod and look into turns, and tails that lag.
  - Elk, deer and bighorn: legs swung in a vertex shader (the hip, shoulder and knee pivots are measured from each mesh), with the same gaits plus body bob, slope pitch and banking.
- **Tests:**
  - `gunt.js`: buy, fire and reload every gun; Guns and Trade tabs.
  - `gait.js`: walk and gallop frames for herd animals and fauna.
  - `night.js`: flashlight and campfire.
  - `float.js`: building against ground.
  - `tris.js`: triangle counts per view.

## Increment 16: career, survival, predators, dogs, seasons, lodge, photo mode, co-op

The game now uses six new modules. game.js connects them in the block that starts "Increment 16".

- **career.js:** calendar and the ranger career.
  - Calendar: a 48-day year of 4-day months. The game starts Oct 1.
  - Hunting rules per species: open seasons, over-the-counter tags and draw tags with preference points, permits (hunt, fish, waterfowl, upland, fur).
  - Fines and confiscation for unlawful takes. Killing a charging predator in self-defence is legal.
  - Seven skills (tracking, marksmanship, fieldcraft, angling, mechanic, climbing, survival), each with perks at levels 2/4/6/8/10, and ranger ranks.
  - Ranger board jobs: cull, wounded animal, lost hiker, survey, delivery, hatchery fish, problem bear, photo request, litter.
  - Six multi-day overland expeditions with gold, silver and bronze medals.
  - Records tab with slams.
- **survival.js:** the body.
  - Health, thirst and core heat, driven by clothing insulation and shade, season, region, altitude, wind, wetness, fires, tent and truck.
  - Injuries (sprain, broken, cut, bite, sick, burn), each with its own effects. Fall damage.
  - Water: canteen, wild water with a sickness risk, filter and boiling. First aid; the station medic.
- **fauna.js:** new predators and companions.
  - Grizzlies that guard carcasses and gut piles.
  - Wolf packs that howl at night, circle a lone, hurt hunter, and back off from a flashlight.
  - Cougars that stalk, with twig snaps as a warning.
  - Eyeshine at night. Scavengers come to carcasses.
  - Yell or bear spray (Y) to drive them off.
  - Spawning is weighted by season: bears den, reptiles go quiet in winter, waterfowl migrate.
- **dogs.js:** five breeds you adopt at the home kennel.
  - Each dog has a bond, food and commands (heel, hunt, stay; H).
  - Dogs retrieve birds, point fowl, track wounded game and lost hikers, and bay or warn at predators.
- **Seasons:** golden aspens in fall, then snow and ice in winter. You can walk on frozen lakes and fish through the ice. Seasonal weather, a colour grade per season, elk rut bugles, and herds that move to winter range. Fire bans in midsummer.
- **Trophy lodge:** $1800 at Cedar Hollow, with full-body mounts of your best animal per species, fish plaques and a slams board. The kennel is next to it.
- **photo.js:** photo mode (P): orbit or free camera, filters, lenses and a grid, 10 photo challenges, and an album stored in IndexedDB. Trail cameras develop captures from the days they were left out, including infrared night shots.
- **coop.js:** online co-op through the artifact room capability.
  - Join a 5-letter party code.
  - Presence-only sync: avatars and rigs, shots, pings, quick chat.
  - The host shares the herd, time and weather. Guests' hits are settled by the host.
  - You can ride along in a friend's rig.
- **Tests:** `inc16.js` covers every system. `coop.js` runs two pages with a BroadcastChannel room mock.

## Increment 17: phone, and a studio pass on buildings and vehicles
- **phone.js**: an in-game smartphone (N or the phone button). Battery, signal by region and terrain, clock. Apps:
  - Map with pan, zoom, markers and waypoints.
  - Quests: active, board and challenges.
  - Tags: buy online, draws.
  - Camera: album and quick snap.
  - Trailfeed: post photos for followers, likes, rep and creator-fund cash; sponsors at follower milestones send DM offers.
  - Messages, weather, ranger stats.
  - The world pauses while it is open. A power bank is sold in the outfitter.
- **buildings.js**: every structure is built in code at real scale (1 unit = 1 m), merged into a body mesh, a glass mesh and signs.
  - Ranger station (12×8 m): lap siding, a porch with railings and brackets, a standing-seam roof, a stone chimney, a routed sign, a flagpole.
  - Timberline A-frame lodge: glass gable, deck, chimney, woodpile.
  - Slickrock adobe trading post: vigas, canales, latilla ramada, horno.
  - Salt flats mid-century service station: canopy, pumps, a pole sign that glows at night, a water tower.
  - Outpost garages are 10×11 m steel workshops with an open bay you can drive into.
  - Three ruin styles: log homestead, false-front mercantile, stone assay office.
  - Silver King mine: portal, rails, ore cart, headframe, hoist shack.
  - Braced steel fire lookout with stairs and a cab.
  - Timber dock on pilings with a rowboat.
  - Windows reflect the sky by day and glow warm after dark.
- **Vehicles**: dimensions were checked against the real vehicles (all within a few cm). The trim shader now gives glass and chrome a sky reflection, a fresnel edge and a sun glint.
- Tests: test/phone.js (`node phone.js <out> [m]`), test/studio.js (eye-level shots of every building and rig; `node studio.js <out> [rig,rig]` for rigs only).

## Increment 18: town, hazards and rescue, rivers and boats, horses and wilderness, land
- **town.js · Juniper Flats** (basin, AREA `town`): a Main Street of real-scale storefronts.
  - Buildings: Sagebrush Diner, Mercer Hardware & River Supply, Rusty Spur Saloon, land office, Basin Meat Co., Hollis Taxidermy, a church, Flats Livery with a corral, and the rodeo arena.
  - Street details: lamps, a notice board, the town sign.
  - 11 townsfolk on daily schedules, with Sunday church. Each has a friendship meter: daily talk +3, gifts they like +8, favours (bring venison, fish, hides, antlers) +15.
  - Friendship 30+ unlocks rumours: Walt's trophy buck (spawns a high-quality animal), Gus's silver cache (dig it up), Cody's honey hole (heavier fish for 12 days), the wild horse band, a poaching report.
  - Friendship 60+ gives 10% off at their counter. They remember your trophies, rescues, river swims, horse and event wins.
  - Counters:
    - Diner: meals for hunger and warmth.
    - Hardware: boats, PFD, dry bag, lumber, roofing, hardware kits, fence, seed, guzzler, strap, beacon, first aid.
    - Saloon: drinks, buy a round, overhear gossip.
    - Processor: $34 a cut, $70 a quarter.
    - Taxidermist: hides $85, antlers $230, official scoring.
    - Church: service or quiet rest.
  - The year (doy):
    - Big Buck Contest 5–11
    - Rock crawl 28–29: timed gate course above Slickrock, in any rig
    - Fishing Derby 36–37
    - Rodeo barrel race 40–41: cloverleaf pattern on horseback, +5 s per knocked barrel
    - Fourth of July 40: free pie, the town at the rodeo grounds, fireworks after dark
  - Entry is automatic. Results are ranked against rivals the next day, with prizes ($1,200–2,000 for 1st), rep, a phone message and a Trailfeed post.
- **hazards.js**:
  - Wildfire: dry lightning starts fires that spread by cell with wind and fuel. Flames, smoke, char and haze. Standing in it burns. Dig fire lines with the shovel. Dispatch asks you to evacuate campers downwind.
  - Avalanches: steep, loaded Wasatch slopes release on their own or from a gunshot. If buried, mash Use to dig out before the air runs out; a beacon and a shovel help.
  - Dust storms: on the salt flats and in silver country, a brown-out with blowing grit.
  - Flash-flood and avalanche warnings on the phone.
  - Search and rescue calls: stuck vehicle (winch or strap), injured climber at a real cliff (splint), overdue hunter (search area, whistle after dark), avalanche skier (beacon beeps get faster, then dig). The rescued follow you or ride in your rig to a station.
- **river.js**:
  - Canoe, raft and McKenzie drift boat, each with a modelled hull. The current runs along the channel contour.
  - Rapids bring whitewater foam and boulders. Eddies turn back upstream along the edges.
  - Roll physics: waves, broadside current and hard turns lean you; steer against the lean to brace. Past the limit you flip. Without a PFD you take damage; without a dry bag you lose fish and meat. Right the boat or climb out on the bank.
  - Anchor down and fish from the boat.
  - River runs: launching traces the take-out downstream, with marked sandbar camps. Finishing pays a guided-trip fee; a shuttle takes you back to the rig.
- **horses.js**:
  - Buy a horse (5 coats with traits) or a pack mule at the livery, or rent a trail horse for the day.
  - Whistle and the horse comes. Ride at a walk, trot or canter, and gallop on sprint (uses stamina). Horses drink when they wade.
  - Predators can spook the horse, and a horse you haven't bonded with may throw you. Brushing, grain and riding raise the bond.
  - The mule follows on a lead with panniers. You carry 1 meat quarter well, 2 on horseback, 4 more with the mule.
  - Five wilderness areas with boundary signs. Motor vehicles are turned back at the boundary. Kills inside come off as quarters that spoil after about 1.5 days. High-quality bucks and bulls spawn there, better the deeper you go.
- **land.js**:
  - The land office sells the deeds to Ashby homestead, the snowbound miner's cabin, the Silver Reef lot and the assay office.
  - Restoration takes 4 stages using materials from Mercer's (the `restored` building maker shows each stage).
  - A finished place lets you bunk there, keep a stash (meat doesn't spoil) and travel between your places. You can rent it out for nightly income when you're not using it.
  - Home habitat: two food plots (seed, then fence), and a water guzzler. They grow over days, and bring more and better deer and elk to Cedar Hollow at dusk.
- **Shared pieces:**
  - dlg.js is the modal for every counter and conversation.
  - human.js gets seated poses (`seat: 'ride' | 'boat'`, `paddle`).
  - phone.js `feedPost`.
  - game.js wires it all together in `initFive`, with hooks in updatePlayer, interactions, markers, fishing, harvest, weather fog and lightning, and `dismountAll`.
- **Tests:** test/five.js (`node five.js <out> [m] [town,horse,river,haz,land]`) and test/fivestudio.js (eye-level shots of the town, folk, rider, boats, the restoration stages, fire, fireworks and dust).

## Increment 19: decluttered layout on every screen, and gamepad menus
The user asked for no clutter, no overlap, accessible menus and good colours, above all on phones and the Steam Deck.
- **test/uiaudit.js** drives every screen on five profiles and reports layout problems:
  - Profiles: phone landscape 844×390, phone portrait 390×750, small phone 667×375, Steam Deck 1280×800 with a fake gamepad, and PC 1440×900.
  - Screens: title, creator tabs, HUD (quiet and busy), every journal tab, maps, every phone app, every town dialog, driving, riding, race, boat, fishing, scope, buried, minigame and garage.
  - Checks: buttons covered by something else, off-screen controls, clipped text, tap targets under 40 px, text under 11 px, HUD widgets overlapping, and contrast on solid backgrounds.
  - Usage: `node uiaudit.js <out> [profiles] [states]`.
- **layout v3** (the last CSS block in index.html) owns where every HUD piece sits for each screen shape:
  - Touch stats show icon and bar only. Water has its own droplet icon (it used to share the fuel can).
  - The touch quick-action column, which ran off the bottom and under USE on landscape phones, is now one row under the minimap: Pack, View, Light, and a "More" button that folds out Map, Fire, Photo, Shout and Ping.
  - Region banners and achievement cards share one centre slot and queue up, so they never overlap.
  - The interaction prompt sits just above the hotbar.
  - Toasts are placed by script under the stats block, whatever its height.
  - Menus hide the phone button, hotbar, touch controls, prompt and announcements behind them.
- **Journal** on small screens: one horizontally scrolling tab row and one slim footer, so content gets the height. Portrait puts "Back to the trail" full-width.
- **Creator:** option rows wrap instead of hiding chips off the edge. Chips and swatches are finger-sized. The body scrolls above the footer (it used to slide under it).
- **Dialogs:** actions form an even grid. On landscape phones the actions get their own column beside the text.
- **Maps:** the big map fits the height. On small maps the world-map pins show only the selected name. On landscape phones the world map keeps two columns.
- **In-game phone** on a landscape phone turns sideways and fills the screen, with an 8-column app grid. It used to be a tiny portrait phone with overlapping icons.
- **Driving:** toggles are 42 px and the small print is at least 11 px.
- **padnav.js:** gamepad navigation for every menu (title, creator, world map, journal, big map, dialogs, phone, garage):
  - D-pad or left stick moves a white-and-blue highlight to the nearest control in that direction, with key repeat.
  - A presses, B goes back (closes a dialog, phone app → home → closed, journal, garage).
  - LB/RB switch tabs or garage categories. Left/right moves sliders and selects. The right stick scrolls.
  - A hint bar (A Select · B Back · LB RB Tabs) sits in its own strip, and menus stop short of it.
  - The game's own pad actions pause while a menu has the pad. Start and Select still toggle the journal and map, and the right stick still turns the garage camera.
  - In pad mode the smallest HUD text is lifted ×1.15 for the Deck's small screen.
- **Fixed:** `Hazards.unbury` when nobody was buried charged a $400 rescue and threw an error.
- **Tests:** test/padtest.js (26 checks of gamepad menu navigation) and test/uiaudit.js.

## Increment 20: phone close, hat fit, body flow, starter kit, clearer scopes, clothing stats, Trailhead store
The user asked for a way out of the phone on mobile, hats with no hair through them, less quick and robotic movement with more physics, a choice of 3 starter trucks and 3 rifles, clothing upsides and downsides, an "Amazon"-like phone store with better region-specific gear unlocked by earnings, and clearer scopes.
- **Phone:** a round × on the frame (top-right, clear of the clock) and a dim backdrop; tapping outside the phone closes it. The × is touch/mouse only (`data-nopad`); a pad uses B. padnav now follows focus the game moves itself.
- **Hats (blocky.js):** under a hat, hair is trimmed at the hat's lower edge (`COVER` per hat), so nothing pokes through crowns or brims. Open-top headwear (visor, headlamp, earmuffs) leaves hair alone. Wrap straps and goggles sit outside the hair. Checked with test/hats.js: every hat on every hairstyle, three views.
- **Movement (human.js, game.js):**
  - Walk 2.3 m/s, run 5.6 m/s. Strides are longer, cadence slower (exponent 0.5), and the run cycle blends in later.
  - Softer starts and stops (kA 3.6 / 5.2). Turning is a damped angular spring on `p.faceV`.
  - The muscle springs are softer and slightly under-damped. New `INERTIA` throws the torso, head and arms with forward, sideways and turning acceleration.
  - Test: test/walk.js films start, walk, run, turn and stop from the side.
- **Starter kit:** "Next: starter kit" after the creator. Pick a truck (Ridgeback, Trailrunner, Juniper) and a rifle (.30-06, .30-30 lever, .243), each with upsides and downsides. B or Back returns to the look. Test: test/kit.js. All tests click #crDone a second time when `.kit` shows.
- **Scopes:**
  - A bigger lens (r 44) with a lighter edge, and the duplex reticle gets a lit dot.
  - Magnification scales haze and fog distances, so the target is effectively N× closer.
  - Exposure lifts with darkness only, so snow doesn't blow out at noon.
  - The hotbar fades and the region banner and cards hide while scoped (`body.scoped`). Test: test/scope2.js `<out> <port> <hour>`.
- **gear.js:** stats for every wearable: warmth, vent, rain, wade, shade, sense (animal notice range), dry/snow/mud/rock speed, carry, drink, sway. `outfit()` totals them, `traits()` turns them into plain upsides and downsides.
  - survival.js uses warmth, shade and vent for felt temperature (a parka in the desert at 3 pm ≈ 53 °C felt), plus drink for thirst and sway for aim. Heat and cold warnings name the clothing cause.
  - game.js applies footing speed per ground, rain and wade to soaking, and sense to herd animals and fauna `senseK`. horses.js `cap()` adds pack carry.
  - The creator shows the last-picked item's upsides and downsides in its own strip (#crTraits) above the footer on the Clothes and Gear tabs.
- **market.js (Trailhead):** the shopping-bag app in the phone dock.
  - 34 items for Desert, Alpine & snow, Rivers & rain, Timber & hunting and All-round, in tiers Trail / Field ($2.5k) / Expedition ($9k) / Pro ($25k) of career earnings (`S.earned`, counted from any rise in cash).
  - Shows advice for the current region's needs.
  - Free delivery in 6 game hours (it arrives while you play, with a message), or courier at +20% to wear it now. Ordering needs signal.
  - Your gear: Wear / Take off. Bought items override the base item's stats while that look is worn (`S.gear[slot]`, `S.closet`, `S.orders`).
  - Test: test/market.js `<out> [pc|mobile|port]`.
- **Audit fixes:** on touch screens every phone control is now at least 40 px (back, seg tabs, chips, zoom, camera buttons, store buttons), small print is at least 11 px, and badge contrast is fixed. uiaudit.js now also covers the starter kit and the store (`kit`, `phone_shop`), and skips `.ph-home`, whose 5 px bar has a 41 px `::after` tap area.

## Increment 21: guided first season, battery saving, hunting feel, soundscape, save transfer + 18 new features
The user asked for the five suggested improvements, then for 15–20 more features chosen on my own judgement, with everything tested.
- **First season guide (guide.js):** 13 pinned steps from "walk to your truck" through tags, driving, glassing, a hunt, selling, fishing, camp, fire, sleep, the store and the board, each paying $25–200, plus $500 at the end. The step sits under the stats (#obj); tapping it opens Quests. It can be skipped from the quest card or Settings. Old saves (past day 1, or with km or shots logged) skip it. The guide also advances while the phone is open. Test: test/guide.js.
- **Performance and battery:** a frame cap per screen (menus 30, battery saver 30/15), resolution scale 0.62–1 driven by frame time (`PERF`), shadows every other frame and lower post quality in battery saver, and audio suspended when the app is hidden. Settings: Battery saver, Resolution.
- **Hunting feel (huntfx.js):** awareness pill (senses / staring: freeze / bolted, with the reason), "!" over alert animals, hit markers, a slow-motion bullet replay on kills (Settings: Shot replay), and a shot card with a hit diagram. Missed shots kick up dust where they land. You hear a herd snort and bolt; a hit's "whop" comes back after the flight time. Test: test/huntfeel.js.
- **Soundscape:** shot echoes off real terrain (16 bearings, the first rise is a reflector, delayed 2d/343 s and panned), an ambience bus that muffles the outdoors in the cab, tent and cabin with rain drumming on the roof, leaves hissing under trees, high-country wind roar, regional voices (ravens, canyon wrens, pikas, creaking pines, woodpeckers, lapping water, rockfall in canyons), thunder with a distance delay (close strikes crack, far ones rumble), and reverb that grows in canyons. Test: test/audio2.js.
- **Save transfer (transfer.js):** Settings → Move your save: export as a file or a "BC1." code (gzip + base64url, about 2.6 KB) and import either one. Import asks first if a save exists. Test: test/xfer.js.
- **extras.js: 18 more features**, hooked into game.js through a small engine object (`XT`):
  1. **Logbook app** (phone dock, teal book) with tabs Today / Badges / Explore / Journal / Kit.
  2. **Daily challenges:** three a day from a 12-item pool (seeded by day, season-aware), $60–200 each, plus a $150 sweep bonus.
  3. **Badges:** 32 achievements with cash rewards and a card.
  4. **Journal:** an automatic diary (days, kills, fish, places, badges, firsts, rainbows, tows).
  5. **Exploration %:** 80 m cells inside each region's circle; payouts at 25/50/75/100% ($250–3,000).
  6. **Rockhounding:** 70 glinting finds per region (agate, jasper, geodes, trilobites, petrified wood, obsidian, topaz, quartz, by region). They come back after 8 days. Collection record in Explore; sell at the trading counter.
  7. **Shed antlers:** Feb–May in the elk and deer country, sold at the counter ($55).
  8. **Shooting range** at the Juniper Basin ranger station: a bench, a sign and swinging steel plates at 50/100/200/300 m (bearing picked for line of sight). The ding comes back after the bullet and sound travel. Marksmanship XP (60 a day) and a prize for the first hit on each plate.
  9. **Ground blind** ($140): set it up from Kit; inside it, animals' sight range ×0.3.
  10. **Scent killer** ($30 ×3): halves scent range for 4 game hours.
  11. **Hunting pressure:** shots raise pressure in a 250 m cell (decays a point a day), so game there is jumpier (up to +60% notice range).
  12. **Roadside assistance:** a tow to the region's nearest outpost (about $120 + $0.18/m) or 30 L fuel delivery ($90); needs signal.
  13. **Catch and release:** for 15 s after landing a fish, Act releases it (angling XP, badges).
  14. **Truck radio:** B / D-pad → / Radio button cycles Juniper Country (procedural boom-chick, strum and melody), High Desert Public Radio (ambient pads) and the NOAA weather band (spoken forecasts as messages), through a small dashboard-speaker filter.
  15. **Harmonica** at a lit fire: three original tunes; a dog howls along, coyotes answer at night, and you get a little warmth.
  16. **Shooting stars and meteor showers** (Aug and Dec nights) and the **Milky Way** on clear, dark nights (weaker in moonlight).
  17. **Rainbows** after rain when the sun is low, 42° around the anti-solar point, cut at the horizon.
  18. **Large text** setting (Settings → Text size) for messages, prompts, the guide and panels.
  - Photo challenges added: End of the rainbow, Shooting star, Milky Way (`photoMeta` gets `rainbow`, `meteor`, `milky`).
  - Test: test/extras.js runs every feature on PC and phone with screenshots. uiaudit.js now covers the Logbook tabs and large text.

## Increment 22: tilt the default camera up to the sky (2026-12-26)
- The default overhead camera tilts all the way from straight down to eye level and on up toward the sky (drag up/down, right stick, or the touch look area). Past about 30° it swings in low behind you, widens its lens (36° → 58°) and lifts its aim point to head height, so peaks, clouds, rainbows and the Milky Way are in view without switching to first person.
- The view never tilts so far that you leave the frame: it is capped at 62% of the half-FOV above the line to the player, which keeps you in the lower part of the picture.
- Occlusion when low: two rays (head and waist) against your parked truck and nearby buildings pull the camera in front of them (snap in, ease out). Bushes, rocks and trees in the line of sight, and any tree crown over the camera, are left out of the instance fill while the camera is at eye level.
- Test: test/tilt.js (overhead, mid, eye level, sky; in the truck; phone portrait).

## Increment 23: sharper picture on phones (2026-12-27)
- The user found the game blurry on iPhone ("foggy lenses"). Cause: the 3D view was drawn at 1.6x on a 3x screen (about half the real resolution) and auto-resolution could drop it to ~1x; FXAA and a strong daytime bloom softened it further.
- Phones now render at up to 2x, and auto-resolution never drops below 1.5x (steps of 0.08, floor PERF.min = 0.75). Battery saver caps at 1.5x.
- post.js: contrast-adaptive sharpening (CAS-style) in the final pass; strength grows with how much the frame is stretched to the screen. FXAA keeps a quarter of the original pixel on edges so it smooths without smearing.
- Daytime bloom halved (threshold raised) so bright snow and sky no longer glow like a fogged lens.
- Tree crowns the overhead camera sits in are left out at every tilt.
- Test: test/sharp.js (iPhone-size 3x screen, full frame and a crop).
