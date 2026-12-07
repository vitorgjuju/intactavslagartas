import { CONFIG } from './config.js';
import { ASSETS, drawSpriteWithFlash, fitDimensions } from './assets.js';

/**
 * Draws a compact health bar above an entity.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} topY
 * @param {number} width
 * @param {number} hp
 * @param {number} maxHp
 * @param {string} fillColor
 */
function drawHealthBar(ctx, cx, topY, width, hp, maxHp, fillColor) {
  const height = 7;
  const x = cx - width / 2;
  const ratio = Math.max(0, Math.min(1, hp / maxHp));

  ctx.save();
  ctx.fillStyle = CONFIG.COLORS.HP_TRACK;
  ctx.beginPath();
  ctx.roundRect(x - 1, topY - 1, width + 2, height + 2, 4);
  ctx.fill();

  if (ratio > 0) {
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.roundRect(x, topY, Math.max(4, width * ratio), height, 3);
    ctx.fill();
  }

  ctx.strokeStyle = CONFIG.COLORS.HP_BORDER;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x - 1, topY - 1, width + 2, height + 2, 4);
  ctx.stroke();
  ctx.restore();
}

export class Soja {
  /**
   * @param {number} row
   * @param {number} col
   * @param {number} x
   * @param {number} y
   */
  constructor(row, col, x, y) {
    this.row = row;
    this.col = col;
    this.x = x;
    this.y = y;
    this.hp = CONFIG.ENTITIES.SOY.MAX_HP;
    this.maxHp = CONFIG.ENTITIES.SOY.MAX_HP;
    this.radius = CONFIG.ENTITIES.SOY.RADIUS;
    this.alive = true;
    this.hitFlashTimer = 0;
    this.swayPhase = row * 1.4;
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    this.swayPhase += dt * 2.2;
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }
  }

  /**
   * @param {number} amount
   */
  takeDamage(amount) {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.1;
    if (this.hp <= 0) {
      this.alive = false;
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    if (!this.alive) return;
    const sway = Math.sin(this.swayPhase) * 2.2;
    const clusterOffset = CONFIG.ENTITIES.SOY.CLUSTER_OFFSET_X;

    ctx.save();
    ctx.translate(this.x, this.y);

    // Ground shadows under all 3 plants
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    for (const ox of [-clusterOffset, 0, clusterOffset]) {
      ctx.beginPath();
      ctx.ellipse(ox, 46, 34, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (ASSETS.soja) {
      const size = fitDimensions(ASSETS.soja, 108, 128);
      const flashAlpha = this.hitFlashTimer > 0 ? 0.78 : 0;
      const cluster = [
        { ox: -clusterOffset, phaseOffset: -0.55 },
        { ox: clusterOffset, phaseOffset: 0.55 },
        { ox: 0, phaseOffset: 0 },
      ];

      for (const plant of cluster) {
        const plantSwayAngle =
          Math.sin(this.swayPhase + plant.phaseOffset) * 0.045;

        ctx.save();
        ctx.translate(plant.ox, 48);
        ctx.rotate(plantSwayAngle);
        ctx.translate(0, -48);

        drawSpriteWithFlash(
          ctx,
          ASSETS.soja,
          -size.w / 2,
          -size.h / 2 - 4,
          size.w,
          size.h,
          flashAlpha
        );
        ctx.restore();
      }
    } else {
      // Fallback geometric soybean plant
      ctx.strokeStyle = CONFIG.COLORS.SOY_DARK;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 32);
      ctx.quadraticCurveTo(sway * 0.5, 6, sway, -18);
      ctx.stroke();

      const leafColor =
        this.hitFlashTimer > 0 ? '#FFFFFF' : CONFIG.COLORS.SOY;
      const leafHighlight =
        this.hitFlashTimer > 0 ? '#FFFFFF' : CONFIG.COLORS.SOY_LIGHT;

      ctx.save();
      ctx.translate(-16 + sway * 0.6, 2);
      ctx.rotate(-0.45);
      ctx.fillStyle = leafColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = leafHighlight;
      ctx.beginPath();
      ctx.ellipse(-2, -3, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(18 + sway * 0.6, 4);
      ctx.rotate(0.45);
      ctx.fillStyle = leafColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = leafHighlight;
      ctx.beginPath();
      ctx.ellipse(2, -3, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(sway, -22);
      ctx.fillStyle = leafColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = leafHighlight;
      ctx.beginPath();
      ctx.ellipse(-3, -4, 7, 11, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    if (this.hp < this.maxHp) {
      drawHealthBar(ctx, this.x, this.y - 72, 64, this.hp, this.maxHp, CONFIG.COLORS.SOY);
    }
  }
}

export class EscudoIntacta {
  /**
   * @param {number} row
   * @param {number} col
   * @param {number} x
   * @param {number} y
   * @param {boolean} [isBoss]
   */
  constructor(row, col, x, y, isBoss = false) {
    this.row = row;
    this.col = col;
    this.x = x;
    this.y = y;
    this.isBoss = isBoss;

    const stats = isBoss
      ? CONFIG.ENTITIES.SHIELD_BOSS
      : CONFIG.ENTITIES.SHIELD;

    this.hp = stats.MAX_HP;
    this.maxHp = stats.MAX_HP;
    this.radius = stats.RADIUS;
    this.fireInterval = stats.FIRE_INTERVAL;
    this.decayDps = stats.DECAY_DPS;
    this.alive = true;
    // Start ready to fire immediately when a caterpillar enters the lane
    this.fireTimer = this.fireInterval;
    this.recoilTimer = 0;
    this.hitFlashTimer = 0;
    this.isSacrificing = false;
    this.sacrificeTimer = 0;
    this.pulsePhase = Math.random() * Math.PI * 2;
  }

  startSacrifice() {
    if (!this.alive || this.isSacrificing) return;
    this.isSacrificing = true;
    this.sacrificeTimer = CONFIG.ENTITIES.SHIELD.SACRIFICE_DURATION;
  }

  /**
   * @param {number} dt
   * @param {boolean} hasTargetInLane
   * @param {boolean} [isInertInBoss]
   * @returns {Raio | null}
   */
  update(dt, hasTargetInLane, isInertInBoss = false) {
    if (!this.alive) return null;

    if (this.isSacrificing) {
      this.sacrificeTimer = Math.max(0, this.sacrificeTimer - dt);
      if (this.sacrificeTimer <= 0) {
        this.alive = false;
      }
      return null;
    }

    this.pulsePhase += dt * 4.5;

    if (this.recoilTimer > 0) {
      this.recoilTimer = Math.max(0, this.recoilTimer - dt);
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }

    // Old Phase 1 shields become completely inert in Boss Round (wait to be replaced by Escudo5)
    if (isInertInBoss) {
      return null;
    }

    // Gradual life/energy drain over time since planting
    this.takeDamage(this.decayDps * dt, false);
    if (!this.alive) return null;

    this.fireTimer += dt;

    if (hasTargetInLane && this.fireTimer >= this.fireInterval) {
      this.fireTimer = 0;
      this.recoilTimer = CONFIG.ENTITIES.SHIELD.RECOIL_DURATION;
      return new Raio(
        this.row,
        this.x + CONFIG.ENTITIES.BEAM.MUZZLE_OFFSET_X,
        this.y - 2,
        this.isBoss
      );
    }

    if (!hasTargetInLane && this.fireTimer > this.fireInterval) {
      this.fireTimer = this.fireInterval;
    }

    return null;
  }

  /**
   * @param {number} amount
   * @param {boolean} [flash]
   */
  takeDamage(amount, flash = true) {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - amount);
    if (flash) {
      this.hitFlashTimer = CONFIG.ENTITIES.SHIELD.HIT_FLASH_DURATION;
    }
    if (this.hp <= 0) {
      this.alive = false;
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {boolean} [isBossRound]
   */
  render(ctx, isBossRound = false) {
    if (!this.alive) return;

    const recoilOffset =
      this.recoilTimer > 0
        ? -6 * (this.recoilTimer / CONFIG.ENTITIES.SHIELD.RECOIL_DURATION)
        : 0;

    const blinkToggle =
      this.isSacrificing && Math.floor(this.sacrificeTimer * 24) % 2 === 0;
    const showUpgradeGlow =
      !this.isBoss && isBossRound && !this.isSacrificing;
    const upgradePulse = showUpgradeGlow
      ? 0.5 + 0.5 * Math.sin(this.pulsePhase)
      : 0;

    ctx.save();
    if (this.isSacrificing) {
      ctx.globalAlpha = blinkToggle ? 0.25 : 1;
    }
    ctx.translate(this.x + recoilOffset, this.y);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(
      -recoilOffset,
      this.isBoss ? 52 : 44,
      this.isBoss ? 40 : 34,
      10,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Subtle pulsing red upgrade aura behind old Phase 1 shields during Boss Round
    if (showUpgradeGlow) {
      ctx.fillStyle = `rgba(255, 42, 75, ${0.12 + 0.12 * upgradePulse})`;
      ctx.beginPath();
      ctx.arc(0, 0, 44 + upgradePulse * 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright golden aura behind Boss Escudo5
    if (this.isBoss) {
      ctx.fillStyle = 'rgba(255, 224, 120, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.recoilTimer > 0) {
      ctx.fillStyle = this.isBoss
        ? CONFIG.COLORS.BOSS_BEAM
        : CONFIG.COLORS.BEAM;
      ctx.beginPath();
      ctx.arc(this.isBoss ? 44 : 38, -2, this.isBoss ? 10 : 8, 0, Math.PI * 2);
      ctx.fill();
    }

    const sprite = this.isBoss
      ? (ASSETS.escudoBoss ?? ASSETS.escudo)
      : ASSETS.escudo;

    if (sprite) {
      const size = this.isBoss
        ? fitDimensions(
            sprite,
            CONFIG.ENTITIES.SHIELD_BOSS.SPRITE_MAX_W,
            CONFIG.ENTITIES.SHIELD_BOSS.SPRITE_MAX_H
          )
        : fitDimensions(sprite, 88, 112);
      const flashAlpha =
        this.hitFlashTimer > 0 || (this.isSacrificing && !blinkToggle)
          ? 0.85
          : 0;
      ctx.save();
      if (this.isBoss) {
        ctx.shadowColor = CONFIG.COLORS.BOSS_SHIELD_GLOW;
        ctx.shadowBlur = CONFIG.ENTITIES.SHIELD_BOSS.GLOW_BLUR;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      } else if (showUpgradeGlow) {
        ctx.shadowColor = CONFIG.COLORS.UPGRADE_GLOW;
        ctx.shadowBlur = 13 + 7 * upgradePulse;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      } else {
        ctx.shadowColor = CONFIG.COLORS.DROP_SHADOW;
        ctx.shadowBlur = 12;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 6;
      }
      drawSpriteWithFlash(
        ctx,
        sprite,
        -size.w / 2,
        -size.h / 2,
        size.w,
        size.h,
        flashAlpha
      );
      ctx.restore();
    } else {
      const bodyColor =
        this.hitFlashTimer > 0 || (this.isSacrificing && !blinkToggle)
          ? '#FFFFFF'
          : CONFIG.COLORS.SHIELD;
      ctx.fillStyle = bodyColor;
      ctx.strokeStyle = this.isBoss ? '#FFD700' : CONFIG.COLORS.SHIELD_DARK;
      ctx.lineWidth = this.isBoss ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(0, -36);
      ctx.lineTo(30, -22);
      ctx.quadraticCurveTo(28, 18, 0, 38);
      ctx.quadraticCurveTo(-28, 18, -30, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();

    drawHealthBar(
      ctx,
      this.x,
      this.y - (this.isBoss ? 74 : 64),
      this.isBoss ? 74 : 64,
      this.hp,
      this.maxHp,
      this.isBoss ? '#FFD700' : CONFIG.COLORS.SHIELD
    );
  }
}

export class Lagarta {
  /**
   * @param {number} row
   * @param {number} x
   * @param {number} y
   * @param {number} [spriteIndex]
   * @param {boolean} [isBoss]
   */
  constructor(
    row,
    x,
    y,
    spriteIndex = Math.floor(Math.random() * 3),
    isBoss = false
  ) {
    this.row = row;
    this.x = x;
    this.y = y;
    this.spriteIndex = spriteIndex;
    this.isBoss = isBoss;

    const stats = isBoss
      ? CONFIG.ENTITIES.SUPER_CATERPILLAR
      : CONFIG.ENTITIES.CATERPILLAR;

    this.hp = stats.MAX_HP;
    this.maxHp = stats.MAX_HP;
    this.speed = stats.SPEED;
    this.biteDps = stats.BITE_DPS;
    this.radius = stats.RADIUS;
    this.stopDistance = stats.STOP_DISTANCE;
    this.hitFlashDuration = stats.HIT_FLASH_DURATION;
    this.alive = true;
    this.isEating = false;
    this.isSacrificing = false;
    this.sacrificeTimer = 0;
    this.isDying = false;
    this.deathTimer = 0;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.hitFlashTimer = 0;
  }

  startSacrifice() {
    if (!this.alive || this.isSacrificing || this.isDying) return;
    this.isSacrificing = true;
    this.isEating = false;
    this.sacrificeTimer = CONFIG.ENTITIES.SHIELD.SACRIFICE_DURATION;
  }

  startDeathAnimation() {
    this.alive = true;
    this.hp = 0;
    this.isEating = false;
    this.isSacrificing = false;
    this.sacrificeTimer = 0;
    this.isDying = true;
    this.deathTimer = CONFIG.BOSS_ROUND.DEFEAT_ANIMATION_DURATION;
    this.hitFlashTimer = 0;
  }

  /**
   * @param {number} dt
   * @param {(Soja | EscudoIntacta)[]} laneDefenders
   */
  update(dt, laneDefenders) {
    if (!this.alive) return;

    if (this.isDying) {
      this.deathTimer = Math.max(0, this.deathTimer - dt);
      return;
    }

    if (this.isSacrificing) {
      this.sacrificeTimer = Math.max(0, this.sacrificeTimer - dt);
      if (this.sacrificeTimer <= 0) {
        this.alive = false;
      }
      return;
    }

    this.walkPhase += dt * (this.isEating ? 10 : this.isBoss ? 8 : 6.5);
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }

    // Find closest alive defender directly in front (to the left) or overlapping
    /** @type {Soja | EscudoIntacta | null} */
    let target = null;
    let closestX = -Infinity;
    for (const defender of laneDefenders) {
      if (!defender.alive) continue;
      if (defender instanceof EscudoIntacta && defender.isSacrificing) continue;
      const dist = this.x - defender.x;
      if (
        dist <= this.stopDistance &&
        dist >= -this.radius &&
        defender.x > closestX
      ) {
        closestX = defender.x;
        target = defender;
      }
    }

    if (target instanceof EscudoIntacta) {
      target.startSacrifice();
      this.startSacrifice();
      return;
    }

    if (target) {
      this.isEating = true;
      target.takeDamage(this.biteDps * dt);
    } else {
      this.isEating = false;
      this.x -= this.speed * dt;
    }
  }

  /**
   * @param {number} amount
   */
  takeDamage(amount) {
    if (!this.alive || this.isSacrificing || this.isDying) return;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = this.hitFlashDuration;
    if (this.hp <= 0) {
      this.alive = false;
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    if (!this.alive) return;

    const deathBlinkTransparent =
      this.isDying &&
      Math.floor(this.deathTimer / CONFIG.BOSS_ROUND.DEFEAT_BLINK_INTERVAL) %
        2 ===
        1;
    const blinkToggle =
      this.isSacrificing && Math.floor(this.sacrificeTimer * 24) % 2 === 0;
    const isFlashing =
      this.hitFlashTimer > 0 ||
      (this.isSacrificing && !blinkToggle) ||
      (this.isDying && !deathBlinkTransparent);
    const bodyColor = isFlashing
      ? '#FFFFFF'
      : this.isBoss
        ? CONFIG.COLORS.NEON_GREEN
        : CONFIG.COLORS.CATERPILLAR;

    ctx.save();
    if (this.isDying) {
      ctx.globalAlpha = deathBlinkTransparent ? 0.16 : 1;
    } else if (this.isSacrificing) {
      ctx.globalAlpha = blinkToggle ? 0.25 : 1;
    }
    ctx.translate(this.x, this.y);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(
      2,
      this.isBoss ? 34 : 26,
      this.isBoss ? 64 : 48,
      this.isBoss ? 13 : 10,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    const sprite = this.isBoss
      ? (ASSETS.superLagartas[this.spriteIndex] ?? ASSETS.superLagartas[0])
      : (ASSETS.lagartas[this.spriteIndex] ?? ASSETS.lagartas[0]);

    if (sprite) {
      const size = this.isBoss
        ? fitDimensions(
            sprite,
            CONFIG.ENTITIES.SUPER_CATERPILLAR.SPRITE_MAX_W,
            CONFIG.ENTITIES.SUPER_CATERPILLAR.SPRITE_MAX_H
          )
        : fitDimensions(sprite, 120, 54);
      const flashAlpha =
        this.hitFlashTimer > 0 ||
        (this.isSacrificing && !blinkToggle) ||
        (this.isDying && !deathBlinkTransparent)
          ? 0.88
          : 0;

      // Subtle squash & stretch crawl animation anchored at base
      const squashAmp = this.isSacrificing || this.isDying ? 0 : 0.065;
      const scaleX = 1 + Math.sin(this.walkPhase) * squashAmp;
      const scaleY = 1 - Math.sin(this.walkPhase) * (squashAmp * 0.85);

      ctx.save();
      ctx.translate(0, 24);
      ctx.scale(scaleX, scaleY);
      ctx.translate(0, -24);

      if (this.isBoss) {
        ctx.shadowColor = CONFIG.COLORS.NEON_GREEN;
        ctx.shadowBlur = CONFIG.ENTITIES.SUPER_CATERPILLAR.GLOW_BLUR;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      }

      drawSpriteWithFlash(
        ctx,
        sprite,
        -size.w / 2,
        -size.h / 2 + 4,
        size.w,
        size.h,
        flashAlpha
      );
      ctx.restore();
    } else {
      const scale = this.isBoss ? 1.3 : 1;
      const segments = [
        { ox: 34 * scale, r: 15 * scale },
        { ox: 18 * scale, r: 18 * scale },
        { ox: 0, r: 20 * scale },
        { ox: -18 * scale, r: 22 * scale },
      ];

      ctx.save();
      if (this.isBoss) {
        ctx.shadowColor = CONFIG.COLORS.NEON_GREEN;
        ctx.shadowBlur = CONFIG.ENTITIES.SUPER_CATERPILLAR.GLOW_BLUR;
      }
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const bob =
          this.isDying
            ? 0
            : Math.sin(this.walkPhase - i * 0.9) * (this.isEating ? 2 : 4);
        const cy = 6 + bob;
        ctx.fillStyle = bodyColor;
        ctx.strokeStyle = this.isBoss
          ? '#124D06'
          : CONFIG.COLORS.CATERPILLAR_DARK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(seg.ox, cy, seg.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    if (!this.isDying) {
      drawHealthBar(
        ctx,
        this.x,
        this.y - (this.isBoss ? 48 : 38),
        this.isBoss ? 80 : 64,
        this.hp,
        this.maxHp,
        this.isBoss ? CONFIG.COLORS.NEON_GREEN : CONFIG.COLORS.CATERPILLAR
      );
    }
  }
}

export class Raio {
  /**
   * @param {number} row
   * @param {number} x
   * @param {number} y
   * @param {boolean} [isBoss]
   */
  constructor(row, x, y, isBoss = false) {
    this.row = row;
    this.x = x;
    this.y = y;
    this.isBoss = isBoss;
    this.speed = isBoss
      ? CONFIG.ENTITIES.SHIELD_BOSS.BEAM_SPEED
      : CONFIG.ENTITIES.BEAM.SPEED;
    this.damage = isBoss
      ? CONFIG.ENTITIES.SHIELD_BOSS.DAMAGE
      : CONFIG.ENTITIES.BEAM.DAMAGE;
    this.width = isBoss
      ? CONFIG.ENTITIES.SHIELD_BOSS.BEAM_WIDTH
      : CONFIG.ENTITIES.BEAM.WIDTH;
    this.height = isBoss
      ? CONFIG.ENTITIES.SHIELD_BOSS.BEAM_HEIGHT
      : CONFIG.ENTITIES.BEAM.HEIGHT;
    this.alive = true;
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    if (!this.alive) return;
    this.x += this.speed * dt;
    if (this.x > CONFIG.CANVAS.WIDTH + 50) {
      this.alive = false;
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    if (!this.alive) return;

    ctx.save();
    ctx.translate(this.x, this.y);

    // Outer glow
    ctx.fillStyle = this.isBoss
      ? CONFIG.COLORS.BOSS_BEAM_GLOW
      : CONFIG.COLORS.BEAM_GLOW;
    ctx.beginPath();
    ctx.roundRect(
      -this.width / 2 - 5,
      -this.height / 2 - 4,
      this.width + 10,
      this.height + 8,
      9
    );
    ctx.fill();

    // Main energy beam
    ctx.fillStyle = this.isBoss
      ? CONFIG.COLORS.BOSS_BEAM
      : CONFIG.COLORS.BEAM;
    ctx.beginPath();
    ctx.roundRect(
      -this.width / 2,
      -this.height / 2,
      this.width,
      this.height,
      5
    );
    ctx.fill();

    // White hot core
    ctx.fillStyle = this.isBoss
      ? CONFIG.COLORS.BOSS_BEAM_CORE
      : CONFIG.COLORS.BEAM_CORE;
    ctx.beginPath();
    ctx.roundRect(-this.width / 3, -2.5, (this.width * 2) / 3, 5, 2.5);
    ctx.fill();

    ctx.restore();
  }
}

export class Poder {
  /**
   * @param {number} x
   * @param {number} targetY
   * @param {boolean} [isBoss]
   */
  constructor(x, targetY, isBoss = false) {
    this.x = x;
    this.y = CONFIG.CANVAS.HUD_HEIGHT - 16;
    this.targetY = targetY;
    this.isBoss = isBoss;
    this.radius = CONFIG.ECONOMY.POWER_RADIUS;
    this.hitRadius = CONFIG.ECONOMY.POWER_HIT_RADIUS;
    this.landed = false;
    this.lifeTimer = 0;
    this.pulsePhase = Math.random() * Math.PI * 2;
    this.alive = true;
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    if (!this.alive) return;
    this.pulsePhase += dt * 5;
    this.lifeTimer += dt;

    if (!this.landed) {
      this.y += CONFIG.ECONOMY.POWER_FALL_SPEED * dt;
      if (this.y >= this.targetY) {
        this.y = this.targetY;
        this.landed = true;
      }
    }

    if (this.lifeTimer >= CONFIG.ECONOMY.POWER_LIFETIME) {
      this.alive = false;
    }
  }

  /**
   * @param {number} px
   * @param {number} py
   * @returns {boolean}
   */
  containsPoint(px, py) {
    const dx = px - this.x;
    const dy = py - this.y;
    return dx * dx + dy * dy <= this.hitRadius * this.hitRadius;
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    if (!this.alive) return;

    const remaining = CONFIG.ECONOMY.POWER_LIFETIME - this.lifeTimer;
    let opacity = 1;
    if (remaining <= CONFIG.ECONOMY.POWER_BLINK_WARNING) {
      opacity = 0.35 + 0.65 * Math.abs(Math.sin(this.lifeTimer * 9));
    }

    const pulseScale = 1 + 0.16 * Math.sin(this.pulsePhase);
    const bobOffset = this.landed ? Math.sin(this.pulsePhase * 0.6) * 3 : 0;

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(this.x, this.y + bobOffset);

    // Pulsing outer aura (brighter golden-white glow in Boss Round)
    ctx.fillStyle = this.isBoss
      ? CONFIG.COLORS.BOSS_POWER_GLOW
      : CONFIG.COLORS.POWER_GLOW;
    ctx.beginPath();
    ctx.arc(
      0,
      0,
      this.radius * (this.isBoss ? 1.8 : 1.55) * pulseScale,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Ground shadow when landed
    if (this.landed) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 30 - bobOffset, 18, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const sprite = this.isBoss
      ? (ASSETS.poderBoss ?? ASSETS.poder)
      : ASSETS.poder;

    if (sprite) {
      const size = fitDimensions(sprite, this.isBoss ? 64 : 58, this.isBoss ? 64 : 58);
      ctx.save();
      if (this.isBoss) {
        ctx.shadowColor = CONFIG.COLORS.BOSS_POWER_GLOW;
        ctx.shadowBlur = 20;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      } else {
        ctx.shadowColor = CONFIG.COLORS.DROP_SHADOW;
        ctx.shadowBlur = 12;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 5;
      }
      ctx.drawImage(
        sprite,
        -size.w / 2,
        -size.h / 2,
        size.w,
        size.h
      );
      ctx.restore();
    } else {
      ctx.fillStyle = this.isBoss ? '#D4AF37' : CONFIG.COLORS.POWER;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}

export class FloatingText {
  /**
   * @param {number} x
   * @param {number} y
   * @param {string} text
   * @param {string} color
   */
  constructor(x, y, text, color) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.elapsed = 0;
    this.duration = CONFIG.ECONOMY.FLOATING_TEXT_DURATION;
    this.alive = true;
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    this.elapsed += dt;
    this.y -= 44 * dt;
    if (this.elapsed >= this.duration) {
      this.alive = false;
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    if (!this.alive) return;
    const alpha = Math.max(0, 1 - this.elapsed / this.duration);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `800 22px ${CONFIG.FONTS.DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(14, 18, 14, 0.9)';
    ctx.lineWidth = 4;
    ctx.strokeText(this.text, this.x, this.y);
    ctx.fillStyle = this.color;
    ctx.fillText(this.text, this.x, this.y);
    ctx.restore();
  }
}

export class ConfettiBurst {
  constructor() {
    /**
     * @type {{
     *   x: number,
     *   y: number,
     *   vx: number,
     *   vy: number,
     *   w: number,
     *   h: number,
     *   color: string,
     *   rotation: number,
     *   rotationSpeed: number,
     *   flipPhase: number,
     *   flipSpeed: number,
     *   life: number,
     *   maxLife: number
     * }[]}
     */
    this.particles = [];
  }

  /**
   * Spawns a burst of confetti from the center of the 1280x720 stage.
   */
  trigger() {
    this.particles = [];
    const cx = CONFIG.CANVAS.WIDTH / 2;
    const cy = CONFIG.CANVAS.HEIGHT / 2;
    const colors = CONFIG.CONFETTI.COLORS;

    for (let i = 0; i < CONFIG.CONFETTI.COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 220 + Math.random() * 540;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 28,
        y: cy + (Math.random() - 0.5) * 28,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 220,
        w: 7 + Math.random() * 7,
        h: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 11,
        flipPhase: Math.random() * Math.PI * 2,
        flipSpeed: 4 + Math.random() * 7,
        life: 0,
        maxLife: CONFIG.CONFETTI.DURATION * (0.75 + Math.random() * 0.35),
      });
    }
  }

  clear() {
    this.particles = [];
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    if (this.particles.length === 0) return;

    const dragFactor = Math.pow(CONFIG.CONFETTI.DRAG, dt * 60);
    for (const p of this.particles) {
      p.life += dt;
      p.vx *= dragFactor;
      p.vy = p.vy * dragFactor + CONFIG.CONFETTI.GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.rotationSpeed * dt;
      p.flipPhase += p.flipSpeed * dt;
    }

    this.particles = this.particles.filter(
      (p) => p.life < p.maxLife && p.y < CONFIG.CANVAS.HEIGHT + 40
    );
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.clearRect(0, 0, CONFIG.CANVAS.WIDTH, CONFIG.CANVAS.HEIGHT);
    if (this.particles.length === 0) return;

    for (const p of this.particles) {
      const fadeRatio = Math.max(0, 1 - p.life / p.maxLife);
      const alpha = fadeRatio < 0.25 ? fadeRatio / 0.25 : 1;
      const tiltScale = Math.cos(p.flipPhase);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.scale(1, Math.abs(tiltScale) * 0.85 + 0.15);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
  }
}
