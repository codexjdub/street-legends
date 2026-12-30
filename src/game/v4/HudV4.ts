import type { DifficultyV4, SnapshotV4, SquadMode, TargetScore, VenueId } from './typesV4';

export interface HudCallbacksV4 {
  onSelectVenue: (v: VenueId) => void;
  onSelectSquad: (s: SquadMode) => void;
  onSelectDifficulty: (d: DifficultyV4) => void;
  onSelectTarget: (t: TargetScore) => void;
  onToggleBigHead: () => void;
  onStartMatch: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onReturnTitle: () => void;
}

const BIG_WORDS: Record<string, { text: string; top: string; bot: string }> = {
  ankles: { text: 'ANKLE BREAKER!', top: '#ffe866', bot: '#f97316' },
  poster: { text: 'POSTERIZED!', top: '#ffdf40', bot: '#dc2626' },
  block: { text: 'REJECTED!', top: '#67e8f9', bot: '#2563eb' },
  gamebreaker: { text: 'GAMEBREAKER!', top: '#fde047', bot: '#ea580c' },
  oop: { text: 'ALLEY-OOP!', top: '#fde047', bot: '#ec4899' },
};

/** Draws an authentic streetball spray-paint brush plate with paint drips onto a Canvas */
function drawSprayPlate(canvas: HTMLCanvasElement, color: string, drips = 3): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  let s = (color.charCodeAt(1) * 997 + w * 13) >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';

  // Layered rough horizontal spray-paint brush strokes
  for (let i = 0; i < 16; i++) {
    const y = h * 0.16 + (i / 15) * h * 0.62;
    const lx = w * (0.04 + rnd() * 0.06);
    const rx = w * (0.96 - rnd() * 0.07);
    ctx.lineWidth = h * (0.12 + rnd() * 0.08);
    ctx.globalAlpha = 0.86 + rnd() * 0.14;
    ctx.beginPath();
    ctx.moveTo(lx, y + (rnd() - 0.5) * 6);
    ctx.quadraticCurveTo(w * 0.5, y + (rnd() - 0.5) * 8, rx, y + (rnd() - 0.5) * 6);
    ctx.stroke();
  }

  // Paint splatter dots around the edges
  for (let i = 0; i < 48; i++) {
    ctx.globalAlpha = 0.35 + rnd() * 0.55;
    const ex = rnd() < 0.5 ? w * (0.02 + rnd() * 0.12) : w * (0.86 + rnd() * 0.12);
    const ey = h * (0.1 + rnd() * 0.78);
    ctx.beginPath();
    ctx.arc(ex, ey, 1.5 + rnd() * 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Street graffiti drips along the bottom edge
  ctx.globalAlpha = 0.94;
  for (let d = 0; d < drips; d++) {
    const dx = w * (0.18 + (d / Math.max(1, drips)) * 0.64 + (rnd() - 0.5) * 0.1);
    const dl = h * (0.16 + rnd() * 0.22);
    const dr = 3 + rnd() * 2.5;
    ctx.fillRect(dx - dr * 0.55, h * 0.72, dr * 1.1, dl);
    ctx.beginPath();
    ctx.arc(dx, h * 0.72 + dl, dr, 0, Math.PI * 2);
    ctx.fill();
  }
}

export class HudV4 {
  private root: HTMLElement;
  private cb: HudCallbacksV4;
  private lastPhase = '';
  private lastTitleKey = '';
  private lastBigId = 0;

  constructor(root: HTMLElement, cb: HudCallbacksV4) {
    this.root = root;
    this.cb = cb;
  }

  render(snap: SnapshotV4): void {
    const titleKey = `${snap.phase}|${snap.venue}|${snap.squad}|${snap.difficulty}|${snap.targetScore}|${snap.bigHead}|${snap.muted}`;

    if (snap.phase === 'TITLE') {
      if (this.lastTitleKey !== titleKey) {
        this.renderTitle(snap);
        this.lastTitleKey = titleKey;
        this.lastPhase = snap.phase;
      }
      return;
    }

    if (snap.phase === 'PAUSED') {
      if (this.lastTitleKey !== titleKey) {
        this.renderPause(snap);
        this.lastTitleKey = titleKey;
        this.lastPhase = snap.phase;
      }
      return;
    }

    if (snap.phase === 'GAMEOVER') {
      if (this.lastPhase !== 'GAMEOVER') {
        this.renderGameOver(snap);
        this.lastPhase = 'GAMEOVER';
        this.lastTitleKey = titleKey;
      }
      return;
    }

    if (this.lastPhase !== 'PLAYING' && this.lastPhase !== 'SCORE_CELEBRATION') {
      this.buildPlayShell();
      this.lastPhase = snap.phase;
      this.lastTitleKey = titleKey;
    }
    this.updatePlayValues(snap);
  }

  private renderTitle(snap: SnapshotV4): void {
    this.root.innerHTML = `
      <div class="v4-title-wrap">
        <aside class="v4-title-panel">
          <div class="v4-logo-stack">
            <span class="v4-logo-sub">RUCKER PARK · V4.0</span>
            <h1 class="v4-logo">STREET<br/><span>LEGENDS</span></h1>
          </div>

          <div class="v4-opt-group">
            <label>COURT</label>
            <div class="v4-pills">
              <button type="button" class="v4-pill ${snap.venue === 'rucker' ? 'is-on' : ''}" data-venue="rucker">RUCKER PARK</button>
              <button type="button" class="v4-pill ${snap.venue === 'venice' ? 'is-on' : ''}" data-venue="venice">VENICE BEACH</button>
              <button type="button" class="v4-pill ${snap.venue === 'rooftop' ? 'is-on' : ''}" data-venue="rooftop">ROOFTOP</button>
            </div>
          </div>

          <div class="v4-opt-row">
            <div class="v4-opt-group">
              <label>MODE</label>
              <div class="v4-pills">
                <button type="button" class="v4-pill ${snap.squad === 1 ? 'is-on' : ''}" data-squad="1">1V1</button>
                <button type="button" class="v4-pill ${snap.squad === 2 ? 'is-on' : ''}" data-squad="2">2V2</button>
                <button type="button" class="v4-pill ${snap.squad === 3 ? 'is-on' : ''}" data-squad="3">3V3</button>
              </div>
            </div>
            <div class="v4-opt-group">
              <label>TARGET</label>
              <div class="v4-pills">
                <button type="button" class="v4-pill ${snap.targetScore === 11 ? 'is-on' : ''}" data-target="11">TO 11</button>
                <button type="button" class="v4-pill ${snap.targetScore === 21 ? 'is-on' : ''}" data-target="21">TO 21</button>
              </div>
            </div>
          </div>

          <div class="v4-opt-row">
            <div class="v4-opt-group">
              <label>LEVEL</label>
              <div class="v4-pills">
                <button type="button" class="v4-pill ${snap.difficulty === 'rookie' ? 'is-on' : ''}" data-diff="rookie">ROOKIE</button>
                <button type="button" class="v4-pill ${snap.difficulty === 'street' ? 'is-on' : ''}" data-diff="street">STREET</button>
                <button type="button" class="v4-pill ${snap.difficulty === 'legend' ? 'is-on' : ''}" data-diff="legend">LEGEND</button>
              </div>
            </div>
            <div class="v4-opt-group">
              <label>BIG HEAD</label>
              <div class="v4-pills">
                <button type="button" class="v4-pill ${!snap.bigHead ? 'is-on' : ''}" data-bh="0">OFF</button>
                <button type="button" class="v4-pill ${snap.bigHead ? 'is-on' : ''}" data-bh="1">ON</button>
              </div>
            </div>
          </div>

          <button type="button" id="btn-tip-off" class="v4-play-btn">
            <canvas id="play-spray" width="360" height="96"></canvas>
            <span>CHECK BALL</span>
          </button>

          <p class="v4-controls-note">
            <kbd>WASD</kbd>/<kbd>ARROWS</kbd> Move · <kbd>SHIFT</kbd> Turbo · <kbd>C</kbd>/<kbd>E</kbd> Pass (Hold = Lob) · <kbd>X</kbd>/<kbd>SPACE</kbd> Shoot/Dunk · <kbd>Z</kbd>/<kbd>Q</kbd> Trick/Steal · <kbd>F</kbd> Gamebreaker
          </p>
        </aside>
      </div>
    `;

    const playSpray = this.root.querySelector<HTMLCanvasElement>('#play-spray');
    if (playSpray) drawSprayPlate(playSpray, '#d92638', 4);

    this.root.querySelectorAll<HTMLButtonElement>('[data-venue]').forEach((b) =>
      b.addEventListener('click', () => this.cb.onSelectVenue(b.dataset.venue as VenueId)),
    );
    this.root.querySelectorAll<HTMLButtonElement>('[data-squad]').forEach((b) =>
      b.addEventListener('click', () => this.cb.onSelectSquad(Number(b.dataset.squad) as SquadMode)),
    );
    this.root.querySelectorAll<HTMLButtonElement>('[data-target]').forEach((b) =>
      b.addEventListener('click', () => this.cb.onSelectTarget(Number(b.dataset.target) as TargetScore)),
    );
    this.root.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((b) =>
      b.addEventListener('click', () => this.cb.onSelectDifficulty(b.dataset.diff as DifficultyV4)),
    );
    this.root.querySelectorAll<HTMLButtonElement>('[data-bh]').forEach((b) =>
      b.addEventListener('click', () => {
        if ((b.dataset.bh === '1') !== snap.bigHead) this.cb.onToggleBigHead();
      }),
    );
    this.root.querySelector('#btn-tip-off')?.addEventListener('click', () => this.cb.onStartMatch());
  }

  private buildPlayShell(): void {
    this.root.innerHTML = `
      <div class="v4-score-stack">
        <div class="v4-plate">
          <canvas id="plate-you" width="290" height="78"></canvas>
          <span class="v4-plate-label">YOU</span>
          <strong class="v4-plate-num" id="v4-s0">0</strong>
        </div>
        <div class="v4-plate">
          <canvas id="plate-them" width="290" height="78"></canvas>
          <span class="v4-plate-label">THEM</span>
          <strong class="v4-plate-num" id="v4-s1">0</strong>
        </div>
      </div>

      <div class="v4-top-keys">
        <span><kbd>C</kbd> PASS</span>
        <span><kbd>X</kbd> SHOOT</span>
        <span><kbd>Z</kbd> TRICK</span>
        <span><kbd>SHIFT</kbd> TURBO</span>
      </div>

      <button type="button" id="btn-pause" class="v4-pause-circle" title="Pause">II</button>

      <div id="v4-clear-tip" class="v4-clear-tip hidden">TAKE IT BACK PAST THE ARC!</div>

      <div id="v4-tags" class="v4-tags"></div>

      <div id="v4-shot-meter" class="v4-shot-meter hidden">
        <div class="v4-sm-sweet" id="v4-sm-sweet"></div>
        <div class="v4-sm-fill" id="v4-sm-fill"></div>
      </div>

      <div id="v4-calls" class="v4-calls"></div>
      <div id="v4-big-slam" class="v4-big-slam hidden"></div>

      <div class="v4-gb-wrap">
        <div class="v4-gb-title">
          <span id="v4-gb-label">GAMEBREAKER</span>
          <small id="v4-combo-pill"></small>
        </div>
        <div class="v4-gb-bar">
          <canvas id="gb-bg" width="320" height="44"></canvas>
          <div class="v4-gb-fill" id="v4-gb-fill"></div>
        </div>
        <div class="v4-turbo-row">
          <span id="v4-user-name">SILK</span>
          <div class="v4-turbo-track"><div class="v4-turbo-fill" id="v4-turbo-fill"></div></div>
        </div>
      </div>
    `;

    const py = this.root.querySelector<HTMLCanvasElement>('#plate-you');
    const pt = this.root.querySelector<HTMLCanvasElement>('#plate-them');
    const gb = this.root.querySelector<HTMLCanvasElement>('#gb-bg');
    if (py) drawSprayPlate(py, '#1d4ed8', 2);
    if (pt) drawSprayPlate(pt, '#be123c', 2);
    if (gb) drawSprayPlate(gb, '#141218', 2);

    this.root.querySelector('#btn-pause')?.addEventListener('click', () => this.cb.onTogglePause());
  }

  private updatePlayValues(snap: SnapshotV4): void {
    const s0 = this.root.querySelector('#v4-s0');
    const s1 = this.root.querySelector('#v4-s1');
    if (s0) s0.textContent = String(snap.scores[0]);
    if (s1) s1.textContent = String(snap.scores[1]);

    const clearTip = this.root.querySelector('#v4-clear-tip');
    if (clearTip) clearTip.classList.toggle('hidden', !(snap.needClear && snap.possession === 0));

    // Gamebreaker bar & style combo
    const gbFill = this.root.querySelector<HTMLElement>('#v4-gb-fill');
    const gbLabel = this.root.querySelector('#v4-gb-label');
    const combo = this.root.querySelector('#v4-combo-pill');
    if (gbFill) {
      const pct = Math.min(100, snap.gbMeter[0]);
      gbFill.style.width = `${pct}%`;
      gbFill.classList.toggle('is-ready', snap.gbMeter[0] >= 100 || snap.gbActiveTeam === 0);
    }
    if (gbLabel) {
      gbLabel.textContent =
        snap.gbActiveTeam === 0
          ? 'GAMEBREAKER ACTIVE!'
          : snap.gbMeter[0] >= 100
            ? 'GAMEBREAKER READY [F]!'
            : 'GAMEBREAKER';
    }
    if (combo) {
      combo.textContent =
        snap.pendingStyle > 0 ? `+${snap.pendingStyle.toLocaleString()} ×${snap.comboMult}` : '';
    }

    const uName = this.root.querySelector('#v4-user-name');
    const uTurbo = this.root.querySelector<HTMLElement>('#v4-turbo-fill');
    if (uName) uName.textContent = snap.userOnFire ? `${snap.userName} 🔥` : snap.userName;
    if (uTurbo) uTurbo.style.width = `${Math.max(0, Math.min(100, snap.userTurbo))}%`;

    // Floating streetball teammate tags
    const tagsEl = this.root.querySelector('#v4-tags');
    if (tagsEl) {
      tagsEl.innerHTML = snap.tags
        .filter((t) => t.visible)
        .map(
          (t) => `
          <div class="v4-mate ${t.isTarget ? 'is-target' : ''}" style="left:${t.x.toFixed(0)}px;top:${t.y.toFixed(0)}px;">
            <b>${t.name}</b>
            ${t.sub ? `<span>${t.sub}</span>` : ''}
          </div>`,
        )
        .join('');
    }

    // Vertical streetball shot timing meter
    const sm = this.root.querySelector<HTMLElement>('#v4-shot-meter');
    const smSweet = this.root.querySelector<HTMLElement>('#v4-sm-sweet');
    const smFill = this.root.querySelector<HTMLElement>('#v4-sm-fill');
    if (sm && smSweet && smFill) {
      if (snap.shotMeter.visible) {
        sm.classList.remove('hidden');
        sm.style.left = `${snap.shotMeter.x.toFixed(0)}px`;
        sm.style.top = `${snap.shotMeter.y.toFixed(0)}px`;
        smSweet.style.bottom = `${Math.max(0, (snap.shotMeter.sweet - 0.08) * 100)}%`;
        smSweet.style.height = '16%';
        smFill.style.height = `${Math.min(100, snap.shotMeter.charge * 100)}%`;
      } else {
        sm.classList.add('hidden');
      }
    }

    // Feed callouts (top-right stack)
    const callsEl = this.root.querySelector('#v4-calls');
    if (callsEl) {
      callsEl.innerHTML = snap.callouts
        .map(
          (c) => `
          <div class="v4-call ${c.hot ? 'is-hot' : ''}">
            <strong>${c.title}</strong>
            ${c.subtitle ? `<small>${c.subtitle}</small>` : ''}
          </div>`,
        )
        .join('');
    }

    // Big wildstyle center slam callout
    const bigEl = this.root.querySelector<HTMLElement>('#v4-big-slam');
    if (bigEl) {
      if (snap.bigSlam) {
        const w = BIG_WORDS[snap.bigSlam.key];
        if (this.lastBigId !== snap.bigSlam.id && w) {
          this.lastBigId = snap.bigSlam.id;
          bigEl.innerHTML = `<span style="--c1:${w.top};--c2:${w.bot};">${w.text}</span>`;
          bigEl.classList.remove('hidden');
          bigEl.classList.remove('pop');
          void bigEl.offsetWidth;
          bigEl.classList.add('pop');
        }
      } else {
        bigEl.classList.add('hidden');
      }
    }
  }

  private renderPause(snap: SnapshotV4): void {
    this.root.innerHTML = `
      <div class="v4-modal-backdrop">
        <div class="v4-pause-menu">
          <h2 class="v4-pause-title">PAUSED</h2>
          <button type="button" id="btn-resume" class="v4-spray-btn">
            <canvas id="resume-spray" width="280" height="78"></canvas>
            <span>RESUME</span>
          </button>
          <button type="button" id="btn-mute" class="v4-menu-link">SOUND ${snap.muted ? 'OFF' : 'ON'}</button>
          <button type="button" id="btn-bh" class="v4-menu-link">BIG HEAD ${snap.bigHead ? 'ON' : 'OFF'}</button>
          <button type="button" id="btn-menu" class="v4-menu-link">QUIT TO MENU</button>
          <p class="v4-ver-tag">STREET LEGENDS v4.0</p>
        </div>
      </div>
    `;
    const rs = this.root.querySelector<HTMLCanvasElement>('#resume-spray');
    if (rs) drawSprayPlate(rs, '#dc2626', 3);

    this.root.querySelector('#btn-resume')?.addEventListener('click', () => this.cb.onTogglePause());
    this.root.querySelector('#btn-mute')?.addEventListener('click', () => this.cb.onToggleMute());
    this.root.querySelector('#btn-bh')?.addEventListener('click', () => this.cb.onToggleBigHead());
    this.root.querySelector('#btn-menu')?.addEventListener('click', () => this.cb.onReturnTitle());
  }

  private renderGameOver(snap: SnapshotV4): void {
    const won = snap.winner === 0;
    this.root.innerHTML = `
      <div class="v4-modal-backdrop">
        <div class="v4-pause-menu">
          <h2 class="v4-pause-title">${won ? 'YOU RUN THE COURT!' : 'COURT LOST'}</h2>
          <p class="v4-final-score">${snap.scores[0]} — ${snap.scores[1]}</p>
          <p class="v4-stat-line">DUNKS ${snap.stats.dunks[0]} · ANKLES ${snap.stats.ankles[0]} · BLOCKS ${snap.stats.blocks[0]} · STEALS ${snap.stats.steals[0]}</p>
          <button type="button" id="btn-rematch" class="v4-spray-btn">
            <canvas id="rematch-spray" width="280" height="78"></canvas>
            <span>RUN IT BACK</span>
          </button>
          <button type="button" id="btn-menu" class="v4-menu-link">MAIN MENU</button>
        </div>
      </div>
    `;
    const rs = this.root.querySelector<HTMLCanvasElement>('#rematch-spray');
    if (rs) drawSprayPlate(rs, won ? '#16a34a' : '#dc2626', 3);
    this.root.querySelector('#btn-rematch')?.addEventListener('click', () => this.cb.onStartMatch());
    this.root.querySelector('#btn-menu')?.addEventListener('click', () => this.cb.onReturnTitle());
  }
}
