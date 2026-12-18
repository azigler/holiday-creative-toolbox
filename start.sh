#!/usr/bin/env bash
# Start every server on loopback, then the gateway. Stop with ./stop.sh.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p logs out run
export CARD_OUT_DIR=out   # relative to this folder
start() {  # name, command...
  local name=$1; shift
  nohup "$@" > "logs/$name.log" 2>&1 &
  echo $! > "run/$name.pid"
}
start pick_palette  .venv/bin/python servers/pick_palette.py 26101
start palette_card  .venv/bin/python servers/palette_card.py 26102
start spend_gate    .venv/bin/python servers/spend_gate.py 26103
start form_probe   .venv/bin/python servers/form_probe.py 26105
start holiday_card .venv/bin/python servers/holiday_card.py 26106
start ts_demo       node servers/ts/server.mjs 26104
sleep 2
start gateway       ./bin/agentgateway -f "${GATEWAY_CONFIG:-gateway.yaml}"
echo "gateway: http://127.0.0.1:26001/mcp   admin UI: http://127.0.0.1:26000/ui"
