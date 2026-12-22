# STREET LEGENDS

Gritty **3-on-3 arcade streetball** inspired by *NBA Street Vol. 2* — featuring **painted courts** (`Rucker Park`, `Venice Beach`, `Skyline Rooftop`), **illustrated 6-frame character sprite sheets**, shaded breakaway glass/steel hoops with animated chain & nylon nets, trick combos, alley-oops, Level 1 & Level 2 Gamebreakers, and a synthesized boom-bap Web Audio soundtrack.

**Live play (GitHub Pages):** https://codexjdub.github.io/street-legends/

## Courts

- **Rucker Park (Harlem, NY)** — Golden-hour weathered asphalt, crimson keys, fire escapes, water towers, and chain-link nets.
- **Venice Beach (Los Angeles, CA)** — Pacific dusk ocean horizon, palm trees, sand-gold concrete, turquoise keys, and nylon nets.
- **Skyline Rooftop (Downtown)** — Midnight rainstorm, glossy floodlight puddles, slate-navy skyscrapers, amber keys, and chain-link nets.

## Controls (Preset Switcher Built In!)

Default preset is **Classic Arcade (`ARROWS + ZXC`)**, with instant switching to **WASD + Mouse** or **WASD + QEF** on the Title screen, Pause menu, or the `CTRL` button in-game (saved in `localStorage`).

### Classic Arcade (Default)
| Action | Key |
| --- | --- |
| Move | `Arrow Keys` |
| Turbo | `Shift` or `A` |
| Pass (`Turbo + Pass` = Alley-Oop!) / Switch Defender | `Z` |
| Shoot-Dunk (Hold & Release; tap = Pump Fake) / Block-Rebound | `X` |
| Trick (Offense) / Steal-Shove (Defense) | `C` |
| Gamebreaker (Lv.1 at 100%, Lv.2 at 200%) | `S` (or `Z + X`) |

### Alternate Presets
- **WASD + Mouse:** `WASD` Move · `Shift` Turbo · `Left Click` / `Space` Shoot/Dunk/Block · `Right Click` Pass/Oop/Switch · `Q`/`E` Trick/Steal · `F` Gamebreaker.
- **Compact WASD:** `WASD` Move · `Shift` Turbo · `Space` Shoot/Dunk/Block · `E` Pass/Oop/Switch · `Q` Trick/Steal · `F` Gamebreaker.
- **Global:** `M` Mute · `H` Toggle Keys Bar · `Esc` / `P` Pause · Full Gamepad support.

## Development & Checks

```bash
npm install
npm run dev    # Local Vite server
npm test       # Unit tests for scoring, Gamebreaker, and shot rules
npm run build  # TypeScript check + production Vite bundle
```

## Automated Workflows

- **CI (`.github/workflows/ci.yml`)** — runs `npm ci`, `npm test`, and `npm run build` on every push and pull request.
- **Deploy (`.github/workflows/deploy.yml`)** — deploys `dist/` to GitHub Pages on pushes to `main`.
- **Release (`.github/workflows/release.yml`)** — zips `dist/` and creates a GitHub Release when pushing version tags (`v*`).

Repository: https://github.com/codexjdub/street-legends
