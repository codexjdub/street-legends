import { CONTROL_LEGENDS, CONTROL_PRESET_ORDER } from '../engine/InputManager';
import { COURT_ORDER, COURTS, ROSTER } from '../roster';
import { ControlPreset, CourtId, Difficulty, GameMode, GameSnapshot, SquadSize } from '../types';

export interface HUDCallbacks {
  onSelectCourt: (id: CourtId) => void;
  onSelectDifficulty: (d: Difficulty) => void;
  onSelectMode: (m: GameMode) => void;
  onSelectSquadSize: (s: SquadSize) => void;
  onToggleBigHead: () => void;
  onSelectControlPreset: (p: ControlPreset) => void;
  onCycleControlPreset: () => void;
  onStartMatch: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleControls: () => void;
  onReturnTitle: () => void;
}

export class StreetHUD {
  private root: HTMLElement;
  private cb: HUDCallbacks;
  private lastPhase = '';
  private lastCourt = '';
  private lastDiff = '';
  private lastMode = '';
  private lastSquad: SquadSize | 0 = 0;
  private lastBigHead = false;
  private lastPreset = '';

  constructor(root: HTMLElement, cb: HUDCallbacks) {
    this.root = root;
    this.cb = cb;
  }

  render(snap: GameSnapshot): void {
    const keyChanged =
      this.lastPhase !== snap.phase ||
      this.lastCourt !== snap.courtId ||
      this.lastDiff !== snap.difficulty ||
      this.lastMode !== snap.gameMode ||
      this.lastSquad !== snap.squadSize ||
      this.lastBigHead !== snap.bigHeadMode ||
      this.lastPreset !== snap.controlPreset;

    if (snap.phase === 'TITLE') {
      if (keyChanged) {
        this.renderTitle(snap);
        this.syncKeys(snap);
      }
      return;
    }

    if (snap.phase === 'PAUSED') {
      if (keyChanged) {
        this.renderPause(snap);
        this.syncKeys(snap);
      }
      return;
    }

    if (snap.phase === 'GAMEOVER') {
      if (keyChanged) {
        this.renderGameOver(snap);
        this.syncKeys(snap);
      }
      return;
    }

    const shellNeedsRebuild =
      this.lastPhase !== snap.phase || this.lastPreset !== snap.controlPreset;
    if (shellNeedsRebuild) {
      this.root.innerHTML = this.buildGameplayShell(snap.controlPreset);
      this.bindGameplayButtons();
      this.syncKeys(snap);
    } else if (keyChanged) {
      this.syncKeys(snap);
    }

    this.updateGameplayValues(snap);
  }

  private syncKeys(snap: GameSnapshot): void {
    this.lastPhase = snap.phase;
    this.lastCourt = snap.courtId;
    this.lastDiff = snap.difficulty;
    this.lastMode = snap.gameMode;
    this.lastSquad = snap.squadSize;
    this.lastBigHead = snap.bigHeadMode;
    this.lastPreset = snap.controlPreset;
  }

