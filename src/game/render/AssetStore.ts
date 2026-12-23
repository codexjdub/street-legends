import { COURT_ORDER, ROSTER } from '../roster';
import { CourtId } from '../types';

export interface SpriteFrameMeta {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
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

interface AtlasesManifest {
  players: Record<string, Record<string, SpriteFrameMeta>>;
  hoop: HoopAssetMeta;
}

export class AssetStore {
  private courts = new Map<CourtId, HTMLImageElement>();
  private sprites = new Map<string, HTMLImageElement>();
  private readyCourts = new Set<CourtId>();
  private readySprites = new Set<string>();
  private hoopImg: HTMLImageElement;
  private hoopReady = false;
  private manifest: AtlasesManifest | null = null;

  constructor() {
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

    fetch('./assets/sprites/atlases.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AtlasesManifest | null) => {
        if (data && data.players && data.hoop) {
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

  getFrameMeta(playerId: string, frameName: string): SpriteFrameMeta | null {
    return this.manifest?.players[playerId]?.[frameName] ?? null;
  }

  getHoop(): { img: HTMLImageElement; meta: HoopAssetMeta } | null {
    if (!this.hoopReady || !this.manifest?.hoop) return null;
    return { img: this.hoopImg, meta: this.manifest.hoop };
  }
}
