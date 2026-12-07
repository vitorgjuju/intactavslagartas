import { CONFIG } from './config.js';
import { ASSETS, fitDimensions } from './assets.js';
import { EscudoIntacta } from './entities.js';

export class FieldGrid {
  constructor() {
    this.rows = CONFIG.GRID.ROWS;
    this.cols = CONFIG.GRID.COLS;
    this.offsetX = CONFIG.GRID.OFFSET_X;
    this.offsetY = CONFIG.GRID.OFFSET_Y;
    this.cellW = CONFIG.GRID.CELL_WIDTH;
    this.cellH = CONFIG.GRID.CELL_HEIGHT;

    /** @type {{ row: number, col: number } | null} */
    this.hoveredCell = null;

    /** @type {(import('./entities.js').Soja | import('./entities.js').EscudoIntacta | null)[][]} */
    this.cells = [];
    this.reset();
  }

  reset() {
    this.cells = Array.from({ length: this.rows }, () =>
      Array.from({ length: this.cols }, () => null)
    );
    this.hoveredCell = null;
  }

  /**
   * @param {number} row
   * @param {number} col
   */
  getCellRect(row, col) {
    return {
      x: this.offsetX + col * this.cellW,
      y: this.offsetY + row * this.cellH,
      w: this.cellW,
      h: this.cellH,
    };
  }

  /**
   * @param {number} row
   * @param {number} col
   */
  getCellCenter(row, col) {
    return {
      x: this.offsetX + col * this.cellW + this.cellW / 2,
      y: this.offsetY + row * this.cellH + this.cellH / 2,
    };
  }

  /**
   * @param {number} x
   * @param {number} y
   * @returns {{ row: number, col: number } | null}
   */
  pixelToCell(x, y) {
    const col = Math.floor((x - this.offsetX) / this.cellW);
    const row = Math.floor((y - this.offsetY) / this.cellH);
    if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) {
      return null;
    }
    return { row, col };
  }

  /**
   * Any column except the caterpillar entry column can hold a shield once empty.
   * @param {number} col
   */
  isPlantableCol(col) {
    return col >= 0 && col < CONFIG.GRID.ENTRY_COL;
  }

  /**
   * @param {number} row
   * @param {number} col
   */
  canPlantAt(row, col) {
    if (row < 0 || row >= this.rows) return false;
    if (!this.isPlantableCol(col)) return false;
    return this.cells[row][col] === null;
  }

  /**
   * Checks whether an old Phase 1 shield in this cell can be upgraded to Escudo5 during Boss Round.
   * @param {number} row
   * @param {number} col
   * @param {boolean} isBossRound
   */
  canUpgradeAt(row, col, isBossRound) {
    if (!isBossRound || row < 0 || row >= this.rows || !this.isPlantableCol(col)) {
      return false;
    }
    const entity = this.cells[row][col];
    return (
      entity instanceof EscudoIntacta &&
      !entity.isBoss &&
      !entity.isSacrificing
    );
  }

  /**
   * @param {number} row
   * @param {number} col
   * @param {import('./entities.js').Soja | import('./entities.js').EscudoIntacta} entity
   */
  placeEntity(row, col, entity) {
    this.cells[row][col] = entity;
  }

  /**
   * @param {number} row
   * @param {number} col
   */
  clearCell(row, col) {
    if (row >= 0 && row < this.rows && col >= 0 && col < this.cols) {
      this.cells[row][col] = null;
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  updateHover(x, y) {
    const cell = this.pixelToCell(x, y);
    if (cell && this.isPlantableCol(cell.col)) {
      this.hoveredCell = cell;
    } else {
      this.hoveredCell = null;
    }
  }

  clearHover() {
    this.hoveredCell = null;
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} currentEnergy
   * @param {boolean} [isBossRound]
   */
  render(ctx, currentEnergy, isBossRound = false) {
    const totalW = this.cols * this.cellW;
    const totalH = this.rows * this.cellH;
    const radius = CONFIG.GRID.BORDER_RADIUS;
    const borderW = CONFIG.GRID.BORDER_WIDTH;

    // 1. Clip checkerboard soil tiles & hover highlight inside rounded inner rectangle
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(this.offsetX, this.offsetY, totalW, totalH, radius);
    ctx.clip();

    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const { x, y, w, h } = this.getCellRect(row, col);
        const isEven = (row + col) % 2 === 0;
        const tileImg = isEven ? ASSETS.solo1 : ASSETS.solo2;

        if (tileImg) {
          ctx.drawImage(tileImg, x, y, w, h);
        } else {
          ctx.fillStyle = isEven
            ? CONFIG.COLORS.SOIL_LIGHT
            : CONFIG.COLORS.SOIL_DARK;
          ctx.fillRect(x, y, w, h);
        }
      }
    }

    // Subtle hover/selection highlight when placing or upgrading an Escudo Intacta
    if (this.hoveredCell) {
      const { row, col } = this.hoveredCell;
      const { x, y, w, h } = this.getCellRect(row, col);
      const isEmpty = this.cells[row][col] === null;
      const isUpgradeable = this.canUpgradeAt(row, col, isBossRound);
      const canAfford = currentEnergy >= CONFIG.ECONOMY.SHIELD_COST;

      if ((isEmpty || isUpgradeable) && canAfford) {
        ctx.fillStyle = CONFIG.COLORS.HOVER_VALID;
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.strokeStyle = CONFIG.COLORS.HOVER_VALID_BORDER;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

        const cx = x + w / 2;
        const cy = y + h / 2;
        const previewSprite = isBossRound
          ? (ASSETS.escudoBoss ?? ASSETS.escudo)
          : ASSETS.escudo;
        ctx.globalAlpha = 0.5;
        if (previewSprite) {
          const size = isBossRound
            ? fitDimensions(
                previewSprite,
                CONFIG.ENTITIES.SHIELD_BOSS.SPRITE_MAX_W,
                CONFIG.ENTITIES.SHIELD_BOSS.SPRITE_MAX_H
              )
            : fitDimensions(previewSprite, 88, 112);
          ctx.drawImage(
            previewSprite,
            cx - size.w / 2,
            cy - size.h / 2,
            size.w,
            size.h
          );
        } else {
          ctx.fillStyle = CONFIG.COLORS.SHIELD;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 30);
          ctx.lineTo(cx + 26, cy - 18);
          ctx.quadraticCurveTo(cx + 24, cy + 16, cx, cy + 32);
          ctx.quadraticCurveTo(cx - 24, cy + 16, cx - 26, cy - 18);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if ((isEmpty || isUpgradeable) && !canAfford) {
        ctx.fillStyle = CONFIG.COLORS.HOVER_INVALID;
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = CONFIG.COLORS.HOVER_INVALID_BORDER;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
        ctx.setLineDash([]);
      }
    }

    ctx.restore();

    // 2. Gold gradient border framing the exact 3x6 grid
    const halfW = borderW / 2;
    const bx = this.offsetX - halfW;
    const by = this.offsetY - halfW;
    const bw = totalW + borderW;
    const bh = totalH + borderW;

    ctx.save();
    const goldGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    goldGrad.addColorStop(0, CONFIG.COLORS.GOLD_LIGHT);
    goldGrad.addColorStop(0.5, CONFIG.COLORS.GOLD_MID);
    goldGrad.addColorStop(1, CONFIG.COLORS.GOLD_DARK);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;

    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = borderW;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, radius + halfW);
    ctx.stroke();
    ctx.restore();
  }
}
