# STREET LEGENDS v3.0

Full-3D **1-on-1, 2-on-2, and 3-on-3 arcade streetball** inspired by *NBA Street Vol. 2* and *NBA Jam* — built with Three.js PBR WebGL, **6 custom artist-modeled full-3D streetball Legends** (Microsoft Rocketbox), **72 real CMU optical motion-capture clips** driven by **Trajectory Motion Matching + Inertialized Blending + IK Foot-Locking**, **12 animated 3D courtside spectators**, HDR selective Bloom, breakaway glass/chain hoops, Level 1 & Level 2 Gamebreakers, and a synthesized boom-bap Web Audio soundtrack.

**Live play (GitHub Pages):** https://codexjdub.github.io/street-legends/

## Highlights (v3.0)

- **6 Custom Full-3D Streetball Legends:** Unique silhouettes, street jerseys & hoodies, custom jersey numbers, sleeves, sneakers, and real 3D heads with full 360° articulation (`#7 STRETCH`, `#1 SILK`, `#34 BRICKHOUSE` vs `#3 BONAFIDE`, `#11 TREY SMOOTH`, `#34 DJ TITAN`).
- **72-Clip Optical Motion Matching Engine:** Continuous 35-feature trajectory & pose matching across normal and mirrored CMU mocap clips (228+ seconds of real human basketball & athletic motion packed into an 871 KB binary stream), critically-damped inertialized transitions, world-space IK foot-locking, palm/finger ball grip, and 8 signature aerial dunks (press `Trick` mid-dunk for a mid-air 360° or Between-the-Legs bonus!).
- **4 Distinct 3D Venues with Environmental Storytelling:**
  - **Rucker Park (Harlem, NY)** — Golden-hour asphalt, 3D chain-link cage, brick `STREET LEGENDS` graffiti mural, beat-pulsing boombox, and cheering 3D spectators.
  - **Venice Beach (Los Angeles, CA)** — Coastal slate-blue & terracotta concrete, swaying 3D palm trees, timber boardwalk rail, and Pacific sunset.
  - **Skyline Rooftop (Downtown)** — Midnight rainstorm, 3D falling rain streaks, glossy specular wet puddles, urban steel guard rail + glowing low neon curb.
  - **Jam Arena (Pro Hardwood)** — Varnished maple floor with PMREM HDR specular reflections, courtside LED ribbon board, soft volumetric spotlights, and VIP 3D crowd.
- **3 Arcade Modes + Big Head Mode:** Instant switching between **1V1 Blacktop**, **2V2 Jam**, and **3V3 Street** (`First to 11` or `First to 21`), plus optional **Big Head Mode**.

## Controls (Preset Switcher Built In)

Default preset is **Classic Arcade (`ARROWS + ZXC`)**, with instant switching to **WASD + Mouse** or **WASD + QEF** on the Title screen, Pause menu, or the `CTRL` button in-game (saved in `localStorage`).

### Classic Arcade (Default)
| Action | Key |
| --- | --- |
| Move | `Arrow Keys` |
| Turbo | `Shift` or `A` |
| Pass (`Turbo + Pass` = Alley-Oop!) / Switch Defender | `Z` |
| Shoot-Dunk (Hold & Release; tap = Pump Fake) / Block-Rebound | `X` |
| Trick (Offense & Mid-Air Dunk Trick!) / Steal-Shove (Defense) | `C` |
| Gamebreaker (Lv.1 at 100%, Lv.2 at 200%) | `S` (or `Z + X`) |

### Alternate Presets
- **WASD + Mouse:** `WASD` Move · `Shift` Turbo · `Left Click` / `Space` Shoot/Dunk/Block · `Right Click` Pass/Oop/Switch · `Q`/`E` Trick/Steal · `F` Gamebreaker.
- **Compact WASD:** `WASD` Move · `Shift` Turbo · `Space` Shoot/Dunk/Block · `E` Pass/Oop/Switch · `Q` Trick/Steal · `F` Gamebreaker.
- **Global:** `M` Mute · `H` Toggle Keys Bar · `Esc` / `P` Pause · Full Gamepad support.

## Development & Checks

```bash
npm install
npm run dev    # Local Vite server
npm test       # Unit tests for rules, scoring, and v3.0 3D avatar/motion assets
npm run build  # TypeScript check + production Vite bundle
```

## Automated Workflows

- **CI (`.github/workflows/ci.yml`)** — runs `npm ci`, `npm test`, and `npm run build` on every push and pull request.
- **Deploy (`.github/workflows/deploy.yml`)** — deploys `dist/` to GitHub Pages on pushes to `main`.
- **Release (`.github/workflows/release.yml`)** — zips `dist/` and creates a GitHub Release when pushing version tags (`v*`).

## Credits & Licenses

- **3D Human Avatars:** Built from the open-source [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT License; license notice included at `public/assets/v3/ROCKETBOX_LICENSE.txt`).
- **Optical Motion Capture:** Retargeted from the [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/).

Repository: https://github.com/codexjdub/street-legends
