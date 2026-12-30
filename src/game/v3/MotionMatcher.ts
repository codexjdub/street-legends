import { OFF, POSE_FIELDS, POSE_SPATIAL_N } from './RigV3';

export interface MotionClipMeta {
  name: string;
  src: string;
  start: number;
  n: number;
  len: number;
  tags: string;
  bits: number;
  hand: number; // -1 right, 1 left, 0 neutral
  jump: number;
}

export interface SampleInfo {
  x: number;
  z: number;
  yaw: number;
  air: number;
  L: number;
  R: number;
}

export interface MatchQuery {
  p: Float32Array;
  fv: Float32Array; // 6 floats: left & right foot velocities
  v: [number, number]; // local root speed (right/left, forward)
  back: [number, number]; // position -0.25s ago in local frame
  path: Float32Array; // 6 floats: future positions at +0.20, +0.40, +0.65s
  turn: [number, number, number]; // future heading turns at +0.20, +0.40, +0.65s
  low: number; // desired hip height
}

export interface MatchPlay {
  c: MotionClipMeta;
  t: number;
  mir: 0 | 1;
}

export interface MatchResult extends MatchPlay {
  cost: number;
  own: number;
}

interface RawMetaJson {
  version: number;
  hz: number;
  width: number;
  credit: string;
  clips: Array<{
    name: string;
    src: string;
    start: number;
    n: number;
    tags: string;
    hand: number;
    jump: number;
  }>;
}

export const AHEAD_TIMES = [0.2, 0.4, 0.65] as const;
export const BACK_TIME = 0.25;

const TAG_CHARS = 'dfbrwgi';
const TAG_BIT: Record<string, number> = {};
for (let i = 0; i < TAG_CHARS.length; i++) TAG_BIT[TAG_CHARS[i]] = 1 << i;

const WEIGHTS = {
  foot: 2.6,
  footV: 0.3,
  vel: 0.58,
  back: 1.3,
  path: [2.0, 1.6, 1.1] as const,
  turn: [0.7, 0.8, 0.7] as const,
  low: 4.8,
  hand: 0.35,
};
const FEAT_SPAN = 6 + 6 + 2 + 2 + 6 + 6 + 1 + 6; // 35 features

// Precompute X-mirror index + sign map across the 60 spatial pose targets
const MIR_FROM = new Uint8Array(POSE_SPATIAL_N);
const MIR_SIGN = new Float32Array(POSE_SPATIAL_N);
for (const f of POSE_FIELDS) {
  const o = OFF[f];
  if (o >= POSE_SPATIAL_N) continue;
  const swapped = /^[al][LR]/.test(f) ? f[0] + (f[1] === 'L' ? 'R' : 'L') + f.slice(2) : f;
  const isLateralAxis = f === 'sho' || f === 'hip';
  const dstO = OFF[swapped as keyof typeof OFF];
  for (let i = 0; i < 3; i++) {
    MIR_FROM[o + i] = dstO + i;
    // Mirror across YZ plane (x -> -x); lateral +X axes (sho/hip) flip y & z instead so they stay +X!
    MIR_SIGN[o + i] = (i === 0) !== isLateralAxis ? -1 : 1;
  }
}

function writeFeatures(out: Float32Array, off: number, q: MatchQuery): void {
  let i = off;
  const p = q.p;
  for (const fo of [OFF.lLt, OFF.lRt]) {
    for (let j = 0; j < 3; j++) out[i++] = p[fo + j] * WEIGHTS.foot;
  }
  for (let j = 0; j < 6; j++) out[i++] = q.fv[j] * WEIGHTS.footV;
  out[i++] = q.v[0] * WEIGHTS.vel;
  out[i++] = q.v[1] * WEIGHTS.vel;
  out[i++] = q.back[0] * WEIGHTS.back;
  out[i++] = q.back[1] * WEIGHTS.back;
  for (let j = 0; j < 3; j++) {
    out[i++] = q.path[j * 2] * WEIGHTS.path[j];
    out[i++] = q.path[j * 2 + 1] * WEIGHTS.path[j];
  }
  for (let j = 0; j < 3; j++) {
    out[i++] = Math.sin(q.turn[j]) * WEIGHTS.turn[j];
    out[i++] = Math.cos(q.turn[j]) * WEIGHTS.turn[j];
  }
  out[i++] = q.low * WEIGHTS.low;
  for (const ho of [OFF.aLt, OFF.aRt]) {
    for (let j = 0; j < 3; j++) out[i++] = p[ho + j] * WEIGHTS.hand;
  }
}

/**
 * Real-time Trajectory Motion Matching database over ~70 CMU optical clips (normal + mirrored).
 * Zero allocations during per-frame match() queries.
 */
