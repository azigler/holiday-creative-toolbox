# A little winter magic

Four tiny holiday worlds, built entirely from code. Each is a floating, faceted
three.js diorama with illuminated architecture, a custom message sign, and
animated weather. No accounts, API keys, remote assets, or paid services are used.

## Install

Use Node.js 20 or later and an `ffmpeg` executable with the `libx264` encoder on
PATH. Install the exact dependencies and the matching browser:

```sh
npm ci
npx playwright install chromium
# On a minimal Linux host, also install the browser's system dependencies:
npx playwright install-deps chromium
```

A Mac with hardware graphics is recommended for animation. Software WebGL works,
but full resolution and animation take longer. The renderer opens a local HTML
file in headless Chromium; it starts no web server and needs no network at runtime.

For an existing browser installation, set `CHROMIUM_PATH` to the browser or
headless-shell executable. This overrides automatic browser selection.

## Render

```sh
node render.mjs --scene cabin --out out/card
node render.mjs --scene lake --palette candy --weather aurora \
  --message "Warm wishes" --sparkle 70 --draft --out out/preview
node render.mjs --scene lighthouse --palette neon --weather fireworks \
  --message "Light up the season" --sparkle 90 --animate --out out/film
node render.mjs --list
```

The CLI prints absolute output paths, one per line. A successful render exits 0.
Invalid options exit 2 with one clear error line on stderr. Render or encoder
failures exit 1. Each output directory receives `options.json`, which echoes all
resolved options, including the output directory supplied to the CLI.

| Option      | Values                                                | Default          |
| ----------- | ----------------------------------------------------- | ---------------- |
| `--scene`   | `cabin`, `rooftop`, `lake`, `lighthouse`              | `cabin`          |
| `--palette` | `cozy`, `frosty`, `neon`, `candy`                     | `cozy`           |
| `--weather` | `snow`, `aurora`, `fireworks`, `clear`                | `snow`           |
| `--message` | Up to 40 Unicode characters                           | `Happy holidays` |
| `--sparkle` | Number from 0 to 100                                  | `40`             |
| `--animate` | Add MP4 and GIF                                       | Off              |
| `--draft`   | Fast preview; overrides animation                     | Off              |
| `--out`     | Output directory; existing named outputs are replaced | `out`            |

The in-scene sign scales its type and wraps long messages onto two lines. Fredoka covers Latin text;
other scripts use the browser's installed fallback fonts. Blank messages are
allowed. Sparkle controls tapered four-point glints, soft round bokeh, twinkle, and bloom strength. At zero,
the scene keeps its architectural lights and the selected weather.

`--list` returns an object with `scene`, `palette`, and `weather` maps. Each map
pairs the exact CLI enum with a human-readable title. It runs without opening a
browser, so it is suitable for building an elicitation form.

## Outputs

- `still.png`: 1600 by 900, or 480 by 270 with `--draft`.
- `loop.mp4`: six seconds, 1280 by 720, 30 fps, H.264, yuv420p, faststart.
- `loop.gif`: six seconds, 640 by 360, 12 fps, 96 colors, infinite loop.
- `options.json`: resolved options. Draft mode resolves `animate` to `false`.

GIF uses a shared palette and ordered dithering to keep the file below 8 MB.
MP4 and GIF have no audio. Their names are fixed; use separate output directories
for separate cards. The animation includes matching visual endpoints. The camera
moves around a small smooth ellipse, and every shader and particle clock repeats
at six seconds. The first and last frame depict the same instant.

## Inside the scene

`scene.html` loads only local modules and the bundled OFL font. `scene.mjs`
constructs all meshes, textures, snow particles, stars, aurora shader curtains,
and large firework trails with coloured light on the island. A full moon has a
soft halo; every message sign has palette-coloured marquee bulbs. A fixed integer PRNG controls all random choices.
Playwright drives a deterministic clock; rendering never depends on wall time.
The same options repeat the same scene and motion. GPU rasterization can produce
small rounding differences between launches or graphics drivers.

Standard materials provide roughness, metallic ice/water, and emissive surfaces.
The postprocessing chain uses depth-based BokehPass, UnrealBloomPass, an optical
edge blur, vignette, subtle fixed film grain, and ACES output tone mapping.
Draft previews combine glow, soft sprites, and edge blur in one fast pass.
`render.mjs` reads the canvas directly for the still, steps 180 animation frames, streams JPEG frames
into ffmpeg, and builds the GIF from the encoded MP4. Frames are streamed rather
than stored as temporary images. No model, generated image service, or asset
library is involved.

## Gallery

`samples/contact-drafts.png` compares all sixteen scene and weather combinations,
with all four palettes represented. The four `samples/*-still.png` files show the
full resolution finish. All sample artwork was generated by this code.

## License and credits

Original source and sample artwork: MIT, copyright 2026 the authors. See `LICENSE`.
Fredoka by The Fredoka Project Authors is bundled unchanged under SIL Open Font
License 1.1; see `fonts/OFL.txt` and https://github.com/hafontia/Fredoka-One .
three.js (MIT): https://github.com/mrdoob/three.js .
Playwright (Apache-2.0): https://github.com/microsoft/playwright .
Those dependencies retain their own licenses in `node_modules` when installed.
FFmpeg is an external tool; its license depends on the installed build. It is not
bundled. There are no third-party images, models, sound files, or video assets.
