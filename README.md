# GT3 RS teardown

An interactive 3D 911 GT3 RS (992) that comes apart into 436 parts, then starts, revs, changes gear and does burnouts.

Developed by [iammjh](https://iammjh.github.io/).

    npm install
    npm run dev      # local site
    npm run build    # static site in dist/

| Where | What |
|---|---|
| `public/models/gt3rs.glb` | Body, wheels, brake discs and cabin (third-party model, compressed) |
| `src/car/shell.js` | Names each piece of that model and sets where it goes in the teardown |
| `src/car/` (other files) | Engine, gearbox, suspension, exhaust, cooling and chassis, modelled in code |
| `src/registry.js` | `add()` registers a part; `SYSTEMS` sets teardown order and travel |
| `src/sim.js` | Picks which take plays; engine speed, gears and speed are read from it |
| `public/audio/` | Whole takes cut from real recordings, with the engine speed at each moment |
| `public/engine-worklet.js` | Plays the takes and joins them on the combustion pulses; tyre noise is synthesised |
| `src/car/bay.js` | Airbox, ribbed intake manifold and silencers |
| `public/decals/gt3rs-side.png` | Side sticker shape, traced from a picture the owner supplied |
| `src/car/extras.js` | Live dials, dashboard clock and the GT3 RS side print |
| `src/car/rim.js` | Wheels and tyres, modelled from photos |
| `src/car/floor.js` | Flat underfloor, its fins and frame, modelled from photos |
| `src/aero.js` | Airflow lines, drawn from the body outline (an illustration, not CFD) |
| `src/tunnel.js` | Road tunnel; its echo and pitch change are in `src/audio.js` |
| `src/lights.js` | Head, tail and brake lamps |
| `tools/convert-model.py` | Blender script that prepared the model |

## Menu, Start up and Play

The site opens on a menu: **Take apart**, **Start up** or **Play** (then a track). The Menu button leads back.

**Start up** keeps the car on the spot: K starts and stops the engine, hold Space to rev, arrow up and down to change gear, B for a burnout (brake when in gear), G for a run to 250 km/h. A cold engine idles faster and has a lower rev limit until the oil reaches 70 C.

**Play** shows only speed, time and map; the engine is off until you press K (K again stops it). Esc or P pauses and opens every setting. It has three places (keys 1, 2, 3): a 3.4 km circuit with lap times, a top speed road with two 8 km straights and sprint times, and a drift arena with points. N changes day, sunset and night, H wets the road, G turns the picture effects off. W/S/A/D or the arrows, Space for the handbrake, E/Q to change gear yourself, M automatic or manual, T assists, C camera, F DRS, R back to track. Brake and throttle together at a standstill gives launch control. Controllers and touch work too.

| Where | What |
|---|---|
| `src/game/physics.js` | Tyres, weight transfer, downforce, engine, gearbox, assists. Runs without drawing |
| `src/game/track.js` | The three places as numbers, and which surface lies where |
| `src/game/world.js` | Scenery: roads, instanced grass, trees, crowds and lamps, light cones, shadows |
| `src/game/surface.js` | Ground materials: photographed PBR maps, painted lines, puddles, mirror image, lamp pools |
| `src/game/sky.js` | Day, sunset and night: sky picture, sun, haze and lamp strength |
| `src/game/post.js` | Bloom, sun shafts, colour grading, speed blur, and the mirror camera for wet roads |
| `src/game/sound.js` | Makes the recordings follow the engine model |
| `src/game/index.js` | Controls, cameras, lap clock |

## Before publishing

- **Site address:** build with `SITE_URL=https://iammjh.github.io/your-folder npm run build` (or put `SITE_URL` in `.env`). This adds the canonical address, the full link-preview image address and `sitemap.xml`; then submit the sitemap in Google Search Console. A folder in the address works too. In a folder, search engines ignore `robots.txt`, so submit the sitemap address by hand. Title, description and preview tags are at the top of `index.html`; the preview picture is `public/og.jpg`.
- **Model:** "Porsche GT3 RS" by Black Snow, listed as CC BY 4.0 at https://sketchfab.com/3d-models/porsche-gt3-rs-e738eae819c34d19a31dd066c45e0f3d. Names inside the file suggest it derives from another author's game mod, so the uploader may not have had the right to license it. Get permission or replace it before the site goes public.
- **Sound:** recordings by CARSMANIA, CC BY 3.0, from Wikimedia Commons: a 992 GT3 with a Fi Exhaust system and a 991 GT3 with an Armytrix system. Cut and joined. The credit in the Credits dialog must stay.
- **Skies and ground materials** (`public/env/`): Poly Haven, CC0. Skies: kloofendal_48d_partly_cloudy_puresky, qwantani_sunset_puresky, qwantani_moonrise_puresky. Ground: asphalt_track, leafy_grass, gravel_floor_02, concrete_floor_worn_001.
- **Porsche crest and wordmark** (`public/brand/crest.webp`, loading screen in `index.html`): crest cut from a photo by Greg Gjerdingen, CC BY 2.0 (credit in the Credits dialog must stay); wordmark from Wikimedia Commons, public domain as a drawing. Both are Porsche AG trademarks: showing them as the site's own logo needs Porsche's permission once the site is public.
- **Sticker:** the GT3 RS lettering is Porsche's design, and the shape was traced from a third-party picture. Check you may use both.

The internals are simplified. Unofficial and not affiliated with Porsche.