  private renderTitle(snap: GameSnapshot): void {
    const legend = CONTROL_LEGENDS[snap.controlPreset];
    const courtCards = COURT_ORDER.map((id) => {
      const c = COURTS[id];
      const active = snap.courtId === id ? 'is-active' : '';
      return `
        <button type="button" class="court-card ${active}" data-court="${id}">
          <span class="court-thumb" style="background-image: url('./assets/courts/${id}.jpg');"></span>
          <span class="court-meta">
            <strong>${c.name}</strong>
            <small>${c.subtitle}</small>
          </span>
        </button>
      `;
    }).join('');

    const presetButtons = CONTROL_PRESET_ORDER.map((p) => {
      const info = CONTROL_LEGENDS[p];
      return `<button type="button" class="seg-btn ${snap.controlPreset === p ? 'is-active' : ''}" data-preset="${p}">${info.shortName}</button>`;
    }).join('');

    const team0 = ROSTER.filter((p) => p.team === 0);
    const rck = snap.squadSize === 1 ? [team0[1]] : team0.slice(0, snap.squadSize);
    const squadHTML = rck
      .map(
        (p) => `
        <div class="squad-chip">
          <span class="chip-num">#${p.number}</span>
          <span class="chip-info"><strong>${p.name}</strong><small>${p.role}</small></span>
        </div>`,
      )
      .join('');

    this.root.innerHTML = `
      <div class="title-overlay">
        <section class="title-panel">
          <div class="brand-lockup">
            <p class="eyebrow">${snap.squadSize === 1 ? '1-ON-1 BLACKTOP SHOWDOWN · V3.0' : snap.squadSize === 2 ? '2-ON-2 JAM × STREET ARCADE · V3.0' : '3-ON-3 STREET LEGENDS · V3.0'}</p>
            <h1 class="game-title">STREET LEGENDS</h1>
          </div>

          <div class="picker-block">
            <span class="picker-label">COURT</span>
            <div class="court-grid court-grid-4">${courtCards}</div>
          </div>

          <div class="picker-row">
            <div class="picker-block">
              <span class="picker-label">SQUAD</span>
              <div class="seg-group">
                <button type="button" class="seg-btn ${snap.squadSize === 1 ? 'is-active' : ''}" data-squad="1">1V1</button>
                <button type="button" class="seg-btn ${snap.squadSize === 2 ? 'is-active' : ''}" data-squad="2">2V2 JAM</button>
                <button type="button" class="seg-btn ${snap.squadSize === 3 ? 'is-active' : ''}" data-squad="3">3V3 STREET</button>
              </div>
            </div>
            <div class="picker-block">
              <span class="picker-label">BIG HEAD MODE</span>
              <div class="seg-group">
                <button type="button" class="seg-btn ${!snap.bigHeadMode ? 'is-active' : ''}" data-bighead="off">OFF</button>
                <button type="button" class="seg-btn ${snap.bigHeadMode ? 'is-active' : ''}" data-bighead="on">ON</button>
              </div>
            </div>
          </div>

          <div class="picker-row">
            <div class="picker-block">
              <span class="picker-label">TARGET</span>
              <div class="seg-group">
                <button type="button" class="seg-btn ${snap.gameMode === 'pickup11' ? 'is-active' : ''}" data-mode="pickup11">TO 11</button>
                <button type="button" class="seg-btn ${snap.gameMode === 'street21' ? 'is-active' : ''}" data-mode="street21">TO 21</button>
              </div>
            </div>
            <div class="picker-block">
              <span class="picker-label">LEVEL</span>
              <div class="seg-group">
                <button type="button" class="seg-btn ${snap.difficulty === 'rookie' ? 'is-active' : ''}" data-diff="rookie">ROOKIE</button>
                <button type="button" class="seg-btn ${snap.difficulty === 'street' ? 'is-active' : ''}" data-diff="street">STREET</button>
                <button type="button" class="seg-btn ${snap.difficulty === 'legend' ? 'is-active' : ''}" data-diff="legend">LEGEND</button>
              </div>
            </div>
          </div>

          <div class="picker-block">
            <span class="picker-label">CONTROLS</span>
            <div class="seg-group">${presetButtons}</div>
          </div>

          <div class="squad-strip ${snap.squadSize === 2 ? 'squad-strip-2' : ''}">${squadHTML}</div>

          <div class="title-actions">
            <button type="button" id="btn-tip-off" class="btn-primary">TIP OFF</button>
          </div>
          <p class="title-hint">${legend.hintText} · Turbo+Steal = Hard Shove</p>
        </section>
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('[data-court]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onSelectCourt(btn.dataset.court as CourtId));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-squad]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onSelectSquadSize(Number(btn.dataset.squad) as SquadSize));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-bighead]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const want = btn.dataset.bighead === 'on';
        if (want !== snap.bigHeadMode) this.cb.onToggleBigHead();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onSelectMode(btn.dataset.mode as GameMode));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onSelectDifficulty(btn.dataset.diff as Difficulty));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onSelectControlPreset(btn.dataset.preset as ControlPreset));
    });
    this.root.querySelector('#btn-tip-off')?.addEventListener('click', () => this.cb.onStartMatch());
  }

  private buildGameplayShell(preset: ControlPreset): string {
    const legend = CONTROL_LEGENDS[preset];
    const itemsHtml = legend.items.map((it) => `<span><kbd>${it.k}</kbd> ${it.label}</span>`).join('');
    return `
      <div class="hud-top">
        <div class="scorebug">
          <div class="sb-side sb-rck">
            <span class="sb-team">RUCKER</span>
            <span class="sb-score" id="sb-score-0">0</span>
            <span class="sb-poss" id="sb-poss-0"></span>
          </div>
          <div class="sb-mid">
            <span class="sb-target" id="sb-target">TO 21</span>
            <span class="sb-gb-status" id="sb-gb-status"></span>
          </div>
          <div class="sb-side sb-blt">
            <span class="sb-poss" id="sb-poss-1"></span>
            <span class="sb-score" id="sb-score-1">0</span>
            <span class="sb-team">BLACKTOP</span>
          </div>
          <div class="gb-bars">
            <div class="gb-track"><div class="gb-fill gb-fill-0" id="gb-fill-0"></div></div>
            <div class="gb-track"><div class="gb-fill gb-fill-1" id="gb-fill-1"></div></div>
          </div>
        </div>
      </div>

      <div id="l2-banner" class="l2-banner hidden"></div>

      <div id="shot-meter" class="shot-meter hidden">
        <div class="sm-track">
          <div class="sm-sweet" id="sm-sweet"></div>
          <div class="sm-needle" id="sm-needle"></div>
        </div>
      </div>
      <div id="shot-feedback" class="shot-feedback hidden"></div>

      <div class="hud-bottom-left">
        <div id="trick-pill" class="trick-pill hidden">
          <strong id="trick-pts">+0</strong>
          <span id="trick-mult">×1</span>
          <small id="trick-label"></small>
        </div>
        <div class="player-card" id="player-card">
          <div class="pc-head">
            <span class="pc-num" id="pc-num">#1</span>
            <span class="pc-name" id="pc-name">SILK</span>
            <span class="pc-role" id="pc-role">OFFENSE</span>
          </div>
          <div class="turbo-track">
            <div class="turbo-fill" id="turbo-fill"></div>
          </div>
        </div>
      </div>

      <div class="hud-bottom-right">
        <div id="controls-bar" class="controls-bar">${itemsHtml}</div>
        <div class="hud-icon-row">
          <button type="button" id="btn-bighead" class="icon-btn" title="Toggle Big Head Mode">BIG HEAD</button>
          <button type="button" id="btn-ctrl" class="icon-btn" title="Switch Control Preset">CTRL</button>
          <button type="button" id="btn-mute" class="icon-btn" title="Mute Audio (M)">AUDIO</button>
          <button type="button" id="btn-help" class="icon-btn" title="Toggle Controls (H)">KEYS</button>
          <button type="button" id="btn-pause" class="icon-btn" title="Pause (Esc)">PAUSE</button>
        </div>
      </div>
    `;
  }

  private bindGameplayButtons(): void {
    this.root.querySelector('#btn-bighead')?.addEventListener('click', () => this.cb.onToggleBigHead());
    this.root.querySelector('#btn-ctrl')?.addEventListener('click', () => this.cb.onCycleControlPreset());
    this.root.querySelector('#btn-mute')?.addEventListener('click', () => this.cb.onToggleMute());
    this.root.querySelector('#btn-help')?.addEventListener('click', () => this.cb.onToggleControls());
    this.root.querySelector('#btn-pause')?.addEventListener('click', () => this.cb.onTogglePause());
  }

  private updateGameplayValues(snap: GameSnapshot): void {
    const legend = CONTROL_LEGENDS[snap.controlPreset];
    const s0 = this.root.querySelector('#sb-score-0');
    const s1 = this.root.querySelector('#sb-score-1');
    if (s0) s0.textContent = String(snap.scores[0]);
    if (s1) s1.textContent = String(snap.scores[1]);

    const t = this.root.querySelector('#sb-target');
    if (t) t.textContent = `${snap.squadSize}V${snap.squadSize} · TO ${snap.targetScore}`;

    const p0 = this.root.querySelector('#sb-poss-0');
    const p1 = this.root.querySelector('#sb-poss-1');
    p0?.classList.toggle('on', snap.possession === 0);
    p1?.classList.toggle('on', snap.possession === 1);

    const f0 = this.root.querySelector<HTMLElement>('#gb-fill-0');
    const f1 = this.root.querySelector<HTMLElement>('#gb-fill-1');
    if (f0) {
      f0.style.width = `${Math.min(100, snap.gbMeter[0] / 2)}%`;
      f0.classList.toggle('ready', snap.gbMeter[0] >= 100);
      f0.classList.toggle('pocketed', snap.gbMeter[0] >= 200);
    }
    if (f1) {
      f1.style.width = `${Math.min(100, snap.gbMeter[1] / 2)}%`;
      f1.classList.toggle('ready', snap.gbMeter[1] >= 100);
      f1.classList.toggle('pocketed', snap.gbMeter[1] >= 200);
    }

    const gbStatus = this.root.querySelector('#sb-gb-status');
    if (gbStatus) {
      if (snap.firePlayerName) {
        gbStatus.textContent = `🔥 ${snap.firePlayerName} ON FIRE!`;
      } else if (snap.gbActiveTeam === 0) {
        gbStatus.textContent = snap.gbActiveLevel === 2 ? 'LV.2 ACTIVE!' : `GB ${Math.ceil(snap.gbTimer)}s`;
      } else if (snap.gbMeter[0] >= 200) {
        gbStatus.textContent = `LV.2 [${legend.gbKey}]!`;
      } else if (snap.gbMeter[0] >= 100) {
        gbStatus.textContent = `GB READY [${legend.gbKey}]`;
      } else {
        gbStatus.textContent = '';
      }
    }

    const l2 = this.root.querySelector<HTMLElement>('#l2-banner');
    if (l2) {
      l2.classList.toggle('hidden', snap.phase !== 'GAMEBREAKER_L2');
      if (snap.phase === 'GAMEBREAKER_L2') l2.textContent = snap.l2BannerText;
    }

    const pcNum = this.root.querySelector('#pc-num');
    const pcName = this.root.querySelector('#pc-name');
    const pcRole = this.root.querySelector('#pc-role');
    const turbo = this.root.querySelector<HTMLElement>('#turbo-fill');
    const card = this.root.querySelector('#player-card');
    if (pcNum) pcNum.textContent = `#${snap.controlledPlayer.number}`;
    if (pcName) pcName.textContent = snap.controlledPlayer.name;
    if (pcRole) {
      pcRole.textContent = snap.controlledPlayer.isOnFire
        ? '🔥 ON FIRE!'
        : snap.controlledPlayer.isHeatingUp
          ? 'HEATING UP'
          : snap.controlledPlayer.onOffense
            ? 'OFFENSE'
            : 'DEFENSE';
    }
    card?.classList.toggle('is-on-fire', snap.controlledPlayer.isOnFire);
    if (turbo) turbo.style.width = `${snap.controlledPlayer.turbo}%`;

    const trickPill = this.root.querySelector('#trick-pill');
    if (trickPill) {
      trickPill.classList.toggle('hidden', snap.pendingTrickPoints <= 0);
      const tp = this.root.querySelector('#trick-pts');
      const tm = this.root.querySelector('#trick-mult');
      const tl = this.root.querySelector('#trick-label');
      if (tp) tp.textContent = `+${snap.pendingTrickPoints.toLocaleString()}`;
      if (tm) tm.textContent = `×${snap.trickMultiplier}`;
      if (tl) tl.textContent = snap.trickComboLabel;
    }

    const sm = this.root.querySelector<HTMLElement>('#shot-meter');
    const sweet = this.root.querySelector<HTMLElement>('#sm-sweet');
    const needle = this.root.querySelector<HTMLElement>('#sm-needle');
    if (sm && sweet && needle) {
      sm.classList.toggle('hidden', !snap.shotMeter.visible);
      if (snap.shotMeter.visible) {
        sm.style.left = `${snap.shotMeter.screenX}%`;
        sm.style.top = `${snap.shotMeter.screenY}%`;
        sweet.style.bottom = `${(snap.shotMeter.sweetCenter - snap.shotMeter.sweetWidth * 0.5) * 100}%`;
        sweet.style.height = `${snap.shotMeter.sweetWidth * 100}%`;
        needle.style.bottom = `${snap.shotMeter.value * 100}%`;
      }
    }

    const fb = this.root.querySelector<HTMLElement>('#shot-feedback');
    if (fb) {
      const showFb = snap.shotMeter.feedbackTimer > 0 && snap.shotMeter.feedback !== '';
      fb.classList.toggle('hidden', !showFb);
      if (showFb) {
        fb.textContent = snap.shotMeter.feedback;
        fb.dataset.kind = snap.shotMeter.feedback;
      }
    }

    const cbBar = this.root.querySelector('#controls-bar');
    cbBar?.classList.toggle('hidden', !snap.showControls);
    const muteBtn = this.root.querySelector('#btn-mute');
    if (muteBtn) muteBtn.textContent = snap.audioMuted ? 'MUTED' : 'AUDIO';
    const bhBtn = this.root.querySelector('#btn-bighead');
    if (bhBtn) {
      bhBtn.textContent = snap.bigHeadMode ? 'BIG HEAD: ON' : 'BIG HEAD';
      bhBtn.classList.toggle('is-active', snap.bigHeadMode);
    }
  }

