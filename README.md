# Aurora Sheet — curling under the northern lights

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/ciqqqs-stack/makefun-dec29-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/ciqqqs-stack/makefun-dec29-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A complete curling match on a frozen lake under the aurora. You skip **Aurora**
(teal); **Ember** (orange) is an AI skip that searches the real shot space —
aim × weight × curl, simulated with the game's own physics — and calls guards,
draws and takeouts, with human execution error so no two ends play the same.

## How to play

- **Aim** with the mouse (A / D fine-tune). **Q / E** choose curl direction.
- **Hold** mouse or Space to charge the weight, **release** to deliver. The
  dotted line is the true simulated path at that weight, and the meter is
  ticked at curling's named weights: GUARD, DRAW, TAKEOUT.
- **Sweep** while your stone slides (hold Space / mouse, or wiggle the mouse):
  brushing cuts friction and straightens the curl, and leaves a polished
  brush trail on the ice. Ember's sweepers work their own stones too.
- **Match:** 4 ends, 6 stones a side per end, alternating throws. Closest
  stone to the button wins the end and scores one per stone nearer than the
  opponent's best. The hammer (last stone) passes to the team that did not
  score; a blank end keeps it. Tied after four ends? Extra end, next score wins.
- A stone that stops short of the hog line untouched is removed; stones across
  a sideline or through the house are out of play.
- P pause · H help · M mute · R new match.

## What's inside

- Believable stone physics: friction, late curl that grows as the stone slows,
  elastic stone-on-stone collisions with momentum, takeouts that roll out,
  draws that bend around guards (`game/src/physics.js`).
- An AI skip that evaluates ~230 candidate deliveries per stone against the
  actual house (`game/src/ai.js`), plus shot calls ("Ember calls the takeout!").
- Generated aurora backdrop art, pre-rendered pebbled ice with scratches and
  sheen, granite stones with rotating handles, house-zoom inset, club-style
  ends scoreboard, brush trail and frost particles (`game/src/render.js`).
- All sound synthesized with WebAudio — aurora pad loop, granite rumble that
  tracks stone speed, collision clacks, brush swish, scoring chime
  (`game/src/audio.js`). No audio files, no network, no libraries.

## Run

```bash
node serve.ts        # then open http://localhost:8080
node test.mjs        # headless physics / scoring / AI-vs-AI match checks
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

Screenshot scenes: `?shot=start|play|sweep|end&seed=1` (see `shots.json`).

## License

MIT — see [LICENSE](LICENSE).