export class MotionMatcher {
  readonly hz: number;
  readonly width: number;
  readonly data: Int16Array;
  readonly clips: Record<string, MotionClipMeta> = {};
  readonly clipList: MotionClipMeta[] = [];

  private rows: Array<[MotionClipMeta, number, 0 | 1]> = [];
  private feats: Float32Array;
  private wantBuf = new Float32Array(FEAT_SPAN);

  constructor(meta: RawMetaJson, data: Int16Array) {
    this.hz = meta.hz;
    this.width = meta.width;
    this.data = data;

    for (const raw of meta.clips) {
      let bits = 0;
      for (const ch of raw.tags) bits |= TAG_BIT[ch] || 0;
      const clip: MotionClipMeta = {
        ...raw,
        len: (raw.n - 1) / this.hz,
        bits,
      };
      this.clips[clip.name] = clip;
      this.clipList.push(clip);
      if (bits !== 0) {
        for (const m of [0, 1] as const) {
          for (let k = 1; k < clip.n - 6; k++) {
            this.rows.push([clip, k, m]);
          }
        }
      }
    }

    this.feats = new Float32Array(this.rows.length * FEAT_SPAN);
    this.buildFeatureIndex();
  }

  private buildFeatureIndex(): void {
    const D = this.data;
    const W = this.width;
    const HZ = this.hz;
    const p = new Float32Array(POSE_SPATIAL_N);
    const a = new Float32Array(POSE_SPATIAL_N);
    const b = new Float32Array(POSE_SPATIAL_N);
    const info: SampleInfo = { x: 0, z: 0, yaw: 0, air: 0, L: 0, R: 0 };
    const q: MatchQuery = {
      p,
      fv: new Float32Array(6),
      v: [0, 0],
      back: [0, 0],
      path: new Float32Array(6),
      turn: [0, 0, 0],
      low: 0.95,
    };
    const velTmp: [number, number, number] = [0, 0, 0];

    const place = (c: MotionClipMeta, t: number, mir: 0 | 1): [number, number, number] => {
      const end = (c.n - 1) / HZ;
      const u = Math.max(0, Math.min(end, t));
      const at = (o: number) => {
        const x = u * HZ;
        const k = Math.min(c.n - 2, Math.floor(x));
        const f = x - k;
        const i = (c.start + k) * W + o;
        return (D[i] + (D[i + W] - D[i]) * f) / 1000;
      };
      let x = at(0);
      let z = at(1);
      let y = at(2);
      if (u !== t) {
        const e = u ? Math.max(0, c.n - 4) : 0;
        const i = (c.start + e) * W;
        const j = i + Math.min(3, c.n - 1 - e) * W;
        const r = ((HZ / Math.max(1, Math.min(3, c.n - 1 - e))) / 1000) * (t - u);
        x += (D[j] - D[i]) * r;
        z += (D[j + 1] - D[i + 1]) * r;
      }
      const s = mir ? -1 : 1;
      return [x * s, z, y * s];
    };

    for (let r = 0; r < this.rows.length; r++) {
      const [c, k, mir] = this.rows[r];
      const t = k / HZ;
      const o = place(c, t, mir);
      const cy = Math.cos(o[2]);
      const sy = Math.sin(o[2]);

      const rel = (dt: number): [number, number, number] => {
        const e = place(c, t + dt, mir);
        const dx = e[0] - o[0];
        const dz = e[1] - o[1];
        return [dx * cy - dz * sy, dx * sy + dz * cy, e[2] - o[2]];
      };

      this.sample(c, t, mir, p, info);
      this.sample(c, t - 1 / HZ, mir, a);
      this.sample(c, t + 1 / HZ, mir, b);
      for (let fi = 0; fi < 2; fi++) {
        const fo = fi === 0 ? OFF.lLt : OFF.lRt;
        for (let j = 0; j < 3; j++) q.fv[fi * 3 + j] = ((b[fo + j] - a[fo + j]) * HZ) / 2;
      }
      this.getRootMotion(c, t, mir, velTmp);
      q.v[0] = velTmp[0];
      q.v[1] = velTmp[1];
      const bk = rel(-BACK_TIME);
      q.back[0] = bk[0];
      q.back[1] = bk[1];
      for (let i = 0; i < 3; i++) {
        const e = rel(AHEAD_TIMES[i]);
        q.path[i * 2] = e[0];
        q.path[i * 2 + 1] = e[1];
        q.turn[i] = e[2];
      }
      q.low = p[1];
      writeFeatures(this.feats, r * FEAT_SPAN, q);
    }
  }

