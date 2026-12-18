# Holiday creative toolbox: creative MCP servers behind one agentgateway, and they ask before they act

One goose session. One gateway endpoint. Servers that stop and ask you (pick a palette, keep or
redo, spend credits or cancel) through MCP elicitation.

Run on macOS (Apple silicon) on 2026-12-17. Everything is free, local, and bound to `127.0.0.1`.

The walkthrough that goes with this repo: https://www.andrewzigler.com/feed/holiday-break-creative-toolbox-mcp-elicitation/

## Pinned versions

| Piece | Version | Source |
|---|---|---|
| goose CLI (the MCP client) | 1.63.0 | https://github.com/aaif-goose/goose/releases/tag/v1.63.0 |
| agentgateway | 1.8.1 | https://github.com/agentgateway/agentgateway/releases/tag/v1.8.1 |
| Python | 3.12 (must run as `python3.12`) | |
| Node.js + npm | any current LTS or newer; run used 26.15.0 (only for the two TypeScript pieces and `npm install`) | https://nodejs.org |
| `mcp` Python SDK | 2.3.0 (`pillow` 13.0.0) | `requirements.txt` |
| earshot (sound effects from words, MIT) | 1.0.0, commit `7a7f7c5c70d4a763a1eca4b3666af7c77e313f97` | https://github.com/Leonxlnx/earshot |
| chrome-devtools-mcp (gotcha config only, Apache-2.0) | 1.16.0 | https://github.com/ChromeDevTools/chrome-devtools-mcp |
| TypeScript MCP SDK (gotcha server) | 1.32.2 (`zod` 4.6.7) | `servers/ts/package.json` |
| Model | any local Ollama model that calls tools; run used `qwen3:8b` (Ollama 0.40.23) | https://ollama.com |

goose documents elicitation here: `documentation/docs/guides/mcp-elicitation.md` in the goose repo
(CLI: a prompt in the terminal, Ctrl+C cancels, 5 minute timeout). The CLI code path is
`crates/goose-cli/src/session/elicitation.rs`. Elicitation only works in an interactive
`goose session`, not `goose run` (non-interactive mode cancels the request).

## 1. Install

```bash
git clone https://github.com/azigler/holiday-creative-toolbox
cd holiday-creative-toolbox

# Our servers (Python 3.12)
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt

# earshot, in its own venv (pulls mcp 2.3.0)
python3.12 -m venv .venv-earshot
.venv-earshot/bin/pip install "earshot[mcp] @ git+https://github.com/Leonxlnx/earshot@7a7f7c5c70d4a763a1eca4b3666af7c77e313f97"

# The two TypeScript pieces (only the gotcha configs use them)
(cd servers/ts && npm install)
(cd servers/chrome && npm install)

# agentgateway 1.8.1 (pick your platform; this is Apple silicon)
mkdir -p bin
curl -sL -o bin/agentgateway https://github.com/agentgateway/agentgateway/releases/download/v1.8.1/agentgateway-darwin-arm64
curl -sL https://github.com/agentgateway/agentgateway/releases/download/v1.8.1/agentgateway-darwin-arm64.sha256
shasum -a 256 bin/agentgateway     # the hash (first column) must equal the hash printed above; the file names differ
chmod +x bin/agentgateway
bin/agentgateway --version         # "version": "1.8.1"

# goose 1.63.0
curl -sL -O https://github.com/aaif-goose/goose/releases/download/v1.63.0/goose-aarch64-apple-darwin.tar.bz2
tar xjf goose-aarch64-apple-darwin.tar.bz2 && mv goose bin/goose
bin/goose --version                # 1.63.0
```

### Install the renderer (only the v2 card builder needs it)

`renderer/` is a small three.js scene renderer (MIT; the Fredoka font is under the SIL Open Font
License, see `renderer/fonts/OFL.txt`). It needs Node.js 20 or later and an `ffmpeg` with `libx264` on `PATH`.

