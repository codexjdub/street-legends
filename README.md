# STREET LEGENDS

Comic Ink (Spider-Verse Vector 2D) **3-on-3 arcade streetball** inspired by *NBA Street Vol. 2* — rendered live on HTML5 Canvas 2D with procedural Ben-Day halftones, breakaway rims, alley-oops, trick combos, Level 1 & Level 2 Gamebreakers, and a synthesized boom-bap Web Audio soundtrack.

**Live play (GitHub Pages):** https://codexjdub.github.io/street-legends/

## Courts

- **Rucker Park (Harlem, NY)** — Golden-hour halftone sunset, brownstones, rooftop water towers, and chain-link cage.
- **Venice Beach (Los Angeles, CA)** — Pacific dusk ocean waves, swaying palms, boardwalk crowd, sand-gold & teal asphalt.
- **Skyline Rooftop (Downtown)** — Midnight rainstorm, slate-navy skyscraper skyline, glossy puddle reflections, and floodlights.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Move | `WASD` / `Arrow Keys` | Left Stick |
| Turbo | `Shift` | `RT` / `R2` |
| Trick (Offense) / Steal-Shove (Defense) | `J` or `Q` | `B` / `Circle` |
| Shoot-Dunk (Hold & Release; tap = Pump Fake) / Block-Rebound | `Space` or `K` | `X` / `Square` |
| Pass (`Turbo + Pass` = Alley-Oop!) / Switch Defender | `L` or `E` | `A` / `Cross` |
| Activate Gamebreaker (Lv.1 at 100%, Lv.2 at 200%) | `G` or `Enter` | `Y` / `Triangle` |
| Mute / Unmute Audio | `M` | — |
| Toggle Controls Legend | `H` | — |
| Pause / Resume | `Esc` or `P` | `Start` |

## Development

```bash
npm install
npm run dev
```

## Checks & Build

```bash
npm test       # Unit tests for scoring, Gamebreaker, and shot rules
npm run build  # TypeScript check + production Vite bundle
```

## Automated Workflows

- **CI (`.github/workflows/ci.yml`)** — runs `npm ci`, `npm test`, and `npm run build` on every push and pull request.
- **Deploy (`.github/workflows/deploy.yml`)** — deploys `dist/` to GitHub Pages on pushes to `main`.
- **Release (`.github/workflows/release.yml`)** — zips `dist/` and creates a GitHub Release when pushing version tags (`v*`).

Repository: https://github.com/codexjdub/street-legends
