#!/usr/bin/env bash
# Stop only the processes start.sh started (by pid file).
cd "$(dirname "$0")"
for f in run/*.pid; do kill "$(cat "$f")" 2>/dev/null && echo "stopped $(basename "$f" .pid)"; rm -f "$f"; done
