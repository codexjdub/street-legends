import { COURT_ORDER, ROSTER } from '../roster';
import { CourtId } from '../types';
import { LiveAthleteRig } from './LiveAthleteRig';

export type ClipName = 'run' | 'walk' | 'drib' | 'xov' | 'def' | 'blk' | 'js' | 'dk' | 'idle' | 'stb';

export interface ClipMeta {
  start: number;
  count: number;
  fps: number;
}

export interface ClipFrameRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  footY: number;
  hand: [number, number];
  head: [number, number];
  headTilt: number;
}

export type JamHeadExpression = 'normal' | 'roar';

export interface JamHeadRect {
  img: HTMLImageElement;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface HoopAssetMeta {
  w: number;
  h: number;
  baseCX: number;
  rimL: number;
  rimR: number;
  rimTop: number;
  rimBot: number;
  rimY: number;
}

interface GridAtlasesManifest {
  format: 'grid3d';
  fw: number;
  fh: number;
  cols: number;
  rows: number;
  footY: number;
  clips: Record<ClipName, ClipMeta>;
  hands: Record<string, Array<[number, number]>>;
  headAnchors?: Record<string, Array<[number, number]>> | Array<[number, number]>;
  headTilts?: Record<string, number[]>;
  jamHeads?: { cell: number; order: string[] };
  hoop: HoopAssetMeta;
}

export class AssetStore {
  private courts = new Map<CourtId, HTMLImageElement>();
  private sprites = new Map<string, HTMLImageElement>();
  private readyCourts = new Set<CourtId>();
  private readySprites = new Set<string>();
  private hoopImg: HTMLImageElement;
  private hoopReady = false;
  private jamHeadsImg: HTMLImageElement;
  private jamHeadsReady = false;
  private manifest: GridAtlasesManifest | null = null;
  private liveRig: LiveAthleteRig | null;

  constructor(enableLegacyLiveRig = false) {
    this.liveRig = enableLegacyLiveRig ? new LiveAthleteRig() : null;
    for (const id of COURT_ORDER) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.readyCourts.add(id);
      };
      img.src = `./assets/courts/${id}.jpg`;
      this.courts.set(id, img);
    }

    for (const p of ROSTER) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.readySprites.add(p.id);
      };
      img.src = `./assets/sprites/${p.id}.webp`;
      this.sprites.set(p.id, img);
    }

    this.hoopImg = new Image();
    this.hoopImg.decoding = 'async';
    this.hoopImg.onload = () => {
      this.hoopReady = true;
    };
    this.hoopImg.src = './assets/hoop_painted.webp';

    this.jamHeadsImg = new Image();
    this.jamHeadsImg.decoding = 'async';
    this.jamHeadsImg.onload = () => {
      this.jamHeadsReady = true;
    };
    this.jamHeadsImg.src = './assets/sprites/jam_heads.webp';

    fetch('./assets/sprites/atlases.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: GridAtlasesManifest | null) => {
        if (data && data.format === 'grid3d' && data.clips && data.hoop) {
          this.manifest = data;
        }
      })
      .catch(() => {
        // Ignore network errors during offline/unit environments
      });
  }

  getCourt(id: CourtId): HTMLImageElement | null {
    if (!this.readyCourts.has(id)) return null;
    return this.courts.get(id) ?? null;
  }

  getSprite(playerId: string): HTMLImageElement | null {
    if (!this.readySprites.has(playerId)) return null;
    return this.sprites.get(playerId) ?? null;
  }

  getClipMeta(clip: ClipName): ClipMeta | null {
    return this.manifest?.clips[clip] ?? null;
  }

  getClipFrame(playerId: string, clip: ClipName, localFrameIndex: number): ClipFrameRect | null {
    const m = this.manifest;
    if (!m) return null;
    const cm = m.clips[clip];
    if (!cm || cm.count <= 0) return null;
    const idxInClip = ((Math.floor(localFrameIndex) % cm.count) + cm.count) % cm.count;
    const globalIdx = cm.start + idxInClip;
    const col = globalIdx % m.cols;
    const row = Math.floor(globalIdx / m.cols);
    const hand = m.hands[playerId]?.[globalIdx] ?? [0.58, 0.52];
    const head = Array.isArray(m.headAnchors)
      ? (m.headAnchors[globalIdx] ?? [0.5, 0.24])
      : (m.headAnchors?.[playerId]?.[globalIdx] ?? [0.5, 0.24]);
    const headTilt = m.headTilts?.[playerId]?.[globalIdx] ?? 0;
    return {
      sx: col * m.fw,
      sy: row * m.fh,
      sw: m.fw,
      sh: m.fh,
      footY: m.footY,
      hand,
      head,
      headTilt,
    };
  }

  getJamHead(playerId: string, expression: JamHeadExpression = 'normal'): JamHeadRect | null {
    if (!this.jamHeadsReady || !this.manifest?.jamHeads) return null;
    const idx = this.manifest.jamHeads.order.indexOf(playerId);
    if (idx < 0) return null;
    const cell = this.manifest.jamHeads.cell;
    return {
      img: this.jamHeadsImg,
      sx: idx * cell,
      sy: expression === 'roar' ? cell : 0,
      sw: cell,
      sh: cell,
    };
  }

  getHoop(): { img: HTMLImageElement; meta: HoopAssetMeta } | null {
    if (!this.hoopReady || !this.manifest?.hoop) return null;
    return { img: this.hoopImg, meta: this.manifest.hoop };
  }

  getLiveRig(): LiveAthleteRig | null {
    return this.liveRig;
  }
}
