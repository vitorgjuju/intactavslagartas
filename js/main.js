import { CONFIG } from './config.js';
import { ASSETS, fitDimensions, preloadAssets } from './assets.js';
import { FieldGrid } from './grid.js';
import {
  ConfettiBurst,
  EscudoIntacta,
  FloatingText,
  Lagarta,
  Poder,
  Raio,
  Soja,
} from './entities.js';
import { WaveSpawner } from './spawner.js';
import {
  initAudio,
  isMuted,
  playBossTransition,
  playCaterpillarDefeated,
  playCollectPower,
  playGameOver,
  playHit,
  playNoEnergy,
  playPlaceShield,
  playPowerReady,
  playSacrifice,
  playShoot,
  playSoyLost,
  playTrack,
  playUiClick,
  playVictory,
  preloadMusicTracks,
  toggleMute,
} from './audio.js';

/** @typedef {'START' | 'INSTRUCTIONS' | 'PLAYING' | 'BOSS_TRANSITION' | 'VICTORY' | 'GAME_OVER'} GameState */
/** @typedef {'NORMAL' | 'BOSS'} GameRound */

class Game {
  constructor() {
    const canvasEl = document.getElementById('game-canvas');
    if (!(canvasEl instanceof HTMLCanvasElement)) {
      throw new Error('Canvas element #game-canvas not found.');
    }
    this.canvas = canvasEl;
    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context.');
    }
    this.ctx = context;

    this.canvas.width = CONFIG.CANVAS.WIDTH;
    this.canvas.height = CONFIG.CANVAS.HEIGHT;

    const confettiEl = document.getElementById('confetti-canvas');
    this.confettiCanvas =
      confettiEl instanceof HTMLCanvasElement ? confettiEl : null;
    this.confettiCtx = this.confettiCanvas
      ? this.confettiCanvas.getContext('2d')
      : null;
    this.confetti = new ConfettiBurst();

    // UI Elements
    this.screenStart = document.getElementById('screen-start');
    this.screenInstructions = document.getElementById('screen-instructions');
    this.screenBossTransition = document.getElementById('screen-boss-transition');
    this.screenVictory = document.getElementById('screen-victory');
    this.screenGameOver = document.getElementById('screen-gameover');
    this.rotateLock = document.getElementById('rotate-lock');
    this.victoryTrophy = document.getElementById('victory-trophy');
    this.modalArtStart = document.getElementById('modal-art-start');
    this.modalArtVictory = document.getElementById('modal-art-victory');
    this.modalArtGameOver = document.getElementById('modal-art-gameover');

    this.hudActions = document.getElementById('hud-actions');
    this.btnStart = document.getElementById('btn-start');
    this.btnRestartVictory = document.getElementById('btn-restart-victory');
    this.btnRestartGameOver = document.getElementById('btn-restart-gameover');
    this.btnHudRestart = document.getElementById('btn-hud-restart');
    this.muteButtons = Array.from(
      document.querySelectorAll('[data-mute-toggle]')
    );

    this.grid = new FieldGrid();
    this.spawner = new WaveSpawner(this.grid);

    /** @type {GameState} */
    this.state = 'START';
    /** @type {GameRound} */
    this.round = 'NORMAL';
    this.hasSeenInstructions = false;
    this.instructionsTimer = 0;
    this.bossTransitionTimer = 0;
    this.isPortraitLocked = false;

    this.energy = CONFIG.ECONOMY.INITIAL_ENERGY;
    this.eliminatedCaterpillars = 0;

    /** @type {Soja[]} */
    this.sojas = [];
    /** @type {EscudoIntacta[]} */
    this.shields = [];
    /** @type {Lagarta[]} */
    this.caterpillars = [];
    /** @type {Raio[]} */
    this.beams = [];
    /** @type {Poder[]} */
    this.powers = [];
    /** @type {FloatingText[]} */
    this.floatingTexts = [];

    this.hudPulseTimer = 0;
    this.hasPlacedFirstShield = false;
    this.tutorialTime = 0;
    this.lastTimestamp = 0;
    this.assetsReady = false;

    this.syncStaticTexts();
    this.syncMuteUi(isMuted());
    this.bindEvents();
    this.resetMatch();
    this.checkOrientation();
    this.initAssets();
    preloadMusicTracks();
    playTrack('intro');

