import { CONFIG } from './config.js';

/**
 * @typedef {Object} LoadedAssets
 * @property {HTMLImageElement | null} solo1
 * @property {HTMLImageElement | null} solo2
 * @property {HTMLImageElement | null} soja
 * @property {HTMLImageElement | null} escudo
 * @property {HTMLImageElement | null} escudoBoss
 * @property {HTMLImageElement | null} poder
 * @property {HTMLImageElement | null} poderBoss
 * @property {HTMLImageElement | null} logo
 * @property {HTMLImageElement | null} trofeu
 * @property {HTMLImageElement | null} intro
 * @property {HTMLImageElement | null} win
 * @property {HTMLImageElement | null} almost
 * @property {HTMLImageElement | null} lose
 * @property {HTMLImageElement | null} bossWarning
 * @property {(HTMLImageElement | null)[]} lagartas
 * @property {(HTMLImageElement | null)[]} superLagartas
 */

/** @type {LoadedAssets} */
export const ASSETS = {
  solo1: null,
  solo2: null,
  soja: null,
  escudo: null,
  escudoBoss: null,
  poder: null,
  poderBoss: null,
  logo: null,
  trofeu: null,
  intro: null,
  win: null,
  almost: null,
  lose: null,
  bossWarning: null,
  lagartas: [null, null, null],
  superLagartas: [null, null, null],
};

/** @type {HTMLCanvasElement | null} */
let tintCanvas = null;
/** @type {CanvasRenderingContext2D | null} */
let tintCtx = null;

/**
 * Loads and decodes a single image into memory cache with safe fallback to null on error.
 * @param {string} src
 * @returns {Promise<HTMLImageElement | null>}
 */
function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .catch(() => {})
          .finally(() => resolve(img));
      } else {
        resolve(img);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Preloads and decodes all game sprites and modal artwork from ./assets/.
 * @returns {Promise<LoadedAssets>}
 */
export async function preloadAssets() {
  const [
    solo1,
    solo2,
    soja,
    escudo,
    escudoBoss,
    poder,
    poderBoss,
    logo,
    trofeu,
    intro,
    win,
    almost,
    lose,
    bossWarning,
    lag0,
    lag1,
    lag2,
    sup0,
    sup1,
    sup2,
  ] = await Promise.all([
    loadImage(CONFIG.ASSETS.SOLO_1),
    loadImage(CONFIG.ASSETS.SOLO_2),
    loadImage(CONFIG.ASSETS.SOJA),
    loadImage(CONFIG.ASSETS.ESCUDO),
    loadImage(CONFIG.ASSETS.ESCUDO_BOSS),
    loadImage(CONFIG.ASSETS.PODER),
    loadImage(CONFIG.ASSETS.PODER_BOSS),
    loadImage(CONFIG.ASSETS.LOGO),
    loadImage(CONFIG.ASSETS.TROFEU),
    loadImage(CONFIG.ASSETS.INTRO),
    loadImage(CONFIG.ASSETS.WIN),
    loadImage(CONFIG.ASSETS.ALMOST),
    loadImage(CONFIG.ASSETS.LOSE),
    loadImage(CONFIG.ASSETS.BOSS_WARNING),
    loadImage(CONFIG.ASSETS.LAGARTAS[0]),
    loadImage(CONFIG.ASSETS.LAGARTAS[1]),
    loadImage(CONFIG.ASSETS.LAGARTAS[2]),
    loadImage(CONFIG.ASSETS.SUPER_LAGARTAS[0]),
    loadImage(CONFIG.ASSETS.SUPER_LAGARTAS[1]),
    loadImage(CONFIG.ASSETS.SUPER_LAGARTAS[2]),
  ]);

  ASSETS.solo1 = solo1;
  ASSETS.solo2 = solo2;
  ASSETS.soja = soja;
  ASSETS.escudo = escudo;
  ASSETS.escudoBoss = escudoBoss;
  ASSETS.poder = poder;
  ASSETS.poderBoss = poderBoss;
  ASSETS.logo = logo;
  ASSETS.trofeu = trofeu;
  ASSETS.intro = intro;
  ASSETS.win = win;
  ASSETS.almost = almost;
  ASSETS.lose = lose;
  ASSETS.bossWarning = bossWarning;
  ASSETS.lagartas = [lag0, lag1, lag2];
  ASSETS.superLagartas = [sup0, sup1, sup2];

  return ASSETS;
}

/**
 * Computes proportional draw dimensions to fit an image inside maxW x maxH.
 * @param {HTMLImageElement} img
 * @param {number} maxW
 * @param {number} maxH
 */
export function fitDimensions(img, maxW, maxH) {
  const nw = img.naturalWidth || img.width || maxW;
  const nh = img.naturalHeight || img.height || maxH;
  const scale = Math.min(maxW / nw, maxH / nh);
  return {
    w: nw * scale,
    h: nh * scale,
  };
}

/**
 * Draws a sprite with an optional white damage/blink flash masked strictly to its alpha channel.
 * @param {CanvasRenderingContext2D} ctx
 * @param {HTMLImageElement} img
 * @param {number} dx
 * @param {number} dy
 * @param {number} dw
 * @param {number} dh
 * @param {number} flashAlpha
 */
export function drawSpriteWithFlash(ctx, img, dx, dy, dw, dh, flashAlpha = 0) {
  ctx.drawImage(img, dx, dy, dw, dh);
  if (flashAlpha <= 0) return;

  const pw = Math.max(1, Math.ceil(dw));
  const ph = Math.max(1, Math.ceil(dh));

  if (!tintCanvas) {
    tintCanvas = document.createElement('canvas');
    tintCtx = tintCanvas.getContext('2d');
  }
  if (!tintCanvas || !tintCtx) return;

  if (tintCanvas.width < pw) tintCanvas.width = pw;
  if (tintCanvas.height < ph) tintCanvas.height = ph;

  tintCtx.clearRect(0, 0, pw, ph);
  tintCtx.globalCompositeOperation = 'source-over';
  tintCtx.drawImage(img, 0, 0, pw, ph);
  tintCtx.globalCompositeOperation = 'source-atop';
  tintCtx.fillStyle = '#FFFFFF';
  tintCtx.fillRect(0, 0, pw, ph);
  tintCtx.globalCompositeOperation = 'source-over';

  ctx.save();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.globalAlpha = ctx.globalAlpha * Math.min(1, flashAlpha);
  ctx.drawImage(tintCanvas, 0, 0, pw, ph, dx, dy, dw, dh);
  ctx.restore();
}
