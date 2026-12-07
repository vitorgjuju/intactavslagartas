import { CONFIG } from './config.js';
import { Lagarta, Poder } from './entities.js';

/**
 * Generates a balanced shuffled row sequence so all 3 lanes are challenged.
 * @param {number} count
 * @returns {number[]}
 */
function buildBalancedRows(count) {
  const rows = [];
  let bag = [];
  for (let i = 0; i < count; i++) {
    if (bag.length === 0) {
      bag = [0, 1, 2];
      for (let j = bag.length - 1; j > 0; j--) {
        const k = Math.floor(Math.random() * (j + 1));
        const tmp = bag[j];
        bag[j] = bag[k];
        bag[k] = tmp;
      }
    }
    const nextRow = bag.pop();
    if (nextRow !== undefined) {
      rows.push(nextRow);
    }
  }
  return rows;
}

export class WaveSpawner {
  /**
   * @param {import('./grid.js').FieldGrid} grid
   */
  constructor(grid) {
    this.grid = grid;
    /** @type {{ time: number, row: number, momentId: number, momentLabel: string }[]} */
    this.schedule = [];
    this.nextIndex = 0;
    this.elapsed = 0;
    this.powerTimer = 0;
    this.nextPowerDelay = CONFIG.ECONOMY.POWER_SPAWN_INTERVAL;
    this.currentMomentId = 1;
    this.currentMomentLabel = CONFIG.WAVES.MOMENTS[0].label;
    this.isBossMode = false;
    /** @type {number[]} */
    this.recentTypes = [];
    this.reset();
  }

  reset() {
    this.isBossMode = false;
    this.recentTypes = [];
    this.elapsed = 0;
    this.powerTimer = 0;
    this.nextPowerDelay = CONFIG.ECONOMY.POWER_SPAWN_INTERVAL;
    this.nextIndex = 0;

    const total = CONFIG.WAVES.TOTAL_CATERPILLARS;
    const rows = buildBalancedRows(total);
    this.schedule = [];

    let rowCursor = 0;
    for (const moment of CONFIG.WAVES.MOMENTS) {
      for (const spawnTime of moment.times) {
        if (rowCursor >= total) break;
        this.schedule.push({
          time: spawnTime,
          row: rows[rowCursor] ?? 0,
          momentId: moment.id,
          momentLabel: moment.label,
        });
        rowCursor++;
      }
    }

    // Safety fallback: guarantee exact TOTAL_CATERPILLARS entries
    let lastTime =
      this.schedule.length > 0
        ? this.schedule[this.schedule.length - 1].time
        : 1.5;
    const lastMoment =
      CONFIG.WAVES.MOMENTS[CONFIG.WAVES.MOMENTS.length - 1];
    while (this.schedule.length < total) {
      lastTime += 2.0;
      this.schedule.push({
        time: lastTime,
        row: rows[this.schedule.length] ?? this.schedule.length % CONFIG.GRID.ROWS,
        momentId: lastMoment.id,
        momentLabel: lastMoment.label,
      });
    }

    this.schedule.sort((a, b) => a.time - b.time);

    this.currentMomentId = CONFIG.WAVES.MOMENTS[0].id;
    this.currentMomentLabel = CONFIG.WAVES.MOMENTS[0].label;
  }

  startBossWave() {
    this.isBossMode = true;
    this.recentTypes = [];
    this.elapsed = 0;
    this.powerTimer = 0;
    this.nextPowerDelay = CONFIG.ECONOMY.POWER_AFTER_SHIELD_DELAY;
    this.nextIndex = 0;

    const total = CONFIG.BOSS_ROUND.TOTAL_CATERPILLARS;
    const rows = buildBalancedRows(total);
    this.schedule = [];

    for (let i = 0; i < total; i++) {
      const time =
        CONFIG.BOSS_ROUND.SPAWN_TIMES[i] ??
        (i === 0 ? 0.8 : (CONFIG.BOSS_ROUND.SPAWN_TIMES[CONFIG.BOSS_ROUND.SPAWN_TIMES.length - 1] ?? 15) + i * 2.0);
      this.schedule.push({
        time,
        row: rows[i] ?? i % CONFIG.GRID.ROWS,
        momentId: 4,
        momentLabel: CONFIG.TEXTS.TITLE_BOSS_TRANSITION,
      });
    }

    this.schedule.sort((a, b) => a.time - b.time);
    this.currentMomentId = 4;
    this.currentMomentLabel = CONFIG.TEXTS.TITLE_BOSS_TRANSITION;
  }

