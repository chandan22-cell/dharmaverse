import {
  ASTRA_LIST,
  BLOCK_LIST,
  FORMATION_LABELS,
  type HudSnapshot,
  type RealmId,
} from '../game/types';

export interface HudCallbacks {
  onSelectRealm: (realm: RealmId) => void;
  onSwitchRealm: () => void;
  onToggleMute: () => void;
  onToggleBuild: () => void;
  onCallFormation: () => void;
  onInteractQuest: () => void;
  onSelectQuestChoice: (choiceId: string) => void;
  onCloseQuest: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export class GameHud {
  private root: HTMLElement;
  private titleOverlay: HTMLElement;
  private hudLayer: HTMLElement;
  private realmNameEl: HTMLElement;
  private realmSubEl: HTMLElement;
  private hpFillEl: HTMLElement;
  private energyFillEl: HTMLElement;
  private mountChipEl: HTMLElement;
  private buildChipEl: HTMLElement;
  private formChipEl: HTMLElement;
  private dharmaEl: HTMLElement;
  private waveEl: HTMLElement;
  private enemiesEl: HTMLElement;
  private muteBtnEl: HTMLButtonElement;
  private bossPanelEl: HTMLElement;
  private bossTitleEl: HTMLElement;
  private bossFillEl: HTMLElement;
  private hotbarEl: HTMLElement;
  private toastEl: HTMLElement;
  private questPromptEl: HTMLButtonElement;
  private questModalEl: HTMLElement;
  private questLandmarkEl: HTMLElement;
  private questTitleEl: HTMLElement;
  private questTextEl: HTMLElement;
  private questChoicesEl: HTMLElement;
  private armyChipEl: HTMLElement;
  private questChipEl: HTMLElement;
  private lastQuestModalId = '';
  private reticleEl: HTMLElement;
  private modalEl: HTMLElement;
  private modalTitleEl: HTMLElement;
  private modalBodyEl: HTMLElement;
  private radarCanvas: HTMLCanvasElement;
  private radarCtx: CanvasRenderingContext2D;
  private lastHotbarKey = '';

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.root.innerHTML = `
      <div class="title-overlay hud-interactive" id="title-overlay">
        <div class="title-kicker">Dual-Epic 3D Action Sandbox</div>
        <h1 class="title-main">DHARMAVERSE</h1>
        <p class="title-sub">
          Seamless open-world traversal &amp; royal chariots, floating voxel fortress building,
          divine Astra combat, and live Shankha army formations across both timeless epics.
        </p>
        <div class="realm-cards">
          <button class="realm-card ramayan" data-realm="ramayan" type="button">
            <span class="realm-badge">Realm I · Coastal Epic</span>
            <h2>RAMAYAN</h2>
            <p>Build <strong>Ram Setu</strong> across turquoise waves, ride the golden chariot, rally Vanaras, and besiege Lanka's obsidian citadel.</p>
          </button>
          <button class="realm-card mahabharat" data-realm="mahabharat" type="button">
            <span class="realm-badge">Realm II · Dawn Battlefield</span>
            <h2>MAHABHARAT</h2>
            <p>Charge through rotating <strong>Chakravyuh</strong> rings on Kurukshetra, command Pandava formations, and defeat the Maharathi boss.</p>
          </button>
        </div>
        <div class="title-controls-strip">
          <span><span class="kbd">WASD</span>Move</span>
          <span><span class="kbd">Click</span>Fire Astra / Place Block</span>
          <span><span class="kbd">Q</span>Cycle Astra</span>
          <span><span class="kbd">E</span>Chariot</span>
          <span><span class="kbd">B</span>Build Mode</span>
          <span><span class="kbd">F</span>Shankha Formation</span>
          <span><span class="kbd">Tab</span>Switch Realm</span>
        </div>
      </div>

      <div class="hud-layer hidden" id="hud-layer">
        <div class="hud-top-left">
          <div class="hud-panel realm-header">
            <div class="realm-header-top">
              <div>
                <div class="realm-name" id="hud-realm-name">RAMAYAN</div>
                <div class="realm-subtitle" id="hud-realm-sub">Bridge to Lanka</div>
              </div>
              <button class="btn-hud hud-interactive" id="btn-switch-realm" type="button">Tab · Switch</button>
            </div>
            <div class="bar-group">
              <div class="bar-row">
                <span class="bar-label">Prana</span>
                <div class="bar-track"><div class="bar-fill hp" id="bar-hp" style="width:100%"></div></div>
              </div>
              <div class="bar-row">
                <span class="bar-label">Astra</span>
                <div class="bar-track"><div class="bar-fill energy" id="bar-energy" style="width:100%"></div></div>
              </div>
            </div>
          </div>
          <div class="status-chips">
            <span class="chip" id="chip-mount">On Foot</span>
            <span class="chip" id="chip-build">Combat Mode</span>
            <span class="chip" id="chip-formation">Follow Guard</span>
            <span class="chip" id="chip-army">Army 0</span>
            <span class="chip" id="chip-quests">Quests 0/2</span>
          </div>
        </div>

        <div class="hud-panel hud-boss hidden" id="hud-boss">
          <div class="boss-title" id="boss-title">Boss</div>
          <div class="boss-bar-track">
            <div class="boss-bar-fill" id="boss-fill" style="width:100%"></div>
          </div>
        </div>

        <div class="hud-top-right">
          <div class="hud-panel stats-box">
            <div class="stat-item">
              <div class="stat-label">Dharma</div>
              <div class="stat-value" id="stat-dharma">0</div>
            </div>
            <div class="stat-item">
              <div class="stat-label">Wave</div>
              <div class="stat-value" id="stat-wave">1</div>
            </div>
            <div class="stat-item">
              <div class="stat-label">Foes</div>
              <div class="stat-value" id="stat-enemies">0</div>
            </div>
          </div>
          <div class="quick-actions hud-interactive">
            <button class="btn-hud" id="btn-build" type="button">B · Build</button>
            <button class="btn-hud" id="btn-formation" type="button">F · Shankha</button>
            <button class="btn-hud" id="btn-mute" type="button">M · Audio</button>
          </div>
        </div>

        <div class="hud-bottom-left">
          <div class="radar-frame">
            <canvas id="radar-canvas" width="148" height="148"></canvas>
          </div>
          <div class="radar-legend">Dharma Radar · N</div>
        </div>

        <div class="hud-bottom-center">
          <button class="quest-prompt hud-interactive hidden" id="quest-prompt" type="button">G · Converse</button>
          <div class="banner-toast" id="banner-toast"></div>
          <div class="hud-panel hotbar" id="hotbar"></div>
        </div>

        <div class="hud-panel hud-bottom-right">
          <div class="controls-title">Controls</div>
          <div><span class="kbd">WASD</span>Move / Drive &nbsp;<span class="kbd">Shift</span>Boost</div>
          <div><span class="kbd">Space</span>Jump &nbsp;<span class="kbd">E</span>Royal Chariot</div>
          <div><span class="kbd">Click</span>Fire Astra &nbsp;<span class="kbd">Q</span>Next Astra</div>
          <div><span class="kbd">B</span>Build Mode &nbsp;<span class="kbd">1-3</span>Material</div>
          <div><span class="kbd">G</span>Quest Shrine &nbsp;<span class="kbd">R-Click</span>Pulse</div>
          <div><span class="kbd">F</span>Formation &nbsp;<span class="kbd">Tab</span>Realm</div>
        </div>

        <div class="reticle" id="reticle">
          <div class="reticle-core"></div>
        </div>
      </div>

      <div class="modal-backdrop hidden hud-interactive" id="quest-modal">
        <div class="modal-card quest-modal-card">
          <div class="quest-kicker" id="quest-landmark">Landmark</div>
          <h2 id="quest-title">Dharma Choice</h2>
          <p id="quest-text"></p>
          <div class="quest-choices" id="quest-choices"></div>
          <button class="btn-secondary quest-close-btn" id="btn-quest-close" type="button">Decide Later</button>
        </div>
      </div>

      <div class="modal-backdrop hidden hud-interactive" id="modal-backdrop">
        <div class="modal-card">
          <h2 id="modal-title">Victory</h2>
          <p id="modal-body"></p>
          <div class="modal-buttons">
            <button class="btn-primary" id="btn-restart" type="button">Play Again</button>
            <button class="btn-secondary" id="btn-return-title" type="button">Switch Realm</button>
          </div>
        </div>
      </div>
    `;

    this.titleOverlay = this.q('#title-overlay');
    this.hudLayer = this.q('#hud-layer');
    this.realmNameEl = this.q('#hud-realm-name');
    this.realmSubEl = this.q('#hud-realm-sub');
    this.hpFillEl = this.q('#bar-hp');
    this.energyFillEl = this.q('#bar-energy');
    this.mountChipEl = this.q('#chip-mount');
    this.buildChipEl = this.q('#chip-build');
    this.formChipEl = this.q('#chip-formation');
    this.dharmaEl = this.q('#stat-dharma');
    this.waveEl = this.q('#stat-wave');
    this.enemiesEl = this.q('#stat-enemies');
    this.muteBtnEl = this.q('#btn-mute') as HTMLButtonElement;
    this.bossPanelEl = this.q('#hud-boss');
    this.bossTitleEl = this.q('#boss-title');
    this.bossFillEl = this.q('#boss-fill');
    this.hotbarEl = this.q('#hotbar');
    this.toastEl = this.q('#banner-toast');
    this.questPromptEl = this.q('#quest-prompt') as HTMLButtonElement;
    this.questModalEl = this.q('#quest-modal');
    this.questLandmarkEl = this.q('#quest-landmark');
    this.questTitleEl = this.q('#quest-title');
    this.questTextEl = this.q('#quest-text');
    this.questChoicesEl = this.q('#quest-choices');
    this.armyChipEl = this.q('#chip-army');
    this.questChipEl = this.q('#chip-quests');
    this.reticleEl = this.q('#reticle');
    this.modalEl = this.q('#modal-backdrop');
    this.modalTitleEl = this.q('#modal-title');
    this.modalBodyEl = this.q('#modal-body');
    this.radarCanvas = this.q('#radar-canvas') as HTMLCanvasElement;
    const rCtx = this.radarCanvas.getContext('2d');
    if (!rCtx) throw new Error('Could not acquire 2D context for radar.');
    this.radarCtx = rCtx;

    this.titleOverlay.querySelectorAll<HTMLButtonElement>('[data-realm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const realm = btn.dataset.realm as RealmId;
        callbacks.onSelectRealm(realm);
      });
    });

    this.q('#btn-switch-realm').addEventListener('click', () => callbacks.onSwitchRealm());
    this.q('#btn-build').addEventListener('click', () => callbacks.onToggleBuild());
    this.q('#btn-formation').addEventListener('click', () => callbacks.onCallFormation());
    this.q('#btn-mute').addEventListener('click', () => callbacks.onToggleMute());
    this.q('#btn-restart').addEventListener('click', () => callbacks.onRestart());
    this.q('#btn-return-title').addEventListener('click', () => callbacks.onReturnTitle());
    this.questPromptEl.addEventListener('click', () => callbacks.onInteractQuest());
    this.q('#btn-quest-close').addEventListener('click', () => callbacks.onCloseQuest());
    this.questChoicesEl.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-choice-id]');
      if (btn?.dataset.choiceId) {
        callbacks.onSelectQuestChoice(btn.dataset.choiceId);
      }
    });
  }

  private q(selector: string): HTMLElement {
    const el = this.root.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(`Missing HUD element: ${selector}`);
    return el;
  }

  update(snap: HudSnapshot): void {
    this.titleOverlay.classList.toggle('hidden', snap.mode !== 'title');
    this.hudLayer.classList.toggle('hidden', snap.mode === 'title');

    this.realmNameEl.textContent = snap.realmTitle;
    this.realmSubEl.textContent = snap.realmSubtitle;
    this.hpFillEl.style.width = `${Math.max(0, (snap.hp / snap.maxHp) * 100)}%`;
    this.energyFillEl.style.width = `${Math.max(0, (snap.energy / snap.maxEnergy) * 100)}%`;

    this.mountChipEl.textContent = snap.mounted ? 'Royal Chariot' : 'On Foot';
    this.mountChipEl.classList.toggle('active', snap.mounted);

    this.buildChipEl.textContent = snap.buildMode
      ? `Build · ${snap.blocksPlaced} Placed`
      : 'Combat Mode';
    this.buildChipEl.classList.toggle('active', snap.buildMode);

    this.formChipEl.textContent = `${FORMATION_LABELS[snap.formation]} (${snap.alliesAlive})`;
    this.armyChipEl.textContent = `Ranks ${snap.instancedArmyCount}`;
    this.questChipEl.textContent = `Quests ${snap.questsCompleted}/${snap.questsTotal}`;
    this.questChipEl.classList.toggle('active', snap.questsCompleted === snap.questsTotal && snap.questsTotal > 0);

    // Nearby Quest Beacon prompt
    const showPrompt = snap.mode === 'playing' && Boolean(snap.nearbyQuest);
    this.questPromptEl.classList.toggle('hidden', !showPrompt);
    if (showPrompt && snap.nearbyQuest) {
      this.questPromptEl.textContent = `G · ${snap.nearbyQuest.landmarkName}`;
    }

    // Branching Dharma Choice Modal
    const showQuest = snap.mode === 'quest' && Boolean(snap.activeQuest);
    this.questModalEl.classList.toggle('hidden', !showQuest);
    if (showQuest && snap.activeQuest && snap.activeQuest.id !== this.lastQuestModalId) {
      this.lastQuestModalId = snap.activeQuest.id;
      this.questLandmarkEl.textContent = snap.activeQuest.landmarkName;
      this.questTitleEl.textContent = snap.activeQuest.title;
      this.questTextEl.textContent = snap.activeQuest.prompt;
      this.questChoicesEl.innerHTML = snap.activeQuest.choices
        .map(
          (c) => `
          <button class="quest-choice ${c.tone}" data-choice-id="${c.id}" type="button">
            <span class="choice-tone">${c.tone === 'dharma' ? 'Dharma Path' : 'Valor Path'}</span>
            <strong>${c.label}</strong>
            <span class="choice-desc">${c.description}</span>
          </button>`,
        )
        .join('');
    } else if (!showQuest) {
      this.lastQuestModalId = '';
    }

    this.dharmaEl.textContent = Math.floor(snap.dharma).toString();
    this.waveEl.textContent = snap.wave.toString();
    this.enemiesEl.textContent = snap.enemiesAlive.toString();
    this.muteBtnEl.textContent = snap.muted ? 'M · Muted' : 'M · Audio';

    this.bossPanelEl.classList.toggle('hidden', !snap.bossActive);
    if (snap.bossActive) {
      this.bossTitleEl.textContent = snap.bossName;
      this.bossFillEl.style.width = `${Math.max(0, (snap.bossHp / snap.bossMaxHp) * 100)}%`;
    }

    this.reticleEl.classList.toggle('build-mode', snap.buildMode);

    this.toastEl.textContent = snap.toastText;
    this.toastEl.classList.toggle('visible', snap.toastVisible && snap.toastText.length > 0);

    // Hotbar switches cleanly between Combat Astras & Minecraft-style Building Blocks
    const hotbarKey = snap.buildMode ? `build:${snap.selectedBlock}` : `astra:${snap.activeAstra}`;
    if (hotbarKey !== this.lastHotbarKey) {
      this.lastHotbarKey = hotbarKey;
      if (snap.buildMode) {
        this.hotbarEl.innerHTML = BLOCK_LIST.map(
          (b) => `
          <div class="slot ${b.id === snap.selectedBlock ? 'selected' : ''}">
            <div class="slot-dot" style="background:${b.color}"></div>
            <div class="slot-key">Key ${b.slot}</div>
            <div class="slot-name">${b.name}</div>
          </div>`,
        ).join('');
      } else {
        this.hotbarEl.innerHTML = ASTRA_LIST.map(
          (a) => `
          <div class="slot ${a.id === snap.activeAstra ? 'selected' : ''}">
            <div class="slot-dot" style="background:${a.color}"></div>
            <div class="slot-key">${a.keyLabel} · ${a.energyCost}</div>
            <div class="slot-name">${a.name}</div>
          </div>`,
        ).join('');
      }
    }

    // End modal
    const showModal = snap.mode === 'victory' || snap.mode === 'defeat';
    this.modalEl.classList.toggle('hidden', !showModal);
    if (showModal) {
      if (snap.mode === 'victory') {
        this.modalTitleEl.textContent = 'DHARMA PREVAILS';
        this.modalBodyEl.textContent = `You conquered ${snap.realmTitle} — ${snap.realmSubtitle} with ${Math.floor(snap.dharma)} Dharma and ${snap.blocksPlaced} sacred blocks placed.`;
      } else {
        this.modalTitleEl.textContent = 'FALLEN IN BATTLE';
        this.modalBodyEl.textContent = `Rise again and reclaim ${snap.realmTitle}. Your final Dharma score was ${Math.floor(snap.dharma)}.`;
      }
    }

    this.drawRadar(snap);
  }

  private drawRadar(snap: HudSnapshot): void {
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = w / 2 - 4;
    const scale = 1.15;

    ctx.clearRect(0, 0, w, h);

    // Subtle ocean/earth tint
    ctx.fillStyle = snap.realm === 'ramayan' ? 'rgba(18,52,64,0.88)' : 'rgba(54,30,22,0.88)';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Concentric rings
    ctx.strokeStyle = 'rgba(244,200,104,0.22)';
    ctx.lineWidth = 1;
    for (const r of [radius * 0.35, radius * 0.68]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crosshairs
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    // Entities relative to player (north-up)
    for (const e of snap.radarEntities) {
      let dx = (e.x - snap.playerX) * scale;
      let dz = (e.z - snap.playerZ) * scale;
      const dist = Math.hypot(dx, dz);
      const maxR = radius - 7;
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dz = (dz / dist) * maxR;
      }
      const px = cx + dx;
      const py = cy + dz;

      if (e.kind === 'landmark') {
        ctx.fillStyle = 'rgba(244,200,104,0.65)';
        ctx.fillRect(px - 3, py - 3, 6, 6);
      } else if (e.kind === 'quest') {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#6cf1e7';
        ctx.strokeStyle = '#ffe6a3';
        ctx.lineWidth = 1.2;
        ctx.fillRect(-4, -4, 8, 8);
        ctx.strokeRect(-4, -4, 8, 8);
        ctx.restore();
      } else if (e.kind === 'chariot') {
        ctx.fillStyle = '#ffe6a3';
        ctx.beginPath();
        ctx.arc(px, py, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'ally') {
        ctx.fillStyle = '#6cf1e7';
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'boss') {
        ctx.fillStyle = '#ff3d2e';
        ctx.strokeStyle = '#ffe280';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ff7b4a';
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player heading arrow at center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-snap.playerYaw);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 5.5);
    ctx.lineTo(0, 3);
    ctx.lineTo(-4.5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
