import { COURT_ORDER, ROSTER } from '../roster';
import { CourtId } from '../types';

export class AssetStore {
  private courts = new Map<CourtId, HTMLImageElement>();
  private sprites = new Map<string, HTMLImageElement>();
  private readyCourts = new Set<CourtId>();
  private readySprites = new Set<string>();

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
  }

  getCourt(id: CourtId): HTMLImageElement | null {
    if (!this.readyCourts.has(id)) return null;
    return this.courts.get(id) ?? null;
  }

  getSprite(playerId: string): HTMLImageElement | null {
    if (!this.readySprites.has(playerId)) return null;
    return this.sprites.get(playerId) ?? null;
  }
}
