# STREET LEGENDS v4.0

Full-3D **behind-the-back arcade streetball** (`1v1`, `2v2`, and `3v3` half-court cages) inspired by *NBA Street Vol. 2* — featuring **3 procedural 3D enclosed streetball cages** (Rucker Park Harlem Golden Hour, Venice Beach Pacific Sunset, Midnight Rooftop Rainstorm), **6 distinct authentic Microsoft-Rocketbox streetballers**, **72 real CMU optical mocap clips** driven by **35-feature Trajectory Motion Matching + Inertialized Blending + IK Foot-Locking**, **slow-motion dunk cam + two-hand rim hangs**, **spring-physics 3D chain net**, **3D dotted pass-arc preview**, and a **hand-painted spray-paint graffiti HUD**.

**Live play (GitHub Pages):** https://codexjdub.github.io/street-legends/

## Highlights (v4.0)

- **True Behind-the-Back 3D Half-Court Cages (Zero Flat Wallpapers):**
  - **Rucker Park (Harlem, NY)** — 3-sided 3D chain-link cage, weathered terracotta/ochre scuffed asphalt with real cracks, bump-mapped wildstyle brick `STREET LEGENDS` mural, 3D Harlem brownstones with windows/AC units/iron fire escapes & rooftop water tower, 3D branching leafy trees, retro boombox on milk crate, fan-shaped outdoor NYC backboard + real spring-physics 3D chain net.
  - **Venice Beach (Los Angeles, CA)** — Coastal slate-teal & coral painted concrete, painted sea-wall mural, 6 swaying 3D Pacific palm trees, lifeguard tower, and golden sunset ocean horizon.
  - **Midnight Rooftop (Downtown)** — Rain-slicked dark asphalt with glossy specular puddles, 480 falling 3D rain streaks, low glowing cyan neon curb, and 3D illuminated skyscraper skyline.
- **Grounded Golden-Hour Shadows & Contact AO:** Tight texel-snapped `2048×2048` directional shadows paired with per-foot and per-body real-time ground contact AO blobs so every sneaker is physically planted on the concrete.
- **6 Distinct Authentic Streetballers + 10 Animated 3D Spectators:** Untouched artist-shaded Microsoft-Rocketbox outfits, faces, hair, and normal maps — zero cloned jerseys or synthetic fills.
- **72-Clip Optical Motion Matching + Slow-Mo Dunk Cam & Rim Hangs:** Smooth 360° human movement, ankle-breakers, clear-past-the-arc streetball rules, 3D dotted pass-arc preview, alley-oop lobs, `0.48×` slow-motion low-angle dunk cam, mid-air dunk tricks, and dynamic two-hand rim hangs.

## Controls (`WASD` and `Arrow Keys` Both Active!)

| Action | Keys |
| --- | --- |
| Move (camera-relative: Up/W drives straight to hoop!) | `WASD` or `Arrow Keys` |
| Turbo Sprint | `Shift` |
| Pass (Hold = Alley-Oop Lob!) / Switch Defender | `C` or `E` |
| Shoot / Soaring Dunk / Pump Fake (Tap) / Block | `X` or `Space` |
| Street Trick / Mid-Air Dunk Trick / Steal (Turbo = Shove) | `Z` or `Q` |
| Gamebreaker (at 100% meter) | `F`, `G`, or `Enter` |
| Pause / Mute | `Esc` or `P` / `M` |

## Development & Checks

```bash
npm install
npm run dev    # Local Vite server
npm test       # Unit tests for rules, scoring, and v4.0 3D avatar/motion assets
npm run build  # TypeScript check + production Vite bundle
```

## Credits & Licenses

- **3D Human Avatars:** Built from the open-source [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT License; license notice included at `public/assets/v3/ROCKETBOX_LICENSE.txt`).
- **Optical Motion Capture:** Retargeted from the [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/).

Repository: https://github.com/codexjdub/street-legends