    requestAnimationFrame((ts) => this.loop(ts));
  }

  async initAssets() {
    if (this.btnStart instanceof HTMLButtonElement) {
      this.btnStart.disabled = true;
      this.btnStart.textContent = CONFIG.TEXTS.BTN_LOADING;
    }

    await preloadAssets();
    this.assetsReady = true;

    if (ASSETS.intro && this.modalArtStart instanceof HTMLImageElement) {
      this.modalArtStart.src = ASSETS.intro.src;
      this.modalArtStart.classList.remove('hidden');
    }
    if (ASSETS.win && this.modalArtVictory instanceof HTMLImageElement) {
      this.modalArtVictory.src = ASSETS.win.src;
      this.modalArtVictory.classList.remove('hidden');
    }
    if (ASSETS.lose && this.modalArtGameOver instanceof HTMLImageElement) {
      this.modalArtGameOver.src = ASSETS.lose.src;
      this.modalArtGameOver.classList.remove('hidden');
    }

    if (
      ASSETS.trofeu &&
      this.victoryTrophy instanceof HTMLImageElement
    ) {
      this.victoryTrophy.src = ASSETS.trofeu.src;
      this.victoryTrophy.classList.remove('hidden');
    }

    if (this.btnStart instanceof HTMLButtonElement) {
      this.btnStart.disabled = false;
      this.btnStart.textContent = CONFIG.TEXTS.BTN_START;
    }
  }

  syncStaticTexts() {
    const titleStart = document.getElementById('title-start');
    const descInstructions = document.getElementById('desc-instructions');
    const titleBossTransition = document.getElementById('title-boss-transition');
    const descBossTransition = document.getElementById('desc-boss-transition');
    const titleVictory = document.getElementById('title-victory');
    const titleGameOver = document.getElementById('title-gameover');
    const rotateText = document.getElementById('rotate-text');

    if (titleStart) titleStart.textContent = CONFIG.TEXTS.TITLE_START;
    if (descInstructions) {
      descInstructions.textContent = CONFIG.TEXTS.DESC_INSTRUCTIONS;
    }
    if (titleBossTransition) {
      titleBossTransition.textContent = CONFIG.TEXTS.TITLE_BOSS_TRANSITION;
    }
    if (descBossTransition) {
      descBossTransition.textContent = CONFIG.TEXTS.DESC_BOSS_TRANSITION;
    }
    if (this.btnStart) {
      this.btnStart.textContent = this.assetsReady
        ? CONFIG.TEXTS.BTN_START
        : CONFIG.TEXTS.BTN_LOADING;
    }
    if (titleVictory) titleVictory.textContent = CONFIG.TEXTS.TITLE_VICTORY;
    if (this.btnRestartVictory) {
      this.btnRestartVictory.textContent = CONFIG.TEXTS.BTN_VICTORY;
    }
    if (titleGameOver) titleGameOver.textContent = CONFIG.TEXTS.TITLE_GAMEOVER;
    if (this.btnRestartGameOver) {
      this.btnRestartGameOver.textContent = CONFIG.TEXTS.BTN_GAMEOVER;
    }
    if (this.btnHudRestart) {
      this.btnHudRestart.textContent = CONFIG.TEXTS.BTN_RESTART_HUD;
    }
    if (rotateText) rotateText.textContent = CONFIG.TEXTS.ROTATE_WARNING;
  }

  /**
   * @param {boolean} mutedState
   */
  syncMuteUi(mutedState) {
    const label = mutedState
      ? CONFIG.TEXTS.BTN_MUTE_OFF
      : CONFIG.TEXTS.BTN_MUTE_ON;
    for (const btn of this.muteButtons) {
      btn.classList.toggle('is-muted', mutedState);
      btn.setAttribute('aria-pressed', String(mutedState));
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
      btn.querySelector('.icon-sound-on')?.classList.toggle('hidden', mutedState);
      btn.querySelector('.icon-sound-off')?.classList.toggle('hidden', !mutedState);
    }
  }

  bindEvents() {
    // Unlock Web Audio cleanly on first touch/pointer gesture (iOS & Android)
    window.addEventListener('pointerdown', () => initAudio(), { passive: true });

    this.btnStart?.addEventListener('click', () => {
      if (!this.assetsReady) return;
      initAudio();
      playUiClick();
      this.startMatch();
    });

    this.btnRestartVictory?.addEventListener('click', () => {
      initAudio();
      playUiClick();
      this.startMatch();
    });

    this.btnRestartGameOver?.addEventListener('click', () => {
      initAudio();
      playUiClick();
      this.startMatch();
    });

    for (const btn of this.muteButtons) {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
      });

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        initAudio();
        const nowMuted = toggleMute();
        this.syncMuteUi(nowMuted);
        if (!nowMuted) {
          playUiClick();
        }
      });
    }

    this.btnHudRestart?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });

    this.btnHudRestart?.addEventListener('click', () => {
      initAudio();
      playUiClick();
      this.returnToStart();
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.state !== 'PLAYING' || this.isPortraitLocked) return;
      const pos = this.toCanvasCoords(e.clientX, e.clientY);
      this.grid.updateHover(pos.x, pos.y);
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.grid.clearHover();
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'PLAYING' || this.isPortraitLocked) return;
      initAudio();
      const pos = this.toCanvasCoords(e.clientX, e.clientY);
      this.handleBoardTap(pos.x, pos.y);
    });

    window.addEventListener('resize', () => this.checkOrientation());
    window.addEventListener('orientationchange', () => this.checkOrientation());
  }

  checkOrientation() {
    const isTouchOrCoarse =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;
    const isSmallDevice = Math.min(window.innerWidth, window.innerHeight) <= 900;
    const isPortrait = window.innerHeight > window.innerWidth;

    this.isPortraitLocked = isTouchOrCoarse && isSmallDevice && isPortrait;

    if (this.rotateLock) {
      this.rotateLock.classList.toggle('hidden', !this.isPortraitLocked);
    }
  }

  /**
   * Maps screen pointer coordinates to fixed 1280x720 canvas coordinates.
   * @param {number} clientX
   * @param {number} clientY
   */
  toCanvasCoords(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = CONFIG.CANVAS.WIDTH / rect.width;
    const scaleY = CONFIG.CANVAS.HEIGHT / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  resetMatch() {
    this.grid.reset();
    this.spawner.reset();
    this.confetti.clear();
    if (this.confettiCtx) {
      this.confettiCtx.clearRect(0, 0, CONFIG.CANVAS.WIDTH, CONFIG.CANVAS.HEIGHT);
    }

    this.round = 'NORMAL';
    this.bossTransitionTimer = 0;
    this.energy = CONFIG.ECONOMY.INITIAL_ENERGY;
    this.eliminatedCaterpillars = 0;
    this.hudPulseTimer = 0;

    this.sojas = [];
    this.shields = [];
    this.caterpillars = [];
    this.beams = [];
    this.powers = [];
    this.floatingTexts = [];

    // Populate columns 0 and 1 with 6 Soybean plants (2 per row)
    for (
      let col = CONFIG.GRID.SOY_COL_START;
      col <= CONFIG.GRID.SOY_COL_END;
      col++
    ) {
      for (let row = 0; row < CONFIG.GRID.ROWS; row++) {
        const center = this.grid.getCellCenter(row, col);
        const soy = new Soja(row, col, center.x, center.y);
        this.sojas.push(soy);
        this.grid.placeEntity(row, col, soy);
      }
    }

    this.hasPlacedFirstShield = false;
    this.tutorialTime = 0;
  }

  getAvailableShields() {
    return Math.floor(this.energy / CONFIG.ECONOMY.SHIELD_COST);
  }

  isRingFull() {
    return this.energy >= CONFIG.ECONOMY.MAX_ENERGY;
  }

  startMatch() {
    this.resetMatch();
    if (!this.hasSeenInstructions) {
      this.hasSeenInstructions = true;
      this.state = 'INSTRUCTIONS';
      this.instructionsTimer = CONFIG.UI.INSTRUCTIONS_DURATION;
    } else {
      this.state = 'PLAYING';
    }
    this.updateOverlays();
    playTrack('level1');
  }

  returnToStart() {
    this.resetMatch();
    this.state = 'START';
    this.updateOverlays();
    playTrack('intro');
  }

  startBossTransition() {
    this.state = 'BOSS_TRANSITION';
    this.bossTransitionTimer = CONFIG.BOSS_ROUND.TRANSITION_DURATION;
    this.grid.clearHover();
    playBossTransition();
    playTrack('boss1');
    this.updateOverlays();
  }

  beginBossRound() {
    this.round = 'BOSS';
    this.state = 'PLAYING';
    this.powers = [];
    this.eliminatedCaterpillars = 0;
    this.spawner.startBossWave();
    this.updateOverlays();
    playTrack('boss1');
  }

  /**
   * @param {'VICTORY' | 'GAME_OVER'} endState
   */
  finishMatch(endState) {
    this.state = endState;
    this.grid.clearHover();

    if (endState === 'VICTORY') {
      const allSoysSurvived = this.sojas.every((soy) => soy.alive);
      const titleVictory = document.getElementById('title-victory');
      if (titleVictory) {
        titleVictory.textContent = allSoysSurvived
          ? CONFIG.TEXTS.TITLE_VICTORY
          : CONFIG.TEXTS.TITLE_VICTORY_CLOSE;
      }
      this.confetti.trigger();
      playVictory();
      playTrack('win');
    } else {
      playGameOver();
      playTrack('lose');
    }

    this.updateOverlays();
  }

  updateOverlays() {
    this.screenStart?.classList.toggle('hidden', this.state !== 'START');
    this.screenInstructions?.classList.toggle(
      'hidden',
      this.state !== 'INSTRUCTIONS'
    );
    this.screenBossTransition?.classList.toggle(
      'hidden',
      this.state !== 'BOSS_TRANSITION'
    );
    this.screenVictory?.classList.toggle('hidden', this.state !== 'VICTORY');
    this.screenGameOver?.classList.toggle('hidden', this.state !== 'GAME_OVER');
    this.hudActions?.classList.toggle('hidden', this.state !== 'PLAYING');
  }

  /**
   * Handles tap/click with priority for falling Poder Intacta orbs over grid cells.
   * @param {number} x
   * @param {number} y
   */
  handleBoardTap(x, y) {
    // Priority 1: Collect falling/landed Poder Intacta orbs
    for (let i = this.powers.length - 1; i >= 0; i--) {
      const poder = this.powers[i];
      if (poder.alive && poder.containsPoint(x, y)) {
        poder.alive = false;
        const prevEnergy = this.energy;
        const gain = poder.isBoss
          ? CONFIG.ECONOMY.BOSS_POWER_VALUE
          : CONFIG.ECONOMY.POWER_VALUE;
        this.energy = Math.min(CONFIG.ECONOMY.MAX_ENERGY, this.energy + gain);
        playCollectPower();
        if (
          prevEnergy < CONFIG.ECONOMY.SHIELD_COST &&
          this.energy >= CONFIG.ECONOMY.SHIELD_COST
        ) {
          playPowerReady();
        }
        return;
      }
    }

    // Priority 2: Tap-to-Place Escudo Intacta on empty plantable cells or upgrade old shields in Boss Round
    const cell = this.grid.pixelToCell(x, y);
    if (!cell) return;

    const isBossRound = this.round === 'BOSS';
    const isEmptyCell = this.grid.canPlantAt(cell.row, cell.col);
    const isUpgradeable = this.grid.canUpgradeAt(cell.row, cell.col, isBossRound);

    if (!isEmptyCell && !isUpgradeable) {
      return;
    }

    if (this.getAvailableShields() < 1) {
      this.hudPulseTimer = 0.35;
      playNoEnergy();
      const center = this.grid.getCellCenter(cell.row, cell.col);
      this.floatingTexts.push(
        new FloatingText(
          center.x,
          center.y - 16,
          CONFIG.TEXTS.FEEDBACK_NO_SHIELDS,
          '#FFB4B4'
        )
      );
      return;
    }

    if (isUpgradeable) {
      const oldShield = this.grid.cells[cell.row][cell.col];
      if (oldShield instanceof EscudoIntacta) {
        oldShield.alive = false;
        this.shields = this.shields.filter((s) => s.alive);
      }
    }

    this.energy -= CONFIG.ECONOMY.SHIELD_COST;
    this.hasPlacedFirstShield = true;
    this.spawner.onShieldPlaced();
    const center = this.grid.getCellCenter(cell.row, cell.col);
    const shield = new EscudoIntacta(
      cell.row,
      cell.col,
      center.x,
      center.y,
      isBossRound
    );
    this.grid.placeEntity(cell.row, cell.col, shield);
    this.shields.push(shield);
    playPlaceShield();
  }

  /**
   * @param {number} timestamp
   */
  loop(timestamp) {
    if (this.lastTimestamp === 0) {
      this.lastTimestamp = timestamp;
    }
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(0.05, Math.max(0, rawDt));

    if (this.state === 'PLAYING' && !this.isPortraitLocked) {
      this.update(dt);
    } else if (this.state === 'INSTRUCTIONS' && !this.isPortraitLocked) {
      this.instructionsTimer -= dt;
      if (this.instructionsTimer <= 0) {
        this.state = 'PLAYING';
        this.updateOverlays();
      }
    } else if (this.state === 'BOSS_TRANSITION' && !this.isPortraitLocked) {
      this.bossTransitionTimer -= dt;
      if (this.bossTransitionTimer <= 0) {
        this.beginBossRound();
      }
    }

    this.confetti.update(dt);
    this.render();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    this.tutorialTime += dt;
    if (this.hudPulseTimer > 0) {
      this.hudPulseTimer = Math.max(0, this.hudPulseTimer - dt);
    }

    // 1. Wave and Poder spawning (pauses power drops when ring is 100% full)
    this.spawner.update(dt, this.caterpillars, this.powers, this.isRingFull());

    // 2. Update Soybeans
    for (const soy of this.sojas) {
      soy.update(dt);
      if (!soy.alive) {
        this.grid.clearCell(soy.row, soy.col);
      }
    }

    // 3. Update Shields and fire beams when a living non-sacrificing caterpillar is in the same row
    for (const shield of this.shields) {
      if (!shield.alive) continue;
      const hasTargetInLane = this.caterpillars.some(
        (cat) =>
          cat.alive &&
          !cat.isSacrificing &&
          cat.row === shield.row &&
          cat.x >= shield.x - 16
      );
      const beam = shield.update(dt, hasTargetInLane);
      if (beam) {
        this.beams.push(beam);
        playShoot();
      }
    }

    // 4. Update Caterpillars against defenders in their row
    const prevAliveSoys = this.sojas.map((s) => s.alive);
    for (const cat of this.caterpillars) {
      if (!cat.alive) continue;
      /** @type {(Soja | EscudoIntacta)[]} */
      const laneDefenders = [];
      for (const soy of this.sojas) {
        if (soy.alive && soy.row === cat.row) laneDefenders.push(soy);
      }
      for (const shield of this.shields) {
        if (shield.alive && shield.row === cat.row) laneDefenders.push(shield);
      }
      const wasSacrificing = cat.isSacrificing;
      cat.update(dt, laneDefenders);
      if (!wasSacrificing && cat.isSacrificing) {
        playSacrifice();
      }

      // Wrap caterpillars that exit the left boundary back to right entrance on a row with living soy
      if (cat.alive && !cat.isSacrificing && cat.x < -cat.radius - 10) {
        const aliveSoyRows = Array.from(
          new Set(this.sojas.filter((s) => s.alive).map((s) => s.row))
        );
        if (aliveSoyRows.length > 0) {
          const targetRow =
            aliveSoyRows[Math.floor(Math.random() * aliveSoyRows.length)];
          const entryCenter = this.grid.getCellCenter(
            targetRow,
            CONFIG.GRID.ENTRY_COL
          );
          cat.row = targetRow;
          cat.x =
            this.grid.offsetX +
            this.grid.cols * this.grid.cellW +
            (cat.isBoss
              ? CONFIG.ENTITIES.SUPER_CATERPILLAR.SPAWN_X_OFFSET
              : CONFIG.ENTITIES.CATERPILLAR.SPAWN_X_OFFSET);
          cat.y = entryCenter.y;
          cat.isEating = false;
        }
      }
    }

    // Detect newly eaten Soybeans for immediate audio + grid release
    for (let i = 0; i < this.sojas.length; i++) {
      if (prevAliveSoys[i] && !this.sojas[i].alive) {
        this.grid.clearCell(this.sojas[i].row, this.sojas[i].col);
        playSoyLost();
      }
    }

    // Clear grid references for destroyed shields
    for (const shield of this.shields) {
      if (!shield.alive) {
        this.grid.clearCell(shield.row, shield.col);
      }
    }

    // 5. Update Beams & resolve collisions with the leftmost caterpillar in the lane
    for (const beam of this.beams) {
      if (!beam.alive) continue;
      beam.update(dt);
      if (!beam.alive) continue;

      /** @type {Lagarta | null} */
      let hitTarget = null;
      let minX = Infinity;
      for (const cat of this.caterpillars) {
        if (!cat.alive || cat.isSacrificing || cat.row !== beam.row) continue;
        const hitLeft = cat.x - cat.radius;
        const hitRight = cat.x + cat.radius + 16;
        const beamRight = beam.x + beam.width / 2;
        const beamLeft = beam.x - beam.width / 2;
        if (beamRight >= hitLeft && beamLeft <= hitRight && cat.x < minX) {
          minX = cat.x;
          hitTarget = cat;
        }
      }

      if (hitTarget) {
        beam.alive = false;
        hitTarget.takeDamage(beam.damage);
        if (!hitTarget.alive) {
          playCaterpillarDefeated();
        } else {
          playHit();
        }
      }
    }

    // 6. Update falling Poderes and floating feedback texts
    for (const poder of this.powers) {
      poder.update(dt);
    }
    for (const ft of this.floatingTexts) {
      ft.update(dt);
    }

    // 7. Count eliminated caterpillars (beams + shield sacrifice) and prune inactive entities
    for (const cat of this.caterpillars) {
      if (!cat.alive) {
        this.eliminatedCaterpillars++;
      }
    }

    this.shields = this.shields.filter((s) => s.alive);
    this.caterpillars = this.caterpillars.filter((c) => c.alive);
    this.beams = this.beams.filter((b) => b.alive);
    this.powers = this.powers.filter((p) => p.alive);
    this.floatingTexts = this.floatingTexts.filter((f) => f.alive);

    // 8. Check Win / Loss conditions
    const aliveSoys = this.sojas.filter((s) => s.alive).length;
    if (aliveSoys === 0) {
      this.finishMatch('GAME_OVER');
      return;
    }

    if (
      this.spawner.allSpawned &&
      this.caterpillars.length === 0 &&
      aliveSoys >= 1
    ) {
      if (this.round === 'NORMAL') {
        this.startBossTransition();
      } else {
        this.finishMatch('VICTORY');
      }
      return;
    }

    this.syncGameplayTrack();
  }

  syncGameplayTrack() {
    const isEatingSoy = this.caterpillars.some(
      (cat) =>
        cat.alive &&
        !cat.isSacrificing &&
        cat.isEating &&
        this.sojas.some(
          (soy) =>
            soy.alive &&
            soy.row === cat.row &&
            cat.x - soy.x <= cat.stopDistance &&
            cat.x - soy.x >= -cat.radius
        )
    );

    if (isEatingSoy) {
      playTrack('soja');
    } else {
      playTrack(this.round === 'BOSS' ? 'boss1' : 'level1');
    }
  }

  render() {
    const ctx = this.ctx;
    const w = CONFIG.CANVAS.WIDTH;
    const h = CONFIG.CANVAS.HEIGHT;

    ctx.clearRect(0, 0, w, h);

    // Neutral dark gray background matching letterboxing
    ctx.fillStyle = CONFIG.COLORS.FIELD_BG;
    ctx.fillRect(0, 0, w, h);

    // Render 3x6 soil grid (clipped inside rounded corners + 6px gold border)
    const isBossRound = this.round === 'BOSS';
    this.grid.render(ctx, this.energy, isBossRound);

    // Render Soybeans OUTSIDE the clip so plants preserve their natural border overhang
    for (const soy of this.sojas) {
      soy.render(ctx);
    }

    // Render Escudos Intacta (Cols 1-4)
    for (const shield of this.shields) {
      shield.render(ctx, isBossRound);
    }

    // Render Caterpillars CLIPPED inside the inner rounded rect of the gold border
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(
      this.grid.offsetX,
      this.grid.offsetY,
      this.grid.cols * this.grid.cellW,
      this.grid.rows * this.grid.cellH,
      CONFIG.GRID.BORDER_RADIUS
    );
    ctx.clip();
    for (const cat of this.caterpillars) {
      cat.render(ctx);
    }
    ctx.restore();

    // Render Energy Beams
    for (const beam of this.beams) {
      beam.render(ctx);
    }

    // Render Falling Poderes (drawn above field entities for clear visibility)
    for (const poder of this.powers) {
      poder.render(ctx);
    }

    // Render Floating Feedback Texts
    for (const ft of this.floatingTexts) {
      ft.render(ctx);
    }

    // Render Top HUD Bar last so falling orbs emerge cleanly from below HUD
    this.renderHud(ctx);

    // Discreet tutorial pop-up until the player places their first shield
    if (this.state === 'PLAYING' && !this.hasPlacedFirstShield) {
      this.renderTutorialPopup(ctx);
    }

    // Render Victory Confetti overlay canvas
    if (this.confettiCtx) {
      this.confetti.render(this.confettiCtx);
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  renderHud(ctx) {
    const hudH = CONFIG.CANVAS.HUD_HEIGHT;
    const w = CONFIG.CANVAS.WIDTH;

    ctx.save();

    // HUD Surface
    ctx.fillStyle = CONFIG.COLORS.HUD_BG;
    ctx.fillRect(0, 0, w, hudH);

    ctx.strokeStyle = CONFIG.COLORS.HUD_BORDER;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, hudH);
    ctx.lineTo(w, hudH);
    ctx.stroke();

    // --- Left Zone: Poder Intacta with Circular Energy Ring (no numbers) ---
    const chargeRatio = Math.max(
      0,
      Math.min(1, this.energy / CONFIG.ECONOMY.SHIELD_COST)
    );
    const isReady = chargeRatio >= 1;
    const pulseActive = this.hudPulseTimer > 0;
    const readyPulse = isReady
      ? 0.5 + 0.5 * Math.sin(this.tutorialTime * 5.2)
      : 0;

    const iconX = 56;
    const iconY = 46;
    const ringRadius = 31;

    const isBossRound = this.round === 'BOSS';

    // Ready glow halo when ring is 100% full
    if (isReady) {
      ctx.save();
      ctx.fillStyle = isBossRound
        ? `rgba(255, 215, 100, ${0.24 + 0.24 * readyPulse})`
        : `rgba(160, 12, 48, ${0.18 + 0.22 * readyPulse})`;
      ctx.beginPath();
      ctx.arc(iconX, iconY, ringRadius + 6 + readyPulse * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Circular ring background track
    ctx.save();
    ctx.strokeStyle = pulseActive
      ? 'rgba(160, 12, 48, 0.65)'
      : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(iconX, iconY, ringRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Circular energy progress arc (0%, 50%, 100%)
    if (chargeRatio > 0) {
      const startAngle = -Math.PI / 2;
      const endAngle = startAngle + Math.PI * 2 * chargeRatio;
      ctx.strokeStyle = CONFIG.COLORS.SHIELD;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(iconX, iconY, ringRadius, startAngle, endAngle);
      ctx.stroke();

      if (isReady) {
        ctx.strokeStyle = isBossRound
          ? `rgba(255, 224, 120, ${0.35 + 0.35 * readyPulse})`
          : `rgba(255, 255, 255, ${0.18 + 0.22 * readyPulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(iconX, iconY, ringRadius, startAngle, endAngle);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Inner Escudo Intacta sprite inside ring (escudo5.png in Boss Round)
    ctx.save();
    ctx.globalAlpha = isReady ? 1 : 0.45;
    const hudShieldSprite = isBossRound
      ? (ASSETS.escudoBoss ?? ASSETS.escudo)
      : ASSETS.escudo;
    if (hudShieldSprite) {
      const iconSize = fitDimensions(
        hudShieldSprite,
        isBossRound ? 34 : 30,
        isBossRound ? 42 : 38
      );
      if (isBossRound && isReady) {
        ctx.shadowColor = CONFIG.COLORS.BOSS_SHIELD_GLOW;
        ctx.shadowBlur = 10;
      }
      ctx.drawImage(
        hudShieldSprite,
        iconX - iconSize.w / 2,
        iconY - iconSize.h / 2,
        iconSize.w,
        iconSize.h
      );
    } else {
      ctx.fillStyle = CONFIG.COLORS.SHIELD;
      ctx.beginPath();
      ctx.moveTo(iconX, iconY - 18);
      ctx.lineTo(iconX + 15, iconY - 10);
      ctx.quadraticCurveTo(iconX + 14, iconY + 9, iconX, iconY + 19);
      ctx.quadraticCurveTo(iconX - 14, iconY + 9, iconX - 15, iconY - 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // "Poder Intacta" label (no numbers)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 18px ${CONFIG.FONTS.DISPLAY}`;
    ctx.fillStyle = pulseActive
      ? CONFIG.COLORS.SHIELD
      : isReady
        ? CONFIG.COLORS.TEXT_PRIMARY
        : CONFIG.COLORS.TEXT_MUTED;
    ctx.fillText(CONFIG.TEXTS.HUD_POWER_LABEL, 104, iconY);

    // --- Center Zone: Intacta Logo horizontally centered ---
    if (ASSETS.logo) {
      const logoSize = fitDimensions(ASSETS.logo, 210, 56);
      ctx.drawImage(
        ASSETS.logo,
        w / 2 - logoSize.w / 2,
        hudH / 2 - logoSize.h / 2,
        logoSize.w,
        logoSize.h
      );
    }

    // --- Right Zone: Clean Visual Caterpillar Progress Bar (no numbers/count text) ---
    const totalCaterpillars = isBossRound
      ? CONFIG.BOSS_ROUND.TOTAL_CATERPILLARS
      : CONFIG.WAVES.TOTAL_CATERPILLARS;
    const remainingCaterpillars = Math.max(
      0,
      totalCaterpillars - this.eliminatedCaterpillars
    );
    const remainingRatio = remainingCaterpillars / totalCaterpillars;

    const barW = 210;
    const barH = 14;
    const barX = w - 198 - barW;
    const barY = (hudH - barH) / 2;

    // Caterpillar icon to the left of the bar (larger & neon green in Boss Round)
    const catIconX = barX - (isBossRound ? 36 : 30);
    const catIconY = hudH / 2;
    if (isBossRound && ASSETS.superLagartas[0]) {
      const iconSize = fitDimensions(ASSETS.superLagartas[0], 48, 24);
      ctx.save();
      ctx.shadowColor = CONFIG.COLORS.NEON_GREEN;
      ctx.shadowBlur = 10;
      ctx.drawImage(
        ASSETS.superLagartas[0],
        catIconX - iconSize.w / 2,
        catIconY - iconSize.h / 2,
        iconSize.w,
        iconSize.h
      );
      ctx.restore();
    } else if (isBossRound) {
      ctx.save();
      ctx.shadowColor = CONFIG.COLORS.NEON_GREEN;
      ctx.shadowBlur = 8;
      ctx.fillStyle = CONFIG.COLORS.NEON_GREEN;
      ctx.beginPath();
      ctx.arc(catIconX + 12, catIconY + 1, 7.5, 0, Math.PI * 2);
      ctx.arc(catIconX, catIconY, 8.5, 0, Math.PI * 2);
      ctx.arc(catIconX - 12, catIconY - 1, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = CONFIG.COLORS.CATERPILLAR;
      ctx.beginPath();
      ctx.arc(catIconX + 10, catIconY + 1, 6, 0, Math.PI * 2);
      ctx.arc(catIconX, catIconY, 7, 0, Math.PI * 2);
      ctx.arc(catIconX - 10, catIconY - 1, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bar track
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 7);
    ctx.fill();

    // Bar fill (shrinks as caterpillars are eliminated; #39FF14 in Boss Round)
    if (remainingRatio > 0) {
      const fillW = Math.max(10, barW * remainingRatio);
      ctx.fillStyle = isBossRound
        ? CONFIG.COLORS.NEON_GREEN
        : CONFIG.COLORS.CATERPILLAR;
      ctx.beginPath();
      ctx.roundRect(barX, barY, fillW, barH, 7);
      ctx.fill();

      ctx.fillStyle = isBossRound
        ? CONFIG.COLORS.NEON_GREEN_LIGHT
        : CONFIG.COLORS.CATERPILLAR_LIGHT;
      ctx.beginPath();
      ctx.roundRect(barX + 2, barY + 2, Math.max(4, fillW - 4), 4, 2);
      ctx.fill();
    }

    ctx.strokeStyle = isBossRound
      ? 'rgba(57, 255, 20, 0.45)'
      : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 7);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Discreet tutorial balloon pointing to the Escudo Intacta icon.
   * @param {CanvasRenderingContext2D} ctx
   */
  renderTutorialPopup(ctx) {
    const floatOffset = Math.sin(this.tutorialTime * 3.2) * 2.5;
    const boxX = 22;
    const boxY = 98 + floatOffset;
    const boxH = 34;
    const pointerX = 56;

    ctx.save();
    ctx.font = `600 13px ${CONFIG.FONTS.BODY}`;
    const text = CONFIG.TEXTS.TUTORIAL_PLACE_SHIELD;
    const textW = ctx.measureText(text).width;
    const boxW = textW + 28;

    // Bubble shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY + 3, boxW, boxH, 8);
    ctx.fill();

    // Bubble body + upward pointer triangle
    ctx.fillStyle = CONFIG.COLORS.TUTORIAL_BG;
    ctx.strokeStyle = CONFIG.COLORS.TUTORIAL_BORDER;
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.moveTo(boxX + 8, boxY);
    ctx.lineTo(pointerX - 8, boxY);
    ctx.lineTo(pointerX, boxY - 9);
    ctx.lineTo(pointerX + 8, boxY);
    ctx.lineTo(boxX + boxW - 8, boxY);
    ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + 8);
    ctx.lineTo(boxX + boxW, boxY + boxH - 8);
    ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - 8, boxY + boxH);
    ctx.lineTo(boxX + 8, boxY + boxH);
    ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - 8);
    ctx.lineTo(boxX, boxY + 8);
    ctx.quadraticCurveTo(boxX, boxY, boxX + 8, boxY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Text inside tutorial pop-up
    ctx.fillStyle = CONFIG.COLORS.TEXT_PRIMARY;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, boxX + 14, boxY + boxH / 2 + 0.5);

    ctx.restore();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new Game();
});