```bash
cd renderer
npm ci
npx playwright install chromium
node render.mjs --list            # prints the scene, palette and weather choices as JSON; no browser needed
cd ..
```

If `npx playwright install chromium` does not finish (in our run it stalled while unpacking the
download; stop it after about 5 minutes), point the renderer at any Chromium you already have.
`CHROMIUM_PATH` overrides the browser choice. Without it, the renderer picks the half-unpacked
download and fails with a `dlopen ... (no such file)` error. Export it in the shell that runs
`./start.sh`, because the server starts the renderer:

```bash
export CHROMIUM_PATH="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
```

Warm earshot once. Its first start after install can take longer than the gateway's 10 second
upstream timeout, and then the first client call fails with a 504.

```bash
mkdir -p out && .venv-earshot/bin/earshot make "a soft chime" -o out/warmup.wav
```

## 2. Start the servers and the gateway

```bash
./start.sh
```

This starts the Python servers on loopback (`pick_palette` on 26101, `palette_card` on 26102,
`spend_gate` on 26103, `form_probe` on 26105, the v2 card builder `holiday_card` on 26106), the
TypeScript demo server on 26104, and the gateway (`gateway.yaml`, which lists five targets and 24 tools).
Logs go to `logs/`, pids to `run/`.

- MCP endpoint: `http://127.0.0.1:26001/mcp`
- Admin UI: `http://127.0.0.1:26000/ui` (Servers page lists the targets).
  The Tool Playground page needs the gateway's CORS policy. Its "Apply CORS" button writes
  that policy into the config file you started the gateway with.

The gateway prefixes each tool with its target name: `demo_pick_palette`, `cards_make_card`,
`spend_make_3d_model`, `earshot_make`, and so on. On first start agentgateway also writes a
generated `session.key` into the config file. Do not commit that key.

## 3. Point goose at the gateway

Merge `goose-config.yaml` into your goose config (`~/.config/goose/config.yaml`). If you have no
config yet, copy it there: `mkdir -p ~/.config/goose && cp goose-config.yaml ~/.config/goose/config.yaml`.
It sets the Ollama provider and adds the gateway as a `streamable_http` extension named `toolbox`.
It also turns goose telemetry off (`GOOSE_TELEMETRY_ENABLED: false`). Check that line before you
start goose, and answer no to any telemetry prompt. Ollama must be running with the model pulled
(`ollama pull qwen3:8b`). goose reaches Ollama at `http://localhost:11434`; if yours listens
elsewhere, `export OLLAMA_HOST=http://host:port` before `bin/goose session`.
Optional: a small model picks tools better when goose has few other tools. To turn off a built-in
extension, add an entry with `type: platform` and `enabled: false` under `extensions:` (for
example `developer`).

## 4. Run it

```bash
bin/goose session
```

Small local models drift, so name the tool in the prompt.

**Ask once (`pick_palette`).** Prompt: `Call demo_pick_palette and tell me which palette I chose.`
goose shows `Choose a palette` with cozy / frosty / neon. Arrow to one and press Enter. The
tool returns `palette chosen: frosty`.

**Ask before it writes (`make_card`).** Prompt:
`Call cards_make_card with prompt="Happy Holidays from the Hearth".`

1. goose shows `Pick a palette for your card`. Choose `frosty`.
2. goose shows `Card drawn in frosty (11038 bytes). Save it?` with keep / redo / cancel.
   `out/` has no `card-*.png` yet (it holds `warmup.wav` from the install step). Nothing is written yet.
3. Choose `keep`. The tool returns `Saved out/card-frosty.png`.

To try the redo path, choose `redo` at step 2. The tool returns
`Not saved. Call make_card again to pick a different palette.` and writes nothing. Ask again
(`Call cards_make_card again with prompt="Happy Holidays from the Hearth".`), pick another
palette, and choose `keep`. A small model may call `demo_pick_palette` instead. Press Ctrl+C at that
prompt and name the tool again (`captures/c2-goose-redo.png`).

