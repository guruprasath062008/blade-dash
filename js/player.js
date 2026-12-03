(function () {
  window.BladeDash = window.BladeDash || {};

  class Player {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.w = 34;
      this.h = 52;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1; // 1 right, -1 left

      this.moveSpeed = 345;
      this.jumpSpeed = -660;

      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.dropThroughTimer = 0;

      // Health
      this.maxHp = 5;
      this.hp = this.maxHp;
      this.invulnTimer = 0;

      // Dash ability (pass through enemies)
      this.dashDuration = 0.18;
      this.dashCooldown = 0.62;
      this.dashSpeed = 960;
      this.dashTimer = 0;
      this.dashCooldownTimer = 0;
      this.dashDir = 1;
      this.afterimageTimer = 0;
      this.dashedEnemies = new Set();

      // Short Attack Window (Sword Slash)
      this.attackDuration = 0.15;
      this.attackCooldown = 0.30;
      this.attackTimer = 0;
      this.attackCooldownTimer = 0;
      this.attackDir = 1;
      this.hitEnemies = new Set();

      // Animation state
      this.animTime = 0;
      this.scarfWave = 0;
    }

    get centerX() {
      return this.x + this.w * 0.5;
    }

    get centerY() {
      return this.y + this.h * 0.5;
    }

    get isDashing() {
      return this.dashTimer > 0;
    }

    get isAttacking() {
      return this.attackTimer > 0;
    }

    get canDash() {
      return this.dashCooldownTimer <= 0 && !this.isDashing;
    }

    get canAttack() {
      return this.attackCooldownTimer <= 0 && !this.isAttacking;
    }

    getAttackBox() {
      const reach = 74;
      const height = 56;
      const ax = this.attackDir > 0 ? this.x + this.w - 8 : this.x - reach + 8;
      const ay = this.y - 4;
      return { x: ax, y: ay, w: reach, h: height };
    }

    queueJump() {
      this.jumpBufferTimer = 0.12;
    }

    requestDropThrough() {
      if (this.onGround) {
        this.dropThroughTimer = 0.2;
        this.onGround = false;
      }
    }

    tryDash(inputDir, sound, particles) {
      if (!this.canDash) return false;
      this.dashDir = inputDir !== 0 ? inputDir : this.facing;
      this.facing = this.dashDir;
      this.dashTimer = this.dashDuration;
      this.dashCooldownTimer = this.dashCooldown;
      this.vy = 0;
      this.afterimageTimer = 0;
      this.dashedEnemies.clear();
      sound.playDash();
      particles.spawnDirectionalSparks(this.centerX, this.centerY, -this.dashDir, '#38bdf8', 10);
      return true;
    }

    tryAttack(sound, particles, hasExposedTargetNearby) {
      if (!this.canAttack) return false;
      this.attackDir = this.facing;
      this.attackTimer = this.attackDuration;
      this.attackCooldownTimer = this.attackCooldown;
      this.hitEnemies.clear();
      sound.playSlash();

      const arcX = this.centerX + this.attackDir * 22;
      const arcY = this.centerY - 2;
      particles.spawnSlashArc(
        arcX,
        arcY,
        this.attackDir,
        44,
        hasExposedTargetNearby ? '#fbbf24' : '#e2e8f0',
        hasExposedTargetNearby
      );
      return true;
    }

    refundDashCooldown(amount) {
      this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - amount);
    }

    takeDamage(amount, knockDir, sound, particles) {
      if (this.invulnTimer > 0 || this.isDashing || this.hp <= 0) return false;
      this.hp = Math.max(0, this.hp - amount);
      this.invulnTimer = 0.95;
      this.vx = knockDir * 280;
      this.vy = -280;
      this.onGround = false;
      sound.playHurt();
      particles.spawnBurst(this.centerX, this.centerY, '#f43f5e', 16, 240, 4);
      return true;
    }

    update(dt, input, world, particles, sound) {
      this.animTime += dt;
      this.scarfWave += dt * 10;

      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.dashCooldownTimer > 0) this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
      if (this.attackCooldownTimer > 0) this.attackCooldownTimer = Math.max(0, this.attackCooldownTimer - dt);
      if (this.dropThroughTimer > 0) this.dropThroughTimer = Math.max(0, this.dropThroughTimer - dt);
      if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

      if (this.attackTimer > 0) {
        this.attackTimer = Math.max(0, this.attackTimer - dt);
      }

      if (this.isDashing) {
        this.dashTimer = Math.max(0, this.dashTimer - dt);
        this.vx = this.dashDir * this.dashSpeed;
        this.vy = 0;

        this.afterimageTimer -= dt;
        if (this.afterimageTimer <= 0) {
          particles.spawnAfterimage(this.x, this.y, this.w, this.h, this.facing, '#38bdf8');
          this.afterimageTimer = 0.032;
        }
      } else {
        // Horizontal movement
        const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (moveDir !== 0) {
          this.facing = moveDir;
          this.vx += (moveDir * this.moveSpeed - this.vx) * Math.min(1, dt * 18);
        } else {
          this.vx += (0 - this.vx) * Math.min(1, dt * 15);
          if (Math.abs(this.vx) < 4) this.vx = 0;
        }

        // Coyote time & buffered jump
        if (this.onGround) {
          this.coyoteTimer = 0.1;
        } else {
          this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
        }

        if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
          this.vy = this.jumpSpeed;
          this.onGround = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          sound.playJump();
          particles.spawnBurst(this.centerX, this.y + this.h, '#94a3b8', 6, 110, 3);
        }

        // Gravity
        this.vy += world.gravity * dt;
        if (this.vy > 980) this.vy = 980;
      }

      // Move X & resolve solid stone obstacles (can always dash cleanly past/over or jump over)
      const prevX = this.x;
      this.x += this.vx * dt;

      if (this.x < 10) {
        this.x = 10;
        this.vx = 0;
      } else if (this.x + this.w > world.width - 10) {
        this.x = world.width - 10 - this.w;
        this.vx = 0;
      }

      for (const obs of world.obstacles) {
        if (this._rectsOverlap(this.x, this.y, this.w, this.h, obs.x, obs.y, obs.w, obs.h)) {
          if (prevX + this.w <= obs.x + 4) {
            this.x = obs.x - this.w;
            this.vx = 0;
          } else if (prevX >= obs.x + obs.w - 4) {
            this.x = obs.x + obs.w;
            this.vx = 0;
          }
        }
      }

      // Move Y & resolve ground, platforms, and obstacle tops
      const prevBottom = this.y + this.h;
      this.y += this.vy * dt;
      this.onGround = false;

      // Ground
      if (this.y + this.h >= world.groundY) {
        this.y = world.groundY - this.h;
        this.vy = 0;
        this.onGround = true;
      }

      // Solid obstacle tops
      for (const obs of world.obstacles) {
        if (this.x + this.w > obs.x + 2 && this.x < obs.x + obs.w - 2) {
          if (this.vy >= 0 && prevBottom <= obs.y + 8 && this.y + this.h >= obs.y) {
            this.y = obs.y - this.h;
            this.vy = 0;
            this.onGround = true;
          }
        }
      }

      // One-way elevated platforms
      if (this.dropThroughTimer <= 0 && this.vy >= 0) {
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
    }

    _rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    }

    draw(ctx) {
      // Blink during damage invulnerability (except while dashing)
      if (this.invulnTimer > 0 && !this.isDashing && Math.floor(this.invulnTimer * 18) % 2 === 0) {
        return;
      }

      ctx.save();
      const cx = this.centerX;
      const bottomY = this.y + this.h;

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(cx, bottomY, 16, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dash aura glow
      if (this.isDashing) {
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 20;
      }

      // Flowing cyan scarf
      const scarfDir = -this.facing;
      const sway = Math.sin(this.scarfWave) * (Math.abs(this.vx) > 20 ? 6 : 2);
      ctx.fillStyle = this.isDashing ? '#7dd3fc' : '#0ea5e9';
      ctx.beginPath();
      ctx.moveTo(cx, this.y + 14);
      ctx.quadraticCurveTo(
        cx + scarfDir * 16,
        this.y + 10 + sway,
        cx + scarfDir * (this.isDashing ? 34 : 24),
        this.y + 18 + sway * 1.2
      );
      ctx.lineTo(cx + scarfDir * 14, this.y + 23);
      ctx.closePath();
      ctx.fill();

      // Legs (run animation)
      const isMoving = Math.abs(this.vx) > 25 && this.onGround && !this.isDashing;
      const stride = isMoving ? Math.sin(this.animTime * 16) * 7 : 0;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 5, this.y + 34);
      ctx.lineTo(cx - 5 + stride, bottomY - 2);
      ctx.moveTo(cx + 5, this.y + 34);
      ctx.lineTo(cx + 5 - stride, bottomY - 2);
      ctx.stroke();

      // Tunic / Torso
      ctx.fillStyle = this.isDashing ? '#38bdf8' : '#1e293b';
      ctx.beginPath();
      ctx.roundRect(this.x + 4, this.y + 14, this.w - 8, 24, 6);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Head / Hood
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx, this.y + 11, 11, 0, Math.PI * 2);
      ctx.fill();

      // Glowing headband + visor eyes
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx - 10, this.y + 6, 20, 3.5);
      ctx.fillStyle = '#f8fafc';
      const eyeOffset = this.facing * 4;
      ctx.fillRect(cx + eyeOffset - 2, this.y + 10, 5, 3);

      // Katana Blade
      ctx.save();
      ctx.translate(cx + this.facing * 6, this.y + 26);
      if (this.isAttacking) {
        // Extended swing forward
        ctx.rotate(this.facing * 0.25);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(this.facing * 42, -6);
        ctx.stroke();
      } else {
        // Ready stance angled blade
        ctx.rotate(this.facing * -0.55);
        ctx.strokeStyle = this.canAttack ? '#e2e8f0' : '#64748b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-this.facing * 6, 2);
        ctx.lineTo(this.facing * 26, -16);
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore();
    }
  }

  window.BladeDash.Player = Player;
})();
