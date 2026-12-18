#!/usr/bin/env bash
# See the card in your terminal. Run this in a second pane next to goose.
# It shows the newest picture the card builder wrote: the current draft (a loop when animate is yes), or the kept card.
# chafa picks the best way your terminal can draw: kitty graphics (kitty, Ghostty, WezTerm), iTerm2 images,
# sixel, or plain colored characters. Install it with `brew install chafa`. Inside kitty, a gif plays with
# `kitten icat` (it comes with kitty) because kitty animates it natively.
# Extra arguments go to chafa. Over ssh chafa cannot see your terminal, so say it: ./show.sh -f kitty
cd "$(dirname "$0")" || exit 1
last=""; seen=""
while sleep 0.5; do
  files=()
  for f in drafts/latest.png drafts/latest.gif out/*/loop.gif out/*/still.png; do [ -f "$f" ] && files+=("$f"); done
  [ ${#files[@]} -gt 0 ] || continue
  newest=$(ls -t "${files[@]}" | head -1)
  mtime=$(stat -c %Y "$newest" 2>/dev/null || stat -f %m "$newest")   # Linux, then macOS
  [ $(($(date +%s) - mtime)) -lt 2 ] && continue   # still being written (a loop.gif grows for about a second)
  [ "$newest $mtime" = "$seen" ] && continue
  seen="$newest $mtime"
  stamp="$newest $(cksum < "$newest")"   # the card builder copies the same draft again on each question round
  [ "$stamp" = "$last" ] && continue
  last=$stamp
  clear
  echo "$newest"
  if [ -n "$KITTY_WINDOW_ID" ] && [ "${newest%.gif}" != "$newest" ]; then
    kitten icat "$newest"                    # kitty animates a gif by itself (a pane narrower than the gif is slow)
  else
    seconds=(); case $newest in *.gif) seconds=(--duration 12);; esac      # chafa plays a gif for 12 seconds
    chafa "$@" "${seconds[@]}" --size "$(tput cols)x$(($(tput lines) - 3))" "$newest"
  fi
done