**Ask before it spends (`make_3d_model`).** Prompt:
`Call spend_make_3d_model with prompt="a low-poly gingerbread house".`
goose shows `This makes 1 model, about 30 credits. Go?`. Choose `cancel`. The tool returns
`cancelled, nothing spent`. This server never calls a paid API. Plug your own provider in at the
marked line in `servers/spend_gate.py`.

**A server with no questions (earshot).** Prompt:
`Call earshot_make with want="a soft sleigh bell chime" and out="/absolute/path/to/holiday-creative-toolbox/out/bells.wav".`
(Replace `/absolute/path/to/toolbox` with the output of `pwd` in the toolbox folder.)
earshot writes the file (`bell/bike`, 1.71 s, stereo, 48 kHz). It says it did not understand
"sleigh" and names the closest design. earshot wants an absolute path.

`captures/` holds the screenshots and the text of each real run.

## 5. The gotchas

### One legacy server downgrades the whole gateway session

goose 1.63.0 first sends `server/discover` (the modern, stateless MCP protocol). In modern mode
a Python SDK 2.x server asks through the "input required" round trip (`Resolve` and `Elicit`),
and goose shows the prompt. When ANY target behind the gateway is a legacy server, the gateway
answers `server/discover` with `-32601`, and goose falls back to `initialize`. In that mode the
gateway sets the client's elicitation capability to none for every target. Source:
`crates/agentgateway/src/mcp/session.rs:961` in agentgateway.

Reproduce with the TypeScript SDK server (it asks with `elicitInput`, which checks the capability):

```bash
./stop.sh && GATEWAY_CONFIG=gateway-with-ts.yaml ./start.sh
bin/goose session
# Call tsdemo_pick_palette_ts and tell me exactly what it returned.
#   -> elicitInput threw: Client does not support form elicitation.
#   (A small model sometimes declines to call this tool. Ask again, or go on to the next call.)
# Call cards_make_card with prompt="Happy Holidays from the Hearth".
#   -> -32021: Client did not declare the form elicitation capability required by resolver ...
```

The second call is the sting: our Python server was fine, but the TypeScript server in the
same gateway took its elicitation away. `gateway-with-chrome.yaml` shows the same effect with
chrome-devtools-mcp (a TypeScript server): `server/discover` returns `-32601` once it is a target.
chrome-devtools-mcp itself works through the gateway. In the run, a legacy client called
`chrome_new_page` and `chrome_take_screenshot` and got a real screenshot (`captures/h-chrome-mcp-screenshot.png`).

Fixes: keep asking servers and legacy servers behind separate gateways (or separate goose
extensions), or wait for the legacy servers to move to a modern SDK.

### The SDK versions matter

- `mcp` 1.x `ctx.elicit` cannot express an enum. It rejects `Literal` fields
  ("must be a primitive type"). Use `mcp` 2.x.
- `mcp` 2.x `ctx.elicit` (mid-call) fails with a modern client:
  `-32600: Cannot send 'elicitation/create': this transport context has no back-channel`.
  Use `Resolve(...)` and `Elicit(...)` as in `servers/*.py`. The SDK picks the right wire form.
- Run asking servers as long-lived HTTP servers, not as gateway `stdio` targets. The modern
  round trip carries signed state. A `stdio` target starts a new process per request, and the
  second request fails with `requestState rejected on tools/call: unknown key`.

### Smaller notes

- Elicitation in goose needs `goose session`. `goose run` cancels the request.
- Ctrl+C at a goose prompt cancels the request: `Information request cancelled.`
- agentgateway 1.4.1 cannot return elicitation answers. Use 1.8.1.
- chrome-devtools-mcp sends usage statistics and CrUX lookups by default. `gateway-with-chrome.yaml`
  turns both off. It starts its own browser; add `--executablePath` if you have no Chrome installed.
