import * as THREE from 'three';
import type { CourtId } from '../types';

function makeChainLinkTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(182, 190, 204, 0.68)';
  g.lineWidth = 3.5;
  for (let i = -128; i <= 256; i += 32) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 128, 128);
    g.stroke();
    g.beginPath();
    g.moveTo(i, 128);
    g.lineTo(i + 128, 0);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 4.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGraffitiWallTex(): THREE.CanvasTexture {
  const W = 2048;
  const H = 384;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  // Gritty deep Harlem brick wall so golden-hour players & 3D crowd pop sharply
  g.fillStyle = '#1e1210';
  g.fillRect(0, 0, W, H);
  const bw = 48;
  const bh = 22;
  for (let row = 0; row * bh < H; row++) {
    for (let col = -1; col * bw < W; col++) {
      const shade = 26 + ((row * 37 + col * 19) % 20);
      g.fillStyle = `rgb(${shade + 22}, ${shade + 4}, ${shade - 2})`;
      g.fillRect(col * bw + (row % 2) * (bw / 2) + 2, row * bh + 2, bw - 4, bh - 4);
    }
  }

  // Rich street spray-paint STREET LEGENDS mural (deep amber -> crimson, no washed-out white glow)
  const grad = g.createLinearGradient(0, 60, 0, 310);
  grad.addColorStop(0, '#f7c948');
  grad.addColorStop(0.55, '#d97706');
  grad.addColorStop(1, '#b91c1c');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.font = '900 172px Impact, "Arial Black", sans-serif';
  g.strokeStyle = '#090b10';
  g.lineWidth = 28;
  g.strokeText('STREET LEGENDS', W / 2, H * 0.56);
  g.strokeStyle = '#d6c4a4';
  g.lineWidth = 6;
  g.strokeText('STREET LEGENDS', W / 2, H * 0.56);
  g.fillStyle = grad;
  g.fillText('STREET LEGENDS', W / 2, H * 0.56);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Venue-specific 3D environmental storytelling props that bring all 4 courts alive:
 * - Rucker Park: 3D chain-link perimeter fence, gritty brick graffiti wall, detailed retro boombox
 * - Venice Beach: Swaying 3D palm trees framing the horizon + coastal timber boardwalk fence
 * - Skyline Rooftop: 3D falling rain streaks, urban steel railing + low glowing neon curb, glossy wet puddles
 */
export class StreetPropsV3 {
  private ruckerGroup = new THREE.Group();
  private veniceGroup = new THREE.Group();
  private rooftopGroup = new THREE.Group();
  private shockwaveRing: THREE.Mesh;
  private shockwaveMat: THREE.MeshBasicMaterial;
  private shockwaveAge = 99;

  private wooferL: THREE.Mesh | null = null;
  private wooferR: THREE.Mesh | null = null;
  private palms: THREE.Group[] = [];
  private rainLines: THREE.LineSegments | null = null;
  private rainBasePos: Float32Array | null = null;

  constructor(scene: THREE.Scene) {
    this.buildRuckerProps();
    this.buildVeniceProps();
    this.buildRooftopProps();

    scene.add(this.ruckerGroup);
    scene.add(this.veniceGroup);
    scene.add(this.rooftopGroup);

    // Explosive floor shockwave ring for monster dunks & Gamebreakers (HDR bloom-enabled!)
    this.shockwaveMat = new THREE.MeshBasicMaterial({
      color: 0xffb830,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.shockwaveRing = new THREE.Mesh(new THREE.RingGeometry(0.65, 1.0, 48), this.shockwaveMat);
    this.shockwaveRing.rotation.x = -Math.PI * 0.5;
    this.shockwaveRing.position.y = 0.04;
    this.shockwaveRing.visible = false;
    scene.add(this.shockwaveRing);

    this.setCourt('rucker');
  }

  private buildRuckerProps(): void {
    // 1. 3D Chain-link fence along far sideline (z = -7.25)
    const chainMat = new THREE.MeshStandardMaterial({
      map: makeChainLinkTex(),
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.48,
      metalness: 0.72,
      side: THREE.DoubleSide,
    });
    const fence = new THREE.Mesh(new THREE.PlaneGeometry(28, 3.2), chainMat);
    fence.position.set(0, 1.6, -7.25);
    this.ruckerGroup.add(fence);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.45, metalness: 0.82 });
    const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 28, 10), poleMat);
    topRail.rotation.z = Math.PI * 0.5;
    topRail.position.set(0, 3.2, -7.25);
    this.ruckerGroup.add(topRail);

    for (let x = -13; x <= 13; x += 3.25) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 3.25, 10), poleMat);
      post.position.set(x, 1.62, -7.25);
      this.ruckerGroup.add(post);
    }

    // 2. Painted brick STREET LEGENDS graffiti mural wall behind the 3D crowd
    const muralMat = new THREE.MeshStandardMaterial({
      map: makeGraffitiWallTex(),
      roughness: 0.9,
      metalness: 0.02,
    });
    const mural = new THREE.Mesh(new THREE.PlaneGeometry(28, 4.3), muralMat);
    mural.position.set(0, 2.15, -9.2);
    mural.receiveShadow = true;
    this.ruckerGroup.add(mural);

    // 3. Detailed Classic NYC Boombox perched on a weathered dark crate beside the sideline!
    const bx = -3.1;
    const bz = -6.92;
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.08 });
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 0.4), crateMat);
    crate.position.set(bx, 0.18, bz);
    crate.castShadow = true;
    this.ruckerGroup.add(crate);

    const chassisMat = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.35, metalness: 0.72 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.92 });
    const boomBody = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.38, 0.24), chassisMat);
    boomBody.position.set(bx, 0.55, bz);
    boomBody.castShadow = true;
    this.ruckerGroup.add(boomBody);

    // Chrome top carry handle + front trim bar
    const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.032, 0.04), chromeMat);
    handleBar.position.set(bx, 0.82, bz);
    this.ruckerGroup.add(handleBar);
    for (const sx of [-0.26, 0.26]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.09, 0.04), chromeMat);
      strut.position.set(bx + sx, 0.77, bz);
      this.ruckerGroup.add(strut);
    }
    const tapeDeck = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.16, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.4 }),
    );
    tapeDeck.position.set(bx, 0.52, bz + 0.115);
    this.ruckerGroup.add(tapeDeck);
    const eqStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.032, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.4 }),
    );
    eqStrip.position.set(bx, 0.65, bz + 0.12);
    this.ruckerGroup.add(eqStrip);

    const ringGeo = new THREE.TorusGeometry(0.115, 0.015, 8, 20);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.55 });
    const wGeo = new THREE.CylinderGeometry(0.105, 0.075, 0.035, 16);
    wGeo.rotateX(Math.PI * 0.5);
    for (const side of [-1, 1] as const) {
      const wx = bx + side * 0.26;
      const ring = new THREE.Mesh(ringGeo, chromeMat);
      ring.position.set(wx, 0.54, bz + 0.125);
      this.ruckerGroup.add(ring);
      const w = new THREE.Mesh(wGeo, coneMat);
      w.position.set(wx, 0.54, bz + 0.11);
      this.ruckerGroup.add(w);
      if (side < 0) this.wooferL = w;
      else this.wooferR = w;
    }
  }

  private buildVeniceProps(): void {
    // Swaying 3D palm trees framing the Venice Beach Pacific horizon (set further back for realistic scale)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4332, roughness: 0.94 });
    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x1e4d32,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    const palmSpots: Array<[number, number, number]> = [
      [-12.2, -10.4, 8.6],
      [-5.8, -11.0, 9.4],
      [5.4, -10.8, 9.1],
      [12.0, -10.2, 8.8],
    ];
    for (const [px, pz, h] of palmSpots) {
      const g = new THREE.Group();
      g.position.set(px, 0, pz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.24, h, 8), trunkMat);
      trunk.position.y = h * 0.5;
      trunk.rotation.z = px < 0 ? -0.1 : 0.1;
      g.add(trunk);

      const crown = new THREE.Group();
      crown.position.set(px < 0 ? -h * 0.095 : h * 0.095, h, 0);
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.42, 3.0, 4), frondMat);
        frond.scale.set(1.0, 1.0, 0.2);
        frond.rotation.z = -1.18;
        frond.rotation.y = ang;
        frond.position.set(Math.cos(ang) * 1.15, -0.22, Math.sin(ang) * 1.15);
        crown.add(frond);
      }
      g.add(crown);
      this.palms.push(crown);
      this.veniceGroup.add(g);
    }

    // Authentic coastal sun-bleached timber boardwalk railing (zero bloom glare!)
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b5340, roughness: 0.9, metalness: 0.04 });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(28, 0.09, 0.11), woodMat);
    topBar.position.set(0, 0.96, -7.25);
    this.veniceGroup.add(topBar);
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(28, 0.06, 0.08), woodMat);
    midBar.position.set(0, 0.54, -7.25);
    this.veniceGroup.add(midBar);
    for (let x = -13; x <= 13; x += 2.6) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.02, 0.1), woodMat);
      post.position.set(x, 0.51, -7.25);
      this.veniceGroup.add(post);
    }
  }

  private buildRooftopProps(): void {
    // Urban dark-steel rooftop guard rail + sleek low cyan neon accent curb (zero crowd-blocking glare!)
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e2538, roughness: 0.42, metalness: 0.82 });
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(28, 0.07, 0.07), steelMat);
    topRail.position.set(0, 1.12, -7.22);
    this.rooftopGroup.add(topRail);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(28, 0.045, 0.045), steelMat);
    midRail.position.set(0, 0.62, -7.22);
    this.rooftopGroup.add(midRail);
    for (let x = -13; x <= 13; x += 2.6) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.15, 0.065), steelMat);
      post.position.set(x, 0.575, -7.22);
      this.rooftopGroup.add(post);
    }

    // Sleek low neon strip along the wet curb (triggers crisp HDR UnrealBloomPass!)
    const neonMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.85,
      roughness: 0.15,
    });
    const neonCurb = new THREE.Mesh(new THREE.BoxGeometry(27.5, 0.045, 0.05), neonMat);
    neonCurb.position.set(0, 0.14, -7.16);
    this.rooftopGroup.add(neonCurb);

    // Glossy rain-slicked specular puddles on rooftop asphalt
    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1224,
      roughness: 0.04,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.52,
    });
    for (const [px, pz, rx, rz] of [
      [-6.5, 2.8, 2.4, 1.5],
      [5.8, -2.6, 2.8, 1.6],
      [-1.2, -3.5, 2.2, 1.3],
      [7.4, 3.2, 2.1, 1.2],
    ]) {
      const pud = new THREE.Mesh(new THREE.CircleGeometry(1, 24), puddleMat);
      pud.rotation.x = -Math.PI * 0.5;
      pud.scale.set(rx, rz, 1);
      pud.position.set(px, 0.014, pz);
      this.rooftopGroup.add(pud);
    }

    // 3D falling rain streaks
    const count = 420;
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 30;
      const y = Math.random() * 14;
      const z = (Math.random() - 0.5) * 18;
      pos[i * 6 + 0] = x;
      pos[i * 6 + 1] = y;
      pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x - 0.08;
      pos[i * 6 + 4] = y - 0.55;
      pos[i * 6 + 5] = z;
    }
    this.rainBasePos = pos;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainLines = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.32 }),
    );
    this.rooftopGroup.add(this.rainLines);
  }

  setCourt(courtId: CourtId): void {
    this.ruckerGroup.visible = courtId === 'rucker';
    this.veniceGroup.visible = courtId === 'venice';
    this.rooftopGroup.visible = courtId === 'rooftop';
  }

  triggerShockwave(x: number, z: number, colorHex = 0xffaa22): void {
    this.shockwaveRing.position.set(x, 0.04, z);
    this.shockwaveMat.color.setHex(colorHex);
    this.shockwaveAge = 0;
    this.shockwaveRing.visible = true;
  }

  update(dt: number, time: number): void {
    // 1. Beat-pulsing boombox woofers at Rucker Park
    if (this.ruckerGroup.visible && this.wooferL && this.wooferR) {
      const beat = Math.pow(Math.max(0, Math.sin(time * 9.8)), 4);
      const s = 1 + beat * 0.14;
      this.wooferL.scale.set(s, s, 1 + beat * 0.35);
      this.wooferR.scale.set(s, s, 1 + beat * 0.35);
    }

    // 2. Gentle Pacific sea-breeze sway on Venice Beach palms
    if (this.veniceGroup.visible) {
      for (let i = 0; i < this.palms.length; i++) {
        this.palms[i].rotation.z = Math.sin(time * 1.15 + i * 1.4) * 0.055;
        this.palms[i].rotation.x = Math.cos(time * 0.9 + i) * 0.03;
      }
    }

    // 3. Falling rooftop rain streaks
    if (this.rooftopGroup.visible && this.rainLines && this.rainBasePos) {
      const arr = this.rainLines.geometry.attributes.position.array as Float32Array;
      const drop = dt * 16.5;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= drop;
        arr[i + 4] -= drop;
        if (arr[i + 1] < 0) {
          arr[i + 1] += 14;
          arr[i + 4] += 14;
        }
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // 4. Expanding slam/Gamebreaker shockwave ring
    if (this.shockwaveAge < 0.65) {
      this.shockwaveAge += dt;
      const u = Math.min(1, this.shockwaveAge / 0.65);
      const r = 0.6 + u * 4.4;
      this.shockwaveRing.scale.set(r, r, 1);
      this.shockwaveMat.opacity = (1 - u) * (1 - u) * 0.85;
      if (u >= 1) this.shockwaveRing.visible = false;
    }
  }
}