  onShieldPlaced() {
    this.powerTimer = 0;
    this.nextPowerDelay = CONFIG.ECONOMY.POWER_AFTER_SHIELD_DELAY;
  }

  /**
   * @param {number} dt
   * @param {Lagarta[]} caterpillars
   * @param {Poder[]} powers
   * @param {boolean} isRingFull
   */
  update(dt, caterpillars, powers, isRingFull) {
    this.elapsed += dt;

    // Guaranteed caterpillar spawn up to exact schedule total
    while (
      this.nextIndex < this.schedule.length &&
      this.elapsed >= this.schedule[this.nextIndex].time
    ) {
      const event = this.schedule[this.nextIndex];
      this.currentMomentId = event.momentId;
      this.currentMomentLabel = event.momentLabel;

      const entryCenter = this.grid.getCellCenter(
        event.row,
        CONFIG.GRID.ENTRY_COL
      );
      const xOffset = this.isBossMode
        ? CONFIG.ENTITIES.SUPER_CATERPILLAR.SPAWN_X_OFFSET
        : CONFIG.ENTITIES.CATERPILLAR.SPAWN_X_OFFSET;
      const spawnX =
        this.grid.offsetX + this.grid.cols * this.grid.cellW + xOffset;

      const spriteCount = this.isBossMode
        ? CONFIG.ASSETS.SUPER_LAGARTAS.length
        : CONFIG.ASSETS.LAGARTAS.length;
      const spriteIndex = this.pickNextCaterpillarType(spriteCount);
      caterpillars.push(
        new Lagarta(
          event.row,
          spawnX,
          entryCenter.y,
          spriteIndex,
          this.isBossMode
        )
      );
      this.nextIndex++;
    }

    // Pause power spawning when the energy ring is full OR a power is already on screen
    const hasActivePower = powers.some((p) => p.alive);
    if (isRingFull || hasActivePower) {
      this.powerTimer = 0;
      return;
    }

    // Resume power timer as soon as previous power is gone and ring is not full
    this.powerTimer += dt;
    if (this.powerTimer >= this.nextPowerDelay) {
      this.powerTimer = 0;
      this.nextPowerDelay = CONFIG.ECONOMY.POWER_SPAWN_INTERVAL;
      powers.push(this.createRandomPower());
    }
  }

  /**
   * @returns {Poder}
   */
  createRandomPower() {
    const minX =
      this.grid.offsetX +
      CONFIG.GRID.PLANTABLE_COL_START * this.grid.cellW +
      24;
    const maxX =
      this.grid.offsetX +
      (CONFIG.GRID.PLANTABLE_COL_END + 1) * this.grid.cellW -
      24;
    const x = minX + Math.random() * (maxX - minX);
    const targetY =
      CONFIG.ECONOMY.POWER_MIN_TARGET_Y +
      Math.random() *
        (CONFIG.ECONOMY.POWER_MAX_TARGET_Y - CONFIG.ECONOMY.POWER_MIN_TARGET_Y);

    return new Poder(x, targetY, this.isBossMode);
  }

  /**
   * Picks a caterpillar sprite type guaranteed to differ from the last 2 spawned types.
   * @param {number} spriteCount
   * @returns {number}
   */
  pickNextCaterpillarType(spriteCount) {
    /** @type {number[]} */
    const available = [];
    for (let i = 0; i < spriteCount; i++) {
      if (!this.recentTypes.includes(i)) {
        available.push(i);
      }
    }

    const pool =
      available.length > 0
        ? available
        : Array.from({ length: spriteCount }, (_, i) => i);
    const chosen = pool[Math.floor(Math.random() * pool.length)] ?? 0;

    this.recentTypes.push(chosen);
    if (this.recentTypes.length > 2) {
      this.recentTypes.shift();
    }
    return chosen;
  }

  get spawnedCount() {
    return this.nextIndex;
  }

  get totalCount() {
    return this.schedule.length;
  }

  get allSpawned() {
    return this.nextIndex >= this.schedule.length;
  }
}