- Small models sometimes call the wrong tool (`demo_pick_palette` instead of `cards_make_card`).
  Name the tool in the prompt.

### What goose does with a richer form (form_probe)

`GATEWAY_CONFIG=gateway-with-probe.yaml ./start.sh`, then in `bin/goose session`:
`Call probe_design.` (scene, palette, message, sparkle, animate, then keep/tweak/cancel),
`Call probe_more.` (legacy enum, number, email, date) and `Call probe_multi.` (multi-select).
Run on goose 1.63.0 through agentgateway 1.8.1. `captures/form-probe-*.png` show each one.

| Field / behaviour | goose shows | enforced by |
|---|---|---|
| One-field form with an enum (`palette_card`) | a pick list (arrow keys) | goose (only listed values) |
| Same enum as one field of a multi-field form | a text prompt with `Options: cozy, frosty, neon` | nobody in goose: `purple` is accepted; the server's schema check rejects it |
| Titled enum (`oneOf` const/title) | a text prompt, no options, no titles | nobody: the server gets exactly what you typed |
| Legacy enum + `enumNames` | text prompt, `Options:` lists the values, not the names | nobody |
| String `maxLength` 40 | text prompt, no limit shown; 61 characters accepted | server schema check: the whole call fails, no re-ask |
| Integer `minimum`/`maximum`/`default` | text prompt with `[60]`; empty answer takes the default; 150 accepted | server schema check (150 fails the call). Goose or the server fills the default; not told apart |
| Boolean with default | Yes / No pick list, default highlighted | goose (two values) |
| Number (tried with its default only), `format: email`, `format: date` | text prompts; `not-an-email` and `next tuesday` accepted | nobody: the server received both strings |
| Array (multi-select) | text prompt; goose sends the typed text as a string | server schema check fails every time: unusable in the CLI |
| Chained second ask | a second prompt after the form is accepted | server (the second resolver runs only on accept) |
| Accept | the server receives `{"action": "accept", "data": {...}}` | - |
| Ctrl+C (cancel) | `Information request cancelled.` and the turn ends | goose: the server receives no further request, so no `cancel` arrives |
| Decline | no key for it in the CLI (Esc types a character) | - |

When a schema check fails, the model sees `Resolver '...' received an accepted elicitation whose
content does not match the requested schema`, with no field name. If you need limits, validate in
the tool body and ask again; goose will not stop a bad value.

## 6. Stop

```bash
./stop.sh
```

## 7. The v2 card builder (`holiday_make_holiday_card`)

`servers/holiday_card.py` is a card maker that holds a conversation. It is the `holiday` target in
`gateway.yaml` (port 26106), so the tool is `holiday_make_holiday_card`. The renderer draws a lit
three.js scene (cabin, rooftop, lake or lighthouse). Everything runs on your machine.

Steps we ran (goose 1.63.0, agentgateway 1.8.1, qwen3:8b, `nice -n 19` on every process):

```bash
export CHROMIUM_PATH=...           # only if the Playwright download did not work (section 1)
./start.sh
GOOSE_PATH_ROOT=... bin/goose session    # config from goose-config.yaml (telemetry off)
# Call holiday_make_holiday_card with no arguments.
```

goose then asks, in this order:

1. Three pick lists, one question each, in one round: scene, palette, weather. goose shows the
   **titles** from the renderer's `--list` (`Lighthouse cove`, `Neon magenta and cyan`, `Looping fireworks`)
   and the server gets the short values (`lighthouse`, `neon`, `fireworks`). A one-field form shows titles.
   `captures/v2-1-pick-lists.png`.
2. One form: `message` (text), `sparkle` (number, default 40), `animate` (Yes/No). Enter a 53 character
   message and sparkle 150. goose accepts both. The server checks, and asks the form again with a hint that
   names each field and its limit: `Message is 53 characters; the sign fits 40. Sparkle is 150; it must be 0 to 100. Try again.`
   Then enter `Light up the season`, `90`, Yes. The form starts blank again, and `animate` highlights No
   again, so press Up before Enter. `captures/v2-2-form-reask.png`.