  private renderPause(snap: GameSnapshot): void {
    const presetButtons = CONTROL_PRESET_ORDER.map((p) => {
      const info = CONTROL_LEGENDS[p];
      return `<button type="button" class="seg-btn ${snap.controlPreset === p ? 'is-active' : ''}" data-preset="${p}">${info.shortName}</button>`;
    }).join('');

    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2>PAUSED</h2>
          <p class="modal-sub">${COURTS[snap.courtId].name} · ${snap.squadSize}V${snap.squadSize} · ${snap.scores[0]} — ${snap.scores[1]}</p>
          <div class="picker-block" style="text-align:left">
            <span class="picker-label">BIG HEAD MODE</span>
            <div class="seg-group">
              <button type="button" class="seg-btn ${!snap.bigHeadMode ? 'is-active' : ''}" data-bighead="off">OFF</button>
              <button type="button" class="seg-btn ${snap.bigHeadMode ? 'is-active' : ''}" data-bighead="on">ON</button>
            </div>
          </div>
          <div class="picker-block" style="text-align:left">
            <span class="picker-label">CONTROLS</span>
            <div class="seg-group">${presetButtons}</div>
          </div>
          <div class="modal-actions">
            <button type="button" id="btn-resume" class="btn-primary">RESUME</button>
            <button type="button" id="btn-restart" class="btn-secondary">RESTART</button>
            <button type="button" id="btn-menu" class="btn-secondary">CHANGE COURT</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelectorAll<HTMLButtonElement>('[data-bighead]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const want = btn.dataset.bighead === 'on';
        if (want !== snap.bigHeadMode) this.cb.onToggleBigHead();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onSelectControlPreset(btn.dataset.preset as ControlPreset));
    });
    this.root.querySelector('#btn-resume')?.addEventListener('click', () => this.cb.onTogglePause());
    this.root.querySelector('#btn-restart')?.addEventListener('click', () => this.cb.onStartMatch());
    this.root.querySelector('#btn-menu')?.addEventListener('click', () => this.cb.onReturnTitle());
  }

  private renderGameOver(snap: GameSnapshot): void {
    const won = snap.winner === 0;
    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card victory-card">
          <p class="eyebrow">${COURTS[snap.courtId].name}</p>
          <h2>${won ? 'RUCKER KINGS WIN!' : 'BLACKTOP TAKES IT'}</h2>
          <div class="final-score">
            <span class="fs-rck">${snap.scores[0]}</span>
            <span class="fs-dash">—</span>
            <span class="fs-blt">${snap.scores[1]}</span>
          </div>
          <div class="stats-grid">
            <div><small>DUNKS</small><strong>${snap.stats.dunks[0]}</strong></div>
            <div><small>ANKLE BREAKERS</small><strong>${snap.stats.ankleBreakers[0]}</strong></div>
            <div><small>BLOCKS</small><strong>${snap.stats.blocks[0]}</strong></div>
            <div><small>GAMEBREAKERS</small><strong>${snap.stats.gamebreakers[0]}</strong></div>
            <div><small>MAX CHAIN</small><strong>×${Math.max(1, snap.stats.maxTrickChain)}</strong></div>
            <div><small>TRICK PTS</small><strong>${snap.stats.totalTrickPoints.toLocaleString()}</strong></div>
          </div>
          <div class="modal-actions">
            <button type="button" id="btn-rematch" class="btn-primary">REMATCH</button>
            <button type="button" id="btn-change-court" class="btn-secondary">CHANGE COURT</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#btn-rematch')?.addEventListener('click', () => this.cb.onStartMatch());
    this.root.querySelector('#btn-change-court')?.addEventListener('click', () => this.cb.onReturnTitle());
  }
}
