(function () {
  window.BladeDash = window.BladeDash || {};

  const ENEMY_CONFIGS = {
    ronin: {
      name: 'Shadow Ronin',
      hp: 2,
      speed: 132,
      w: 34,
      h: 52,
      score: 100,
      color: '#e11d48',
      accent: '#fda4af',
      hasShield: false
    },
    guard: {
      name: 'Iron Vanguard',
      hp: 3,
      speed: 98,
      w: 40,
      h: 56,
      score: 160,
      color: '#6366f1',
      accent: '#a5b4fc',
      hasShield: true
    },
    lancer: {
      name: 'Crimson Lancer',
      hp: 2,
      speed: 148,
      w: 34,
      h: 50,
      score: 140,
      color: '#ea580c',
      accent: '#fdba74',
      hasShield: false
    },
    leaper: {
      name: 'Night Stalker',
      hp: 2,
      speed: 165,
      w: 32,
      h: 46,
      score: 150,
      color: '#a855f7',
      accent: '#d8b4fe',
      hasShield: false
    }
  };

  class Enemy {
    constructor(type, x, y, waveScale = 1) {
      const cfg = ENEMY_CONFIGS[type] || ENEMY_CONFIGS.ronin;
      this.type = type;
      this.name = cfg.name;
      this.x = x;
      this.y = y;
      this.w = cfg.w;
      this.h = cfg.h;
      this.vx = 0;
      this.vy = 0;
      this.facing = -1;

      this.maxHp = cfg.hp + (waveScale >= 5 && type === 'guard' ? 1 : 0);
      this.hp = this.maxHp;
      this.speed = cfg.speed * Math.min(1.32, 1 + (waveScale - 1) * 0.05);
      this.scoreValue = cfg.score;
      this.color = cfg.color;
      this.accent = cfg.accent;
      this.hasFrontShield = cfg.hasShield;

      // Combat & Short Attack Window states
      // state: 'approach' | 'windup' | 'attack' | 'recover' | 'exposed' | 'dying'
      this.state = 'approach';
      this.stateTimer = 0;
      this.exposedTimer = 0;
      this.exposedMax = 1.2;
      this.hitFlashTimer = 0;
      this.dyingTimer = 0;
      this.attackCooldown = 0.6;
      this.jumpCooldown = 1.4;
      this.hitPlayerThisSwing = false;
      this.onGround = false;
      this.animTime = Math.random() * 6;
    }

    get centerX() {
      return this.x + this.w * 0.5;
    }

    get centerY() {
      return this.y + this.h * 0.5;
    }

    get isDead() {
      return this.state === 'dying';
    }

    get isWindowOpen() {
      return this.exposedTimer > 0 && !this.isDead;
    }

    triggerExposedWindow(duration = 1.25, sound, particles) {
      if (this.isDead) return;
      const wasExposed = this.exposedTimer > 0;
      this.exposedTimer = Math.max(this.exposedTimer, duration);
      this.exposedMax = duration;
      this.state = 'exposed';
      this.stateTimer = duration;
      this.hitPlayerThisSwing = false;
      // Stagger backward slightly
      this.vx = -this.facing * 95;
      if (!wasExposed) {
        if (sound) sound.playExpose();
        if (particles) {
          particles.spawnBurst(this.centerX, this.centerY, '#fbbf24', 10, 180, 3.5);
          particles.spawnFloatingText(
            this.centerX,
            this.y - 16,
            this.hasFrontShield ? 'GUARD BROKEN!' : 'OPEN WINDOW!',
            '#38bdf8',
            0.95
          );
        }
      }
    }

    takeHit(damage, knockDir, isWindowStrike, sound, particles) {
      if (this.isDead) return { hit: false, killed: false, blocked: false };

      // Iron Vanguard blocks normal frontal hits unless exposed or hit from behind!
      if (this.hasFrontShield && !this.isWindowOpen && knockDir !== this.facing) {
        // knockDir === 1 means player attacked rightward into enemy's left-facing front (facing === -1)
        const hittingFront = (knockDir > 0 && this.facing < 0) || (knockDir < 0 && this.facing > 0);
        if (hittingFront) {
          this.vx = knockDir * 90;
          sound.playShieldBlock();
          particles.spawnDirectionalSparks(this.centerX - this.facing * 12, this.centerY, -knockDir, '#93c5fd', 9);
          particles.spawnFloatingText(this.centerX, this.y - 14, 'BLOCKED! DASH THROUGH', '#93c5fd', 0.85);
          return { hit: false, killed: false, blocked: true };
        }
      }

      this.hp -= damage;
      this.hitFlashTimer = 0.14;
      this.vx = knockDir * (isWindowStrike ? 280 : 180);
      this.vy = -120;

      if (this.hp <= 0) {
        this.hp = 0;
        this.state = 'dying';
        this.dyingTimer = 0.36;
        this.exposedTimer = 0;
        sound.playDefeat();
        particles.spawnBurst(
          this.centerX,
          this.centerY,
          isWindowStrike ? '#fbbf24' : this.color,
          20,
          280,
          4.5
        );
        return { hit: true, killed: true, blocked: false };
      }

      if (isWindowStrike) {
        // Consume exposed window on heavy strike
        this.exposedTimer = 0;
        this.state = 'recover';
        this.stateTimer = 0.4;
      }

      sound.playHit();
      particles.spawnDirectionalSparks(this.centerX, this.centerY, knockDir, isWindowStrike ? '#fbbf24' : '#f8fafc', 11);
      return { hit: true, killed: false, blocked: false };
    }

    update(dt, player, world, particles) {
      this.animTime += dt;
      if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
      if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);

      if (this.state === 'dying') {
        this.dyingTimer -= dt;
        this.x += this.vx * dt * 0.4;
        this.y -= 35 * dt;
        return this.dyingTimer > 0;
      }

      if (this.exposedTimer > 0) {
        this.exposedTimer = Math.max(0, this.exposedTimer - dt);
        if (this.exposedTimer <= 0 && this.state === 'exposed') {
          this.state = 'approach';
        }
      }

      const dx = player.centerX - this.centerX;
      const dy = player.centerY - this.centerY;
      const absDx = Math.abs(dx);

      if (this.state === 'exposed') {
        this.vx *= Math.pow(0.02, dt);
      } else if (this.state === 'approach') {
        this.facing = dx >= 0 ? 1 : -1;

        // Leaper jumps to reach elevated player or close gap
        if (this.type === 'leaper' && this.onGround && this.jumpCooldown <= 0) {
          if (dy < -45 || (absDx > 160 && absDx < 310)) {
            this.vy = -590;
            this.vx = this.facing * this.speed * 1.45;
            this.onGround = false;
            this.jumpCooldown = 1.9;
          }
        }

        const triggerRange = this.type === 'lancer' ? 195 : 58;
        if (absDx > triggerRange) {
          this.vx = this.facing * this.speed;
        } else if (this.attackCooldown <= 0 && Math.abs(dy) < 70) {
          this.state = 'windup';
          this.stateTimer = this.type === 'lancer' ? 0.56 : 0.44;
          this.vx = 0;
          this.hitPlayerThisSwing = false;
        } else {
          this.vx = 0;
        }
      } else if (this.state === 'windup') {
        this.stateTimer -= dt;
        this.vx *= 0.85;
        if (this.stateTimer <= 0) {
          this.state = 'attack';
          if (this.type === 'lancer') {
            this.stateTimer = 0.25;
            this.vx = this.facing * 490;
          } else {
            this.stateTimer = 0.16;
            this.vx = this.facing * 140;
          }
        }
      } else if (this.state === 'attack') {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          // Enter short recovery window where player can counter-strike!
          this.state = 'recover';
          this.stateTimer = 0.65;
          this.exposedTimer = Math.max(this.exposedTimer, 0.55);
          this.exposedMax = 0.55;
          this.attackCooldown = 0.95;
          this.vx = 0;
        }
      } else if (this.state === 'recover') {
        this.stateTimer -= dt;
        this.vx *= 0.88;
        if (this.stateTimer <= 0) {
          this.state = 'approach';
        }
      }

      // Gravity
      this.vy += world.gravity * dt;
      if (this.vy > 920) this.vy = 920;

      const prevX = this.x;
      this.x += this.vx * dt;

      if (this.x < 14) {
        this.x = 14;
        this.vx = 0;
      } else if (this.x + this.w > world.width - 14) {
        this.x = world.width - 14 - this.w;
        this.vx = 0;
      }

      // Obstacle interaction (jump over pillars if stuck)
      for (const obs of world.obstacles) {
        if (this._rectsOverlap(this.x, this.y, this.w, this.h, obs.x, obs.y, obs.w, obs.h)) {
          if (prevX + this.w <= obs.x + 6) {
            this.x = obs.x - this.w;
            if (this.onGround) {
              this.vy = -520;
              this.onGround = false;
            }
          } else if (prevX >= obs.x + obs.w - 6) {
            this.x = obs.x + obs.w;
            if (this.onGround) {
              this.vy = -520;
              this.onGround = false;
            }
          }
        }
      }

      const prevBottom = this.y + this.h;
      this.y += this.vy * dt;
      this.onGround = false;

      if (this.y + this.h >= world.groundY) {
        this.y = world.groundY - this.h;
        this.vy = 0;
        this.onGround = true;
      }

      for (const obs of world.obstacles) {
        if (this.x + this.w > obs.x + 2 && this.x < obs.x + obs.w - 2) {
          if (this.vy >= 0 && prevBottom <= obs.y + 8 && this.y + this.h >= obs.y) {
            this.y = obs.y - this.h;
            this.vy = 0;
            this.onGround = true;
          }
        }
      }

      // Leaper can land on elevated platforms
      if (this.type === 'leaper' && this.vy >= 0) {
        for (const plat of world.platforms) {
          if (this.x + this.w > plat.x + 4 && this.x < plat.x + plat.w - 4) {
            if (prevBottom <= plat.y + 10 && this.y + this.h >= plat.y) {
              this.y = plat.y - this.h;
              this.vy = 0;
              this.onGround = true;
              break;
            }
          }
        }
      }

      return true;
    }

    getAttackHitbox() {
      if (this.state !== 'attack') return null;
      if (this.type === 'lancer') {
        return { x: this.x - 4, y: this.y + 8, w: this.w + 8, h: this.h - 12 };
      }
      const reach = 42;
      return {
        x: this.facing > 0 ? this.x + this.w - 6 : this.x - reach + 6,
        y: this.y + 6,
        w: reach,
        h: this.h - 10
      };
    }

    _rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    }

    draw(ctx) {
      ctx.save();
      const cx = this.centerX;
      const cy = this.centerY;

      if (this.state === 'dying') {
        const t = Math.max(0, this.dyingTimer / 0.36);
        ctx.globalAlpha = t;
        // Split-slice defeat animation
        const split = (1 - t) * 18;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(this.x - split, this.y, this.w, this.h * 0.48);
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x + split, this.y + this.h * 0.52, this.w, this.h * 0.48);
        ctx.restore();
        return;
      }

      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.beginPath();
      ctx.ellipse(cx, this.y + this.h, 16, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Golden Timing Ring when short attack window is open!
      if (this.isWindowOpen) {
        const ratio = Math.max(0, Math.min(1, this.exposedTimer / this.exposedMax));
        ctx.save();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3.5;
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(cx, cy, 34, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
        ctx.stroke();

        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('STRIKE!', cx, this.y - 20);
        ctx.restore();
      }

      // Crimson windup telegraph
      if (this.state === 'windup') {
        ctx.save();
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx + this.facing * 10, this.y + 16, 12 + Math.sin(this.animTime * 28) * 3, 0, Math.PI * 2);
        ctx.stroke();
        if (this.type === 'lancer') {
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + this.facing * 170, cy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Body
      const bodyColor = this.hitFlashTimer > 0 ? '#ffffff' : this.color;
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.roundRect(this.x + 3, this.y + 14, this.w - 6, this.h - 14, 6);
      ctx.fill();

      // Head / Mask
      ctx.fillStyle = this.hitFlashTimer > 0 ? '#ffffff' : '#1e1b2e';
      ctx.beginPath();
      ctx.arc(cx, this.y + 11, 11, 0, Math.PI * 2);
      ctx.fill();

      // Glowing eyes
      ctx.fillStyle = this.isWindowOpen ? '#fbbf24' : '#f43f5e';
      ctx.fillRect(cx + this.facing * 4 - 2, this.y + 9, 5, 3);

      // Front Shield for Iron Vanguard (visual cue to Dash Through!)
      if (this.hasFrontShield && !this.isWindowOpen) {
        const sx = this.facing > 0 ? this.x + this.w - 1 : this.x - 6;
        ctx.fillStyle = '#93c5fd';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(sx, this.y + 10, 7, this.h - 16, 3);
        ctx.fill();
        ctx.stroke();
      }

      // Enemy weapon
      ctx.strokeStyle = this.state === 'windup' ? '#fb7185' : this.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (this.state === 'attack') {
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + this.facing * 36, cy + 4);
      } else {
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + this.facing * 22, cy - 12);
      }
      ctx.stroke();

      // Health bar above enemy (when damaged or armored)
      if (this.hp < this.maxHp || this.hasFrontShield) {
        const bw = 34;
        const bx = cx - bw * 0.5;
        const by = this.y - 10;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(bx, by, bw, 5);
        ctx.fillStyle = this.isWindowOpen ? '#fbbf24' : '#f43f5e';
        ctx.fillRect(bx, by, bw * (this.hp / this.maxHp), 5);
      }

      ctx.restore();
    }
  }

  window.BladeDash.Enemy = Enemy;
})();