  sample(
    c: MotionClipMeta,
    t: number,
    mir: 0 | 1,
    out: Float32Array,
    info?: SampleInfo,
  ): Float32Array {
    const D = this.data;
    const W = this.width;
    const x = Math.max(0, Math.min(c.n - 1.001, t * this.hz));
    const k = Math.floor(x);
    const f = x - k;
    const a = (c.start + k) * W;
    const b = a + (c.n > 1 ? W : 0);
    const inv = 1 / 8000;

    if (mir) {
      for (let i = 0; i < POSE_SPATIAL_N; i++) {
        const j = 5 + MIR_FROM[i];
        const u = D[a + j];
        out[i] = (u + (D[b + j] - u) * f) * inv * MIR_SIGN[i];
      }
    } else {
      for (let i = 0; i < POSE_SPATIAL_N; i++) {
        const j = 5 + i;
        const u = D[a + j];
        out[i] = (u + (D[b + j] - u) * f) * inv;
      }
    }

    if (info) {
      const m = mir ? -1 : 1;
      const q = (idx: number) => D[a + idx] + (D[b + idx] - D[a + idx]) * f;
      const bits = D[(f > 0.5 ? b : a) + 4];
      info.x = (q(0) / 1000) * m;
      info.z = q(1) / 1000;
      info.yaw = (q(2) / 1000) * m;
      info.air = q(3) * inv;
      info.L = mir ? (bits >> 1) & 1 : bits & 1;
      info.R = mir ? bits & 1 : (bits >> 1) & 1;
    }
    return out;
  }

  /** Root local velocity: [vx_sideways, vz_forward, yawRate] */
  getRootMotion(c: MotionClipMeta, t: number, mir: 0 | 1, out: [number, number, number]): [number, number, number] {
    const D = this.data;
    const W = this.width;
    const k = Math.max(1, Math.min(c.n - 2, Math.round(t * this.hz)));
    const a = (c.start + k - 1) * W;
    const b = (c.start + k + 1) * W;
    const y = D[(c.start + k) * W + 2] / 1000;
    const r = this.hz / 2 / 1000;
    const vx = (D[b] - D[a]) * r;
    const vz = (D[b + 1] - D[a + 1]) * r;
    const m = mir ? -1 : 1;
    const cy = Math.cos(y);
    const sy = Math.sin(y);
    out[0] = (vx * cy - vz * sy) * m;
    out[1] = vx * sy + vz * cy;
    out[2] = (D[b + 2] - D[a + 2]) * r * m;
    return out;
  }

  fits(play: MatchPlay | null, tags: string, hand: number): boolean {
    if (!play) return false;
    let bits = 0;
    for (const ch of tags) bits |= TAG_BIT[ch] || 0;
    if (!(play.c.bits & bits)) return false;
    if (hand && play.c.hand && play.c.hand * (play.mir ? -1 : 1) !== hand) return false;
    return true;
  }

  match(
    q: MatchQuery,
    tags: string,
    hand: number,
    here: MatchPlay | null,
  ): MatchResult | null {
    writeFeatures(this.wantBuf, 0, q);
    let bits = 0;
    for (const ch of tags) bits |= TAG_BIT[ch] || 0;

    let best = 1e9;
    let bestRow = -1;
    let own = 1e9;
    const hk = here ? Math.round(here.t * this.hz) : -999;
    const F = this.feats;
    const W = this.wantBuf;
    const rows = this.rows;

    for (let r = 0, o = 0; r < rows.length; r++, o += FEAT_SPAN) {
      const row = rows[r];
      const c = row[0];
      if (!(c.bits & bits)) continue;
      if (hand && c.hand && c.hand * (row[2] ? -1 : 1) !== hand) continue;

      const mine = here !== null && c === here.c && row[2] === here.mir && row[1] === hk;
      const cap = mine ? 1e9 : best;
      const rest = (c.n - 1 - row[1]) / this.hz;
      let cost = rest < 0.55 && !mine ? (0.55 - rest) * 4.5 : 0;

      for (let j = 0; j < FEAT_SPAN && cost < cap; j++) {
        const d = F[o + j] - W[j];
        cost += d * d;
      }
      if (mine) own = cost;
      if (cost < best) {
        best = cost;
        bestRow = r;
      }
    }

    if (bestRow < 0) return null;
    const win = rows[bestRow];
    return { c: win[0], t: win[1] / this.hz, mir: win[2], cost: best, own };
  }
}

export async function loadMotionMatcher(): Promise<MotionMatcher> {
  const [metaResp, binResp] = await Promise.all([
    fetch('./assets/v3/motion_v3_meta.json'),
    fetch('./assets/v3/motion_v3.bin'),
  ]);
  if (!metaResp.ok || !binResp.ok) throw new Error('Failed to load motion_v3 database');
  const meta = (await metaResp.json()) as RawMetaJson;
  const buf = await binResp.arrayBuffer();
  return new MotionMatcher(meta, new Int16Array(buf));
}
