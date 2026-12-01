![make.fun](https://make.fun/badge/best-gardening-game-20261201-2200.svg)
![reward](https://make.fun/badge/best-gardening-game-20261201-2200/ayangg88/sunpetal-garden-game/reward.svg)

# 🌻 Sunpetal Garden

A cozy, complete gardening game for the [make.fun](https://make.fun/c/best-gardening-game-20261201-2200) bounty **"Make the best gardening game"**. Plant seeds in twelve beds, keep the soil wet with your watering can, harvest ripe crops, fill market orders, and grow your purse from 48 coins to 300 across a full year of four seasons.

Play it: open `game/index.html` in a desktop browser — no build step, no network requests, everything is local.

## How to play

- **Plant** — click a seed in the Seed Pouch (left panel), then click an empty bed. Each crop ripens on its own schedule: Sunpetal 3 days, Star Carrot 4, Moonberry 5, Dew Melon 6, Ember Pumpkin 7.
- **Water** — the watering can (key `1`) is your best friend. Wet soil grows crops fast; thirsty soil barely grows at all. Water carries between days, so a good soaking lasts. Refill the can at the pond.
- **Harvest** — pick crops with the basket (key `3`) when they flash **RIPE!**. Harvests wear the soil out; clearing a bed with the shovel (key `4`) restores a little fertility.
- **Sell & orders** — sell your harvest at the market stall (`S`), or fill the three market orders on the right for bonus coins.
- **Seasons** — the calendar at the top tracks all 112 days. Each crop loves one season and grows 1.5× faster in it; Winter slows everything down. Rainy days soak every bed for free.
- **Win** — reach 300 coins by Day 112 to earn a golden year.

Keyboard: `1` can · `2` seeds · `3` basket · `4` shovel · `Space` end day · `B` shop · `S` sell all · `R` play again.

## What's in the garden

- 12 beds with crops at five growth stages — seed, sprout, growing, blooming, ripe — each crop drawn its own way: golden Sunpetals, glowing Moonberries, fat Ember Pumpkins.
- A watering can always in hand, with a water gauge; soil moisture bars and thirst warnings on every bed.
- Seed pouch and harvest basket inventories with prices and sell values, plus a seed shop.
- A season calendar (Spring → Summer → Autumn → Winter, 28 days each), weather, and market orders that refresh every season.
- Tiny synthesized sound effects (WebAudio, no files) and a day/night rhythm with rain.

## Files

- `game/index.html` — opens the game.
- `game/game.js` — the whole game: state, rules, drawing, input. No libraries, no network.
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with `buildDossier`.
- `vendor/makefun-game.ts` — the kit's library, unchanged.
- `screenshots/` — real renders of the game's own code in a headless browser.

## Run it locally

```sh
node serve.ts   # serves game/ on http://localhost:8080
```

Or just open `game/index.html` directly. To hand the entry in:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Referral

Made with make.fun — referral code `ye9vf8mj`.
