import { CONFIG } from './config.js';
import { ASSETS, preloadAssets } from './assets.js';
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
  playBossLastDefeat,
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
  stopAllMusic,
  toggleMute,
} from './audio.js';

/** @typedef {'START' | 'INSTRUCTIONS' | 'PLAYING' | 'BOSS_TRANSITION' | 'BOSS_DEFEAT' | 'VICTORY' | 'GAME_OVER'} GameState */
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

    this.topHud = document.getElementById('top-hud');
    this.hudLogo = document.getElementById('hud-logo');
    this.hudEnergy = document.getElementById('hud-energy');
    this.hudEnergyRing = document.getElementById('hud-energy-ring');
    this.hudRingProgress = document.getElementById('hud-ring-progress');
    this.hudShieldIcon = document.getElementById('hud-shield-icon');
    this.hudPowerLabel = document.getElementById('hud-power-label');
    this.hudCaterpillar = document.getElementById('hud-caterpillar');
    this.hudCatImg = document.getElementById('hud-cat-img');
    this.hudCatDots = document.getElementById('hud-cat-dots');
    this.hudCatFill = document.getElementById('hud-cat-fill');

    this.btnStart = document.getElementById('btn-start');
    this.btnRestartVictory = document.getElementById('btn-restart-victory');
    this.btnRestartGameOver = document.getElementById('btn-restart-gameover');
    this.btnHudRestart = document.getElementById('btn-hud-restart');
    this.btnHudFullscreen = document.getElementById('btn-hud-fullscreen');
    this.muteButtons = Array.from(
      document.querySelectorAll('[data-mute-toggle]')
    );
    this.lastHudShieldSrc = '';
    this.lastHudCatSrc = '';

    this.grid = new FieldGrid();
    this.spawner = new WaveSpawner(this.grid);

    /** @type {GameState} */
    this.state = 'START';
    /** @type {GameRound} */
    this.round = 'NORMAL';
    this.hasSeenInstructions = false;
    this.instructionsTimer = 0;
    this.bossTransitionTimer = 0;
    this.bossDefeatTimer = 0;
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
    this.syncFullscreenUi();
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

    if (ASSETS.logo && this.hudLogo instanceof HTMLImageElement) {
      this.hudLogo.src = ASSETS.logo.src;
      this.hudLogo.classList.remove('hidden');
    }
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

    this.syncHudUi();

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
      descInstructions.replaceChildren(
        ...CONFIG.TEXTS.INSTRUCTIONS_ITEMS.map((item, idx) => {
          const li = document.createElement('li');
          li.id = `instruction-item-${idx + 1}`;
          li.append(document.createTextNode(item.before));
          const strong = document.createElement('strong');
          strong.textContent = item.strong;
          li.append(strong);
          li.append(document.createTextNode(item.after));
          return li;
        })
      );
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
    if (this.hudPowerLabel) {
      this.hudPowerLabel.textContent = CONFIG.TEXTS.HUD_POWER_LABEL;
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

  isMobileDevice() {
    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const isSmallViewport = Math.min(window.innerWidth, window.innerHeight) <= 950;
    return (
      isCoarsePointer ||
      (('ontouchstart' in window || navigator.maxTouchPoints > 0) &&
        isSmallViewport)
    );
  }

  isFullscreenSupported() {
    const doc = /** @type {Document & { webkitFullscreenEnabled?: boolean }} */ (
      document
    );
    const el =
      /** @type {HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }} */ (
        document.documentElement
      );
    const hasApi = Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
    if (!hasApi) return false;
    if (typeof doc.fullscreenEnabled === 'boolean') {
      return doc.fullscreenEnabled;
    }
    if (typeof doc.webkitFullscreenEnabled === 'boolean') {
      return doc.webkitFullscreenEnabled;
    }
    return true;
  }

  isInFullscreen() {
    const doc = /** @type {Document & { webkitFullscreenElement?: Element | null }} */ (
      document
    );
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  }

  requestAppFullscreen() {
    if (!this.isFullscreenSupported() || this.isInFullscreen()) return;
    const el =
      /** @type {HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }} */ (
        document.documentElement
      );
    try {
      if (el.requestFullscreen) {
        const res = el.requestFullscreen();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } else if (el.webkitRequestFullscreen) {
        const res = el.webkitRequestFullscreen();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Ignored on browsers that restrict Fullscreen API (e.g., iOS Safari)
    }
  }

  exitAppFullscreen() {
    if (!this.isInFullscreen()) return;
    const doc =
      /** @type {Document & { webkitExitFullscreen?: () => Promise<void> | void }} */ (
        document
      );
    try {
      if (doc.exitFullscreen) {
        const res = doc.exitFullscreen();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } else if (doc.webkitExitFullscreen) {
        const res = doc.webkitExitFullscreen();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Ignored on browsers that restrict Fullscreen API
    }
  }

  toggleFullscreen() {
    if (this.isInFullscreen()) {
      this.exitAppFullscreen();
    } else {
      this.requestAppFullscreen();
    }
  }

  syncFullscreenUi() {
    if (!this.btnHudFullscreen) return;
    const supported = this.isFullscreenSupported();
    this.btnHudFullscreen.classList.toggle('hidden', !supported);
    if (!supported) return;

    const active = this.isInFullscreen();
    const label = active
      ? CONFIG.TEXTS.BTN_FULLSCREEN_EXIT
      : CONFIG.TEXTS.BTN_FULLSCREEN_ENTER;
    this.btnHudFullscreen.classList.toggle('is-active', active);
    this.btnHudFullscreen.setAttribute('aria-pressed', String(active));
    this.btnHudFullscreen.setAttribute('aria-label', label);
    this.btnHudFullscreen.setAttribute('title', label);
    this.btnHudFullscreen
      .querySelector('.icon-fs-expand')
      ?.classList.toggle('hidden', active);
    this.btnHudFullscreen
      .querySelector('.icon-fs-collapse')
      ?.classList.toggle('hidden', !active);
  }

  bindEvents() {
    // Unlock Web Audio cleanly on first touch/pointer gesture (iOS & Android)
    const handleIntroGesture = () => {
      initAudio();
      if (this.state === 'START' && !isMuted()) {
        playTrack('intro');
      }
    };
    window.addEventListener('pointerdown', handleIntroGesture, {
      passive: true,
    });
    window.addEventListener('touchstart', handleIntroGesture, {
      passive: true,
    });

    this.btnStart?.addEventListener('click', () => {
      if (!this.assetsReady) return;
      initAudio();
      playUiClick();
      if (this.isMobileDevice()) {
        this.requestAppFullscreen();
      }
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

    this.btnHudFullscreen?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });

    this.btnHudFullscreen?.addEventListener('click', (e) => {
      e.stopPropagation();
      initAudio();
      playUiClick();
      this.toggleFullscreen();
    });

    document.addEventListener('fullscreenchange', () => this.syncFullscreenUi());
    document.addEventListener('webkitfullscreenchange', () =>
      this.syncFullscreenUi()
    );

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
    this.bossDefeatTimer = 0;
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
    this.syncHudUi();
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
    this.syncHudUi();
    this.updateOverlays();
    playTrack('level1');
  }

  returnToStart() {
    this.resetMatch();
    this.state = 'START';
    this.updateOverlays();
    stopAllMusic();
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
    this.syncHudUi();
    this.updateOverlays();
    playTrack('boss1');
  }

  /**
   * Freezes the last Boss caterpillar for a 2s blink + 8-bit defeat sound before opening Victory.
   * @param {Lagarta} defeatedCat
   */
  startBossDefeatSequence(defeatedCat) {
    this.state = 'BOSS_DEFEAT';
    this.bossDefeatTimer = CONFIG.BOSS_ROUND.DEFEAT_ANIMATION_DURATION;
    this.grid.clearHover();
    this.beams = [];
    this.powers = [];
    defeatedCat.startDeathAnimation();
    this.caterpillars = [defeatedCat];
    this.eliminatedCaterpillars = CONFIG.BOSS_ROUND.TOTAL_CATERPILLARS;
    this.syncHudUi();
    stopAllMusic();
    playBossLastDefeat();
    this.updateOverlays();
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
    this.topHud?.classList.toggle(
      'hidden',
      this.state !== 'PLAYING' && this.state !== 'BOSS_DEFEAT'
    );
  }

  syncHudUi() {
    const isBossRound = this.round === 'BOSS';
    const chargeRatio = Math.max(
      0,
      Math.min(1, this.energy / CONFIG.ECONOMY.SHIELD_COST)
    );
    const isReady = chargeRatio >= 1;
    const pulseActive = this.hudPulseTimer > 0;

    this.hudEnergy?.classList.toggle('is-ready', isReady);
    this.hudEnergy?.classList.toggle('is-pulse', pulseActive);

    this.hudEnergyRing?.classList.toggle('is-ready', isReady);
    this.hudEnergyRing?.classList.toggle('is-boss', isBossRound);

    if (this.hudRingProgress) {
      const circumference = 188.5;
      this.hudRingProgress.style.strokeDashoffset = (
        circumference *
        (1 - chargeRatio)
      ).toFixed(2);
    }

    if (this.hudShieldIcon instanceof HTMLImageElement) {
      const sprite = isBossRound
        ? (ASSETS.escudoBoss ?? ASSETS.escudo)
        : ASSETS.escudo;
      if (sprite) {
        if (this.lastHudShieldSrc !== sprite.src) {
          this.hudShieldIcon.src = sprite.src;
          this.lastHudShieldSrc = sprite.src;
        }
        this.hudShieldIcon.classList.remove('hidden');
      } else {
        this.hudShieldIcon.classList.add('hidden');
      }
    }

    const totalCaterpillars = isBossRound
      ? CONFIG.BOSS_ROUND.TOTAL_CATERPILLARS
      : CONFIG.WAVES.TOTAL_CATERPILLARS;
    const remainingCaterpillars = Math.max(
      0,
      totalCaterpillars - this.eliminatedCaterpillars
    );
    const remainingRatio = remainingCaterpillars / totalCaterpillars;

    this.hudCaterpillar?.classList.toggle('is-boss', isBossRound);

    if (this.hudCatImg instanceof HTMLImageElement && this.hudCatDots) {
      const bossSprite = ASSETS.superLagartas[0];
      if (isBossRound && bossSprite) {
        if (this.lastHudCatSrc !== bossSprite.src) {
          this.hudCatImg.src = bossSprite.src;
          this.lastHudCatSrc = bossSprite.src;
        }
        this.hudCatImg.classList.remove('hidden');
        this.hudCatDots.classList.add('hidden');
      } else {
        this.hudCatImg.classList.add('hidden');
        this.hudCatDots.classList.remove('hidden');
      }
    }

    if (this.hudCatFill) {
      this.hudCatFill.style.width = `${(remainingRatio * 100).toFixed(2)}%`;
    }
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
    } else if (this.state === 'BOSS_DEFEAT' && !this.isPortraitLocked) {
      this.bossDefeatTimer -= dt;
      for (const cat of this.caterpillars) {
        if (cat.isDying) {
          cat.update(dt, []);
        }
      }
      for (const ft of this.floatingTexts) {
        ft.update(dt);
      }
      this.floatingTexts = this.floatingTexts.filter((f) => f.alive);
      if (this.bossDefeatTimer <= 0) {
        this.caterpillars = [];
        this.finishMatch('VICTORY');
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

    const isBossRound = this.round === 'BOSS';

    // 3. Update Shields and fire beams (old Phase 1 shields are completely inert in Boss Round)
    for (const shield of this.shields) {
      if (!shield.alive) continue;
      const isInertInBoss = isBossRound && !shield.isBoss;
      const hasTargetInLane =
        !isInertInBoss &&
        this.caterpillars.some(
          (cat) =>
            cat.alive &&
            !cat.isSacrificing &&
            !cat.isDying &&
            cat.row === shield.row &&
            cat.x >= shield.x - 16
        );
      const beam = shield.update(dt, hasTargetInLane, isInertInBoss);
      if (beam) {
        this.beams.push(beam);
        playShoot();
      }
    }

    // 4. Update Caterpillars against defenders in their row (Boss caterpillars pass straight over normal shields)
    const prevAliveSoys = this.sojas.map((s) => s.alive);
    for (const cat of this.caterpillars) {
      if (!cat.alive) continue;
      /** @type {(Soja | EscudoIntacta)[]} */
      const laneDefenders = [];
      for (const soy of this.sojas) {
        if (soy.alive && soy.row === cat.row) laneDefenders.push(soy);
      }
      for (const shield of this.shields) {
        if (
          shield.alive &&
          shield.row === cat.row &&
          !(isBossRound && !shield.isBoss)
        ) {
          laneDefenders.push(shield);
        }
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
          const isLastBossCaterpillar =
            this.round === 'BOSS' &&
            this.spawner.allSpawned &&
            !this.caterpillars.some((c) => c !== hitTarget && c.alive) &&
            this.sojas.some((s) => s.alive);
          if (isLastBossCaterpillar) {
            this.startBossDefeatSequence(hitTarget);
            return;
          }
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
    /** @type {Lagarta | null} */
    let lastEliminatedBossCat = null;
    for (const cat of this.caterpillars) {
      if (!cat.alive) {
        this.eliminatedCaterpillars++;
        if (isBossRound) {
          lastEliminatedBossCat = cat;
        }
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
      } else if (lastEliminatedBossCat) {
        this.startBossDefeatSequence(lastEliminatedBossCat);
      } else {
        this.finishMatch('VICTORY');
      }
      return;
    }

    this.syncHudUi();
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
    ctx.fillStyle = CONFIG.COLORS.HUD_BG;
    ctx.fillRect(0, 0, w, hudH);

    ctx.strokeStyle = CONFIG.COLORS.HUD_BORDER;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, hudH);
    ctx.lineTo(w, hudH);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Discreet tutorial balloon pointing to the Escudo Intacta icon in the top HUD.
   * @param {CanvasRenderingContext2D} ctx
   */
  renderTutorialPopup(ctx) {
    const floatOffset = Math.sin(this.tutorialTime * 3.2) * 2.5;
    const boxH = 34;

    ctx.save();
    ctx.font = `600 13px ${CONFIG.FONTS.BODY}`;
    const text = CONFIG.TEXTS.TUTORIAL_PLACE_SHIELD;
    const textW = ctx.measureText(text).width;
    const boxW = textW + 28;

    let pointerX = 56;
    let boxY = CONFIG.CANVAS.HUD_HEIGHT + 8 + floatOffset;

    if (this.hudEnergyRing && this.topHud) {
      const ringRect = this.hudEnergyRing.getBoundingClientRect();
      const hudRect = this.topHud.getBoundingClientRect();
      if (ringRect.width > 0 && hudRect.height > 0) {
        const ringCenter = this.toCanvasCoords(
          ringRect.left + ringRect.width / 2,
          ringRect.bottom
        );
        const hudBottom = this.toCanvasCoords(ringRect.left, hudRect.bottom).y;
        pointerX = Math.max(
          40,
          Math.min(CONFIG.CANVAS.WIDTH - 40, ringCenter.x)
        );
        boxY =
          Math.max(CONFIG.CANVAS.HUD_HEIGHT, hudBottom) + 12 + floatOffset;
      }
    }

    const boxX = Math.max(
      16,
      Math.min(CONFIG.CANVAS.WIDTH - boxW - 16, pointerX - boxW * 0.25)
    );
    const clampedPointerX = Math.max(
      boxX + 18,
      Math.min(boxX + boxW - 18, pointerX)
    );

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
    ctx.lineTo(clampedPointerX - 8, boxY);
    ctx.lineTo(clampedPointerX, boxY - 9);
    ctx.lineTo(clampedPointerX + 8, boxY);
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
