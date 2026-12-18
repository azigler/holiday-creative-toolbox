#!/usr/bin/env bash
# See the card in your terminal. Run this in a second pane next to goose.
# It shows the newest picture the card builder wrote (the current draft, or the kept card's loop).
# chafa picks the best way your terminal can draw: kitty graphics (kitty, Ghostty, WezTerm), iTerm2 images,
# sixel, or plain colored characters. Install it with `brew install chafa`. Inside kitty, a gif plays with
# `kitten icat` (it comes with kitty) because kitty animates it natively.
# Extra arguments go to chafa. Over ssh chafa cannot see your terminal, so say it: ./show.sh -f kitty
cd "$(dirname "$0")" || exit 1
last=""
while sleep 0.5; do
  files=()
  for f in drafts/latest.png out/*/loop.gif out/*/still.png; do [ -f "$f" ] && files+=("$f"); done
  [ ${#files[@]} -gt 0 ] || continue
  newest=$(ls -t "${files[@]}" | head -1)
  stamp="$newest $(stat -f %m "$newest" 2>/dev/null || stat -c %Y "$newest")"   # macOS, then Linux
  [ "$stamp" = "$last" ] && continue
  last=$stamp
  clear
  echo "$newest"
  if [ -n "$KITTY_WINDOW_ID" ] && [ "${newest%.gif}" != "$newest" ]; then
    kitten icat "$newest"                    # kitty animates a gif by itself, smoothly
  else
    seconds=(); case $newest in *.gif) seconds=(--duration 12);; esac      # chafa plays a gif for 12 seconds
    chafa "$@" "${seconds[@]}" --size "$(tput cols)x$(($(tput lines) - 3))" "$newest"
  fi
done