3. A draft (480x270, in `drafts/`; with animate yes, the full still and its loop), then `Keep, tweak or cancel?`. The question says what was drawn and where the
   preview is. `captures/v2-3a-draft1.png`.
4. Choose `tweak`: goose asks which option (a pick list of the six), then asks only that one. We changed
   weather to `aurora` (new draft, `captures/v2-3b-tweak-aurora.png`), tweaked it back to `fireworks`, and
   got the third and last draft, which offers only keep or cancel (`captures/v2-3c-tweak-back.png`).
5. Choose `keep`: the full render goes to `out/lighthouse-neon-fireworks/` (`still.png` 1600x900, and
   `loop.mp4`, `loop.gif` because animate was yes). `captures/v2-4-keep-final.png`, files in `captures/v2-final/`.
6. Ctrl+C on any question: `Information request cancelled.`, and the server writes nothing
   (`captures/v2-5-cancel.png`, `captures/v2-5-nothing-written.png`).

### See the card in your terminal (a second pane)

goose 1.63.0 cannot draw the picture itself. The question only has the path (`Preview: drafts/5a9959/still.png`).
We tested both ways to put an image in goose's own output, and both fail (reasons below). So the card goes
in a **second pane** next to goose. The card builder copies each draft to `drafts/latest.png`, and `show.sh`
draws the newest picture there with [chafa](https://hpjansson.org/chafa/). It runs in your terminal; nothing is uploaded.

```bash
brew install chafa          # free, open source. Terminal needs an image protocol: kitty, Ghostty, WezTerm or iTerm2
```

1. Split your terminal into two panes with the terminal's own split (we did not try tmux; it needs extra setup to pass images).
2. Left pane: start goose as in step 7 and call the tool.
3. Right pane: `cd` to this folder and run `./show.sh`.

Every new draft shows in the right pane a few seconds after you answer (the render takes about 1 second;
`show.sh` waits until a file has not changed for 2 seconds, so it never draws a half-written one).
With animate yes, the draft moves: the card builder renders the draft with its loop and copies the loop to
`drafts/latest.gif`, and `show.sh` plays it. That draft takes longer (about 4.6 seconds on our Mac).
Give the right pane at least 640 pixels of width (the loop is 640x360). In a narrower pane, `kitten icat` first
shrinks every frame: that took 35 seconds on our Mac (5 seconds unshrunk), and `show.sh` waits for it.
After `keep`, the pane plays `loop.gif`. Inside kitty, `show.sh` uses `kitten icat` for that, because kitty
animates a gif by itself. Elsewhere chafa plays it for 12 seconds. Captures: `captures/v2-6-terminal-render.png`
(draft next to `Keep, tweak or cancel?`), `captures/v2-6b-terminal-tweak.png` (a tweak redraws it),
`captures/v2-6c-terminal-loop.png` and `captures/v2-6-terminal-loop.mp4` (the kept loop playing).
How we made them: `captures/text/v2-6-terminal-render.txt`.

How we captured it: goose, the card builder and chafa ran on a Mac. The picture shows kitty 0.51.1 on a Linux
machine, logged in over ssh to that Mac (the Mac's own screen could not be captured). Over ssh chafa cannot see
your terminal, so we forced `-f kitty` (`./show.sh -f kitty`). On your own Mac chafa picks the format itself.
What we did not test: Ghostty, WezTerm, iTerm2, and chafa's fallback to coloured characters in a terminal with
no image protocol.

Why not inside goose's output (goose 1.63.0, `crates/goose-cli/src/session/`):

- **An image escape sequence in the question is stripped.** `elicitation.rs` passes the question through
  `sanitize_prompt_line`, which calls `sanitize_terminal_output` in `output.rs`: it strips escape sequences with
  `anstream::adapter::strip_str` and drops every other control character. We sent a kitty graphics sequence and an
  iTerm2 `OSC 1337` image in a question. goose printed only the plain words around them, and the raw bytes
  held no escape byte and no image data.
- **An image in a tool result is not drawn.** `render_tool_response` prints text blocks only. A tool returned an
  image block and the CLI printed nothing for it (`qwen3:8b`, a text model, then said it could not display it).
  Source only, not run: an image in the model's own reply prints as `Image: [data: ..., type: ...]`, the raw base64.

How it works, and what it taught us about elicitation:

- **A loop is a chain.** A `Resolve` function asks one question and the SDK records the answer. So the
  "ask again" loop is a fixed-length chain of resolvers, built by a `for` loop. See the top of `holiday_card.py`.
- **Cap: nine rounds.** An MCP client stops a tool call after 10 rounds of questions. goose 1.63.0 shows
  `-32603: input_required did not complete within 10 MRTR rounds` after you answer the tenth question
  (the Rust SDK, rmcp 3.9.0, has `DEFAULT_MRTR_MAX_ROUNDS = 10`; the Python client has the same default).
  The chain is built so a call never needs more than nine. That is why there are three drafts.
- **Independent questions share one round.** The three pick lists and the form do not depend on each other,
  so they go out together and cost one round. goose asks them one after another, in the **sorted order of the
  resolver names**, so the functions are called `ask_1_scene`, `ask_2_palette` and so on.
- **Titles show in a one-field form** and the value the server gets is the short `const`. In a multi-field form
  goose shows no titles (section 5).
- **Limits live in the server.** goose does not enforce `maxLength` or `minimum`/`maximum`, and a schema the
  client breaks fails the whole call with no field named. So the schema is loose and the server re-asks with a hint.
- **Accept, decline, cancel.** Every question handles all three with one line (`captures/text/v2-decline-cancel-and-limits.txt`,
  a scripted client: the goose CLI has no key for decline).
- **The gateway gives an upstream call 10 seconds.** A call that takes 13 seconds fails at `10.0s`. You can raise it per
  target with `policies: {http: {requestTimeout: 240s}}` under `mcp.targets[]`
  (agentgateway `schema/config.md`, `<BackendPolicies>.http.requestTimeout`). We proved the knob both ways
  (5 seconds fails at 5.0 s, 60 seconds passes): `captures/text/v2-gateway-timeout-test.txt`. On this machine a draft takes about 1 s,
  a still 1.3 s and the 6 second loop 4.5 s, so it also fits in 10 seconds. A machine without a GPU can take over
  three minutes for the loop, hence 240 s. Keep it under goose's extension `timeout` (300 in `goose-config.yaml`).

## What is where

```
servers/pick_palette.py   the smallest asking tool (one question)
servers/palette_card.py   palette question, draw, keep/redo/cancel question, then write
servers/spend_gate.py     stand-in for a paid call; asks go/cancel first; never pays
servers/holiday_card.py   the v2 card builder: pick lists, form with re-ask, drafts, tweak loop, keep
show.sh                   second-pane viewer: draws the newest draft (a loop with animate yes) or the kept loop
servers/form_probe.py     one rich form (every field type), to see what goose does with it
renderer/                 the three.js scene renderer the v2 card builder calls (MIT, OFL font)
servers/ts/               TypeScript elicitInput server (the gotcha)
servers/chrome/           pins chrome-devtools-mcp (the second gotcha config)
gateway.yaml              the main config: demo, cards, spend, earshot
gateway-with-probe.yaml   main config + form_probe
gateway-with-ts.yaml      main config + the TypeScript server
gateway-with-chrome.yaml  main config + chrome-devtools-mcp
goose-config.yaml         goose provider + extension snippet
start.sh / stop.sh        start and stop everything by pid file (stop.sh stops every pid file, so it needed no change)
captures/                 real screenshots, outputs and run text
```
