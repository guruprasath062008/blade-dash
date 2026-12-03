(function () {
  window.BladeDash = window.BladeDash || {};

  const { SoundEngine, ParticleSystem, World, Player, Enemy } = window.BladeDash;

  const STORAGE_KEY = 'blade_dash_g0301_best';

  const WAVE_TITLES = [
    'THE OUTER GATE',
    'IRON VANGUARD',
    'CRIMSON CHARGE',
    'SHADOW ROOFTOPS',
    'MIDNIGHT ASSAULT',
    'BLADE TEMPEST'
  ];

  class Game {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');

      // UI Elements
      this.hud = document.getElementById('hud');
      this.healthPips = document.getElementById('health-pips');
      this.dashBar = document.getElementById('dash-bar');
      this.dashStatus = document.getElementById('dash-status');
      this.attackBar = document.getElementById('attack-bar');
      this.attackStatus = document.getElementById('attack-status');
      this.wavePill = document.getElementById('wave-pill');
      this.enemiesLeftEl = document.getElementById('enemies-left');
      this.scoreEl = document.getElementById('score-value');
      this.bestEl = document.getElementById('best-value');
      this.comboBadge = document.getElementById('combo-badge');
      this.comboCountEl = document.getElementById('combo-count');

      this.waveBanner = document.getElementById('wave-banner');
      this.waveBannerTitle = document.getElementById('wave-banner-title');
      this.waveBannerSub = document.getElementById('wave-banner-sub');

      this.startScreen = document.getElementById('screen-start');
      this.pauseScreen = document.getElementById('screen-pause');
      this.gameOverScreen = document.getElementById('screen-gameover');

      this.goScoreEl = document.getElementById('go-score');
      this.goBestEl = document.getElementById('go-best');
      this.goWaveEl = document.getElementById('go-wave');
      this.goWindowsEl = document.getElementById('go-windows');

      this.btnStart = document.getElementById('btn-start');
      this.btnPause = document.getElementById('btn-pause');
      this.btnResume = document.getElementById('btn-resume');
      this.btnPauseRestart = document.getElementById('btn-pause-restart');
      this.btnRestart = document.getElementById('btn-restart');
      this.btnMute = document.getElementById('btn-mute');
      this.muteLabel = document.getElementById('mute-label');

      // Core Systems
      this.sound = new SoundEngine();
      this.particles = new ParticleSystem();
      this.world = new World();
      this.player = new Player(260, this.world.groundY - 52);

      // Game State: 'start' | 'playing' | 'paused' | 'gameover'
      this.state = 'start';
      this.enemies = [];
      this.spawnQueue = [];
      this.spawnTimer = 0;

      this.wave = 1;
      this.waveClearTimer = 0;
      this.waveBannerTimer = 0;

      this.score = 0;
      this.bestScore = this._loadBestScore();
      this.combo = 0;
      this.comboTimer = 0;
      this.windowStrikes = 0;
      this.hasCompletedFirstDash = false;
      this.hasCompletedFirstWindowStrike = false;

      // Camera & Juice
      this.cameraX = 0;
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.hitstopTimer = 0;
      this.damageFlashTimer = 0;
      this.totalTime = 0;

      // Input state
      this.input = { left: false, right: false };
      this.keyboardInput = { left: false, right: false };
      this.touchPointers = { left: new Set(), right: new Set() };
      this.touchPauseButton = document.getElementById('btn-touch-pause');
      this.touchPauseLabel = document.getElementById('touch-pause-label');

      this._buildHealthPips();
      this._bindEvents();
      this.bestEl.textContent = String(this.bestScore);

      this.lastFrameTime = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _loadBestScore() {
      try {
        return Number(localStorage.getItem(STORAGE_KEY)) || 0;
      } catch {
        return 0;
      }
    }

    _saveBestScore(val) {
      try {
        localStorage.setItem(STORAGE_KEY, String(val));
      } catch {
        // Ignore storage errors in restricted contexts
      }
    }

    _buildHealthPips() {
      this.healthPips.innerHTML = '';
      for (let i = 0; i < this.player.maxHp; i++) {
        const pip = document.createElement('span');
        pip.className = 'hp-pip active';
        this.healthPips.appendChild(pip);
      }
    }

    _bindEvents() {
      this.btnStart.addEventListener('click', () => this.startNewGame());
      this.btnRestart.addEventListener('click', () => this.startNewGame());
      this.btnPauseRestart.addEventListener('click', () => this.startNewGame());
      this.btnResume.addEventListener('click', () => this.togglePause());
      this.btnPause.addEventListener('click', () => this.togglePause());
      this.btnMute.addEventListener('click', () => this._handleMuteToggle());

      window.addEventListener('keydown', (e) => this._onKeyDown(e));
      window.addEventListener('keyup', (e) => this._onKeyUp(e));

      const touchButtons = document.querySelectorAll('[data-touch-action]');
      touchButtons.forEach((button) => {
        const action = button.dataset.touchAction;

        button.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.sound.init();
          this.canvas.focus();

          if (action === 'left' || action === 'right') {
            this.touchPointers[action].add(e.pointerId);
            button.classList.add('active');
            if (typeof button.setPointerCapture === 'function') {
              button.setPointerCapture(e.pointerId);
            }
            this._syncCombinedInput();
            return;
          }

          if (this.state !== 'playing') return;

          if (typeof button.setPointerCapture === 'function') {
            button.setPointerCapture(e.pointerId);
          }
          if (action === 'jump') {
            this.player.queueJump();
          } else if (action === 'dash') {
            const dir = this.input.right !== this.input.left
              ? (this.input.right ? 1 : -1)
              : this.player.facing;
            this._triggerDash(dir);
          } else if (action === 'attack') {
            this._triggerAttack();
          }
        });

        const releaseDirection = (e) => {
          if (action !== 'left' && action !== 'right') return;
          this.touchPointers[action].delete(e.pointerId);
          if (this.touchPointers[action].size === 0) {
            button.classList.remove('active');
          }
          this._syncCombinedInput();
        };

        button.addEventListener('pointerup', releaseDirection);
        button.addEventListener('pointercancel', releaseDirection);
        button.addEventListener('lostpointercapture', releaseDirection);
      });

      if (this.touchPauseButton) {
        this.touchPauseButton.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (typeof this.touchPauseButton.setPointerCapture === 'function') {
            this.touchPauseButton.setPointerCapture(e.pointerId);
          }
          if (this.state === 'playing' || this.state === 'paused') {
            this.togglePause();
          }
        });
      }

      // Mouse combat bindings on canvas
      this.canvas.addEventListener('mousedown', (e) => {
        if (this.state !== 'playing') return;
        this.sound.init();
        this.canvas.focus();
        if (e.button === 0) {
          this._triggerAttack();
        } else if (e.button === 2) {
          const rect = this.canvas.getBoundingClientRect();
          const scaleX = this.canvas.width / rect.width;
          const worldMouseX = (e.clientX - rect.left) * scaleX + this.cameraX;
          const dir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
          const dashDir = dir !== 0 ? dir : (worldMouseX >= this.player.centerX ? 1 : -1);
          this._triggerDash(dashDir);
        }
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      // Auto-pause if browser tab loses focus during active play
      window.addEventListener('blur', () => {
        this.keyboardInput.left = false;
        this.keyboardInput.right = false;
        this.touchPointers.left.clear();
        this.touchPointers.right.clear();
        document.querySelectorAll('[data-touch-action="left"], [data-touch-action="right"]').forEach((button) => {
          button.classList.remove('active');
        });
        this._syncCombinedInput();
        if (this.state === 'playing') {
          this.togglePause(true);
        }
      });
    }

    _syncCombinedInput() {
      this.input.left = this.keyboardInput.left || this.touchPointers.left.size > 0;
      this.input.right = this.keyboardInput.right || this.touchPointers.right.size > 0;
    }

    _handleMuteToggle() {
      const muted = this.sound.toggleMute();
      this.muteLabel.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
      this.btnMute.blur();
      if (this.state === 'playing') {
        this.canvas.focus();
      }
    }

    _onKeyDown(e) {
      const code = e.code;

      if (code === 'KeyM') {
        this._handleMuteToggle();
        return;
      }

      if (code === 'KeyP' || code === 'Escape') {
        if (this.state === 'playing' || this.state === 'paused') {
          e.preventDefault();
          this.togglePause();
        }
        return;
      }

      if (this.state !== 'playing') {
        if ((code === 'Enter' || code === 'Space') && this.state === 'start') {
          e.preventDefault();
          this.startNewGame();
        }
        return;
      }

      this.sound.init();

      if (code === 'KeyA' || code === 'ArrowLeft') {
        e.preventDefault();
        this.keyboardInput.left = true;
        this._syncCombinedInput();
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        e.preventDefault();
        this.keyboardInput.right = true;
        this._syncCombinedInput();
      } else if (code === 'KeyW' || code === 'Space' || code === 'ArrowUp') {
        e.preventDefault();
        this.player.queueJump();
      } else if (code === 'KeyS' || code === 'ArrowDown') {
        e.preventDefault();
        this.player.requestDropThrough();
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK' || code === 'KeyX') {
        e.preventDefault();
        const dir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
        this._triggerDash(dir);
      } else if (code === 'KeyJ' || code === 'KeyZ' || code === 'Enter') {
        e.preventDefault();
        this._triggerAttack();
      }
    }

    _onKeyUp(e) {
      const code = e.code;
      if (code === 'KeyA' || code === 'ArrowLeft') {
        this.keyboardInput.left = false;
        this._syncCombinedInput();
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        this.keyboardInput.right = false;
        this._syncCombinedInput();
      }
    }

    _triggerDash(dir) {
      if (this.player.tryDash(dir, this.sound, this.particles)) {
        this.hasCompletedFirstDash = true;
      }
    }

    _triggerAttack() {
      const box = this.player.getAttackBox();
      const hasExposedTarget = this.enemies.some(
        (en) => !en.isDead && en.isWindowOpen && this._rectsOverlap(box.x, box.y, box.w, box.h, en.x - 16, en.y - 10, en.w + 32, en.h + 20)
      );
      this.player.tryAttack(this.sound, this.particles, hasExposedTarget);
    }

    startNewGame() {
      this.sound.init();
      this.particles.clear();
      this.enemies = [];
      this.spawnQueue = [];
      this.player = new Player(420, this.world.groundY - 52);

      this.wave = 1;
      this.score = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.windowStrikes = 0;
      this.waveClearTimer = 0;
      this.hitstopTimer = 0;
      this.shakeTimer = 0;
      this.damageFlashTimer = 0;
      this.input.left = false;
      this.input.right = false;
      this.keyboardInput.left = false;
      this.keyboardInput.right = false;
      this.touchPointers.left.clear();
      this.touchPointers.right.clear();
      document.querySelectorAll('[data-touch-action="left"], [data-touch-action="right"]').forEach((button) => {
        button.classList.remove('active');
      });
      this._syncCombinedInput();

      this.cameraX = Math.max(0, this.player.centerX - this.canvas.width * 0.5);

      this.startScreen.classList.add('hidden');
      this.pauseScreen.classList.add('hidden');
      this.gameOverScreen.classList.add('hidden');
      this.hud.classList.remove('hidden');
      this.btnPause.disabled = false;
      this.btnPause.textContent = 'PAUSE (P)';

      this.state = 'playing';
      this.canvas.focus();
      this._startWave(1);
      this._updateHUD();
    }

    togglePause(forcePause = false) {
      this.btnPause.blur();
      if (this.state === 'playing') {
        this.state = 'paused';
        this.pauseScreen.classList.remove('hidden');
        this.btnPause.textContent = 'RESUME (P)';
        if (this.touchPauseLabel) this.touchPauseLabel.textContent = 'RESUME';
        this.keyboardInput.left = false;
        this.keyboardInput.right = false;
        this.touchPointers.left.clear();
        this.touchPointers.right.clear();
        document.querySelectorAll('[data-touch-action="left"], [data-touch-action="right"]').forEach((button) => {
          button.classList.remove('active');
        });
        this._syncCombinedInput();
      } else if (this.state === 'paused' && !forcePause) {
        this.state = 'playing';
        this.pauseScreen.classList.add('hidden');
        this.btnPause.textContent = 'PAUSE (P)';
        if (this.touchPauseLabel) this.touchPauseLabel.textContent = 'PAUSE';
        this.canvas.focus();
      }
    }

    _startWave(waveNum) {
      this.wave = waveNum;
      this.spawnQueue = [];

      const totalCount = 3 + waveNum * 2;
      for (let i = 0; i < totalCount; i++) {
        let type = 'ronin';
        if (waveNum >= 2 && i % 3 === 1) type = 'guard';
        if (waveNum >= 3 && i % 4 === 2) type = 'lancer';
        if (waveNum >= 4 && i % 5 === 3) type = 'leaper';
        this.spawnQueue.push(type);
      }

      this.spawnTimer = 0.45;
      const subtitle = WAVE_TITLES[Math.min(waveNum - 1, WAVE_TITLES.length - 1)];
      this._showWaveBanner(`WAVE ${waveNum}`, subtitle);
    }

    _showWaveBanner(title, subtitle) {
      this.waveBannerTitle.textContent = title;
      this.waveBannerSub.textContent = subtitle;
      this.waveBanner.classList.remove('hidden');
      this.waveBannerTimer = 2.1;
    }

    _spawnNextEnemy() {
      if (this.spawnQueue.length === 0) return;
      const type = this.spawnQueue.shift();

      // Spawn off-screen left or right relative to camera, clamped inside arena
      const side = Math.random() < 0.5 ? -1 : 1;
      let spawnX = this.player.centerX + side * (460 + Math.random() * 140);
      if (spawnX < 40) spawnX = this.player.centerX + 480;
      if (spawnX > this.world.width - 80) spawnX = this.player.centerX - 480;
      spawnX = Math.max(30, Math.min(this.world.width - 80, spawnX));

      const enemy = new Enemy(type, spawnX, this.world.groundY - 60, this.wave);
      this.enemies.push(enemy);
    }

    _loop(timestamp) {
      const rawDt = (timestamp - this.lastFrameTime) / 1000;
      this.lastFrameTime = timestamp;
      const dt = Math.min(0.05, Math.max(0, rawDt));

      if (this.state === 'playing') {
        this._update(dt);
      } else if (this.state === 'start') {
        this.totalTime += dt;
      }

      this._render();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _update(dt) {
      this.totalTime += dt;

      if (this.waveBannerTimer > 0) {
        this.waveBannerTimer -= dt;
        if (this.waveBannerTimer <= 0) {
          this.waveBanner.classList.add('hidden');
        }
      }

      if (this.damageFlashTimer > 0) this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.combo = 0;
        }
      }

      // Micro hitstop for crisp sword impact feel
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
        this.particles.update(dt * 0.35);
        this._updateHUD();
        return;
      }

      // Spawn enemies gradually up to wave cap on screen
      const maxSimultaneous = Math.min(6, 2 + this.wave);
      const aliveCount = this.enemies.filter((e) => !e.isDead).length;
      if (this.spawnQueue.length > 0 && aliveCount < maxSimultaneous) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this._spawnNextEnemy();
          this.spawnTimer = Math.max(0.75, 1.55 - this.wave * 0.1);
        }
      }

      // Update player & particles
      this.player.update(dt, this.input, this.world, this.particles, this.sound);
      this.particles.update(dt);

      // Update enemies
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const enemy = this.enemies[i];
        const keep = enemy.update(dt, this.player, this.world, this.particles);
        if (!keep) {
          this.enemies.splice(i, 1);
        }
      }

      // Resolve Core Mechanic 1: Dash through enemies -> opens short attack window!
      if (this.player.isDashing) {
        for (const enemy of this.enemies) {
          if (enemy.isDead || this.player.dashedEnemies.has(enemy)) continue;
          if (this._rectsOverlap(this.player.x, this.player.y, this.player.w, this.player.h, enemy.x, enemy.y, enemy.w, enemy.h)) {
            this.player.dashedEnemies.add(enemy);
            enemy.triggerExposedWindow(1.3, this.sound, this.particles);
            this._addScore(25);
            this.hasCompletedFirstDash = true;
          }
        }
      }

      // Resolve Core Mechanic 2: Short Sword Attack Window
      if (this.player.isAttacking) {
        const atkBox = this.player.getAttackBox();
        for (const enemy of this.enemies) {
          if (enemy.isDead || this.player.hitEnemies.has(enemy)) continue;
          if (this._rectsOverlap(atkBox.x, atkBox.y, atkBox.w, atkBox.h, enemy.x, enemy.y, enemy.w, enemy.h)) {
            this.player.hitEnemies.add(enemy);
            const isWindowStrike = enemy.isWindowOpen;
            const damage = isWindowStrike ? 2 : 1;
            const result = enemy.takeHit(damage, this.player.attackDir, isWindowStrike, this.sound, this.particles);

            if (result.hit) {
              if (isWindowStrike) {
                this.sound.playWindowCrit();
                this.windowStrikes += 1;
                this.hasCompletedFirstWindowStrike = true;
                this.combo += 1;
                this.comboTimer = 3.6;
                this.player.refundDashCooldown(0.32);
                this.hitstopTimer = 0.045;
                this._triggerShake(7, 0.14);

                const mult = Math.min(4, 1 + (this.combo - 1) * 0.5);
                const bonus = Math.round((result.killed ? enemy.scoreValue * 1.5 : 80) * mult);
                this._addScore(bonus);
                this.particles.spawnFloatingText(
                  enemy.centerX,
                  enemy.y - 24,
                  `WINDOW STRIKE! +${bonus}`,
                  '#fbbf24',
                  1.12
                );
              } else {
                this._triggerShake(3, 0.08);
                if (result.killed) {
                  this._addScore(enemy.scoreValue);
                  this.particles.spawnFloatingText(enemy.centerX, enemy.y - 16, `+${enemy.scoreValue}`, '#e2e8f0', 0.95);
                }
              }
            }
          }
        }
      }

      // Resolve Enemy attacks & body contact against Player (skipped while dashing!)
      if (!this.player.isDashing && this.player.invulnTimer <= 0) {
        for (const enemy of this.enemies) {
          if (enemy.isDead) continue;

          // Active enemy weapon strike
          const eBox = enemy.getAttackHitbox();
          if (
            eBox &&
            !enemy.hitPlayerThisSwing &&
            this._rectsOverlap(this.player.x, this.player.y, this.player.w, this.player.h, eBox.x, eBox.y, eBox.w, eBox.h)
          ) {
            enemy.hitPlayerThisSwing = true;
            const knockDir = this.player.centerX >= enemy.centerX ? 1 : -1;
            this._damagePlayer(1, knockDir);
            break;
          }

          // Contact damage only when enemy is actively advancing (not staggered/exposed/recovering)
          if (
            enemy.state === 'approach' &&
            this._rectsOverlap(
              this.player.x + 4,
              this.player.y + 4,
              this.player.w - 8,
              this.player.h - 8,
              enemy.x + 4,
              enemy.y + 4,
              enemy.w - 8,
              enemy.h - 8
            )
          ) {
            const knockDir = this.player.centerX >= enemy.centerX ? 1 : -1;
            this._damagePlayer(1, knockDir);
            break;
          }
        }
      }

      // Floor spike hazards (dash or jump cleanly past them!)
      if (!this.player.isDashing && this.player.invulnTimer <= 0) {
        for (const haz of this.world.hazards) {
          if (this._rectsOverlap(this.player.x + 6, this.player.y + 10, this.player.w - 12, this.player.h - 10, haz.x + 4, haz.y, haz.w - 8, haz.h)) {
            this._damagePlayer(1, -this.player.facing);
            this.player.vy = -420;
            break;
          }
        }
      }

      // Check Wave Completion
      if (this.spawnQueue.length === 0 && this.enemies.length === 0) {
        this.waveClearTimer += dt;
        if (this.waveClearTimer >= 1.1) {
          this.waveClearTimer = 0;
          const waveBonus = 200 * this.wave;
          this._addScore(waveBonus);
          if (this.player.hp < this.player.maxHp) {
            this.player.hp += 1;
            this.particles.spawnFloatingText(this.player.centerX, this.player.y - 24, '+1 HP & WAVE CLEAR!', '#34d399', 1.05);
          } else {
            this.particles.spawnFloatingText(this.player.centerX, this.player.y - 24, `WAVE CLEAR! +${waveBonus}`, '#34d399', 1.05);
          }
          this.sound.playWaveClear();
          this._startWave(this.wave + 1);
        }
      } else {
        this.waveClearTimer = 0;
      }

      // Smooth Camera Tracking with lookahead
      const targetCamX = this.player.centerX + this.player.facing * 75 - this.canvas.width * 0.5;
      const clampedTarget = Math.max(0, Math.min(this.world.width - this.canvas.width, targetCamX));
      this.cameraX += (clampedTarget - this.cameraX) * Math.min(1, dt * 8);

      this._updateHUD();
    }

    _damagePlayer(amount, knockDir) {
      if (this.player.takeDamage(amount, knockDir, this.sound, this.particles)) {
        this.combo = 0;
        this.comboTimer = 0;
        this.damageFlashTimer = 0.25;
        this._triggerShake(9, 0.2);
        if (this.player.hp <= 0) {
          this._triggerGameOver();
        }
      }
    }

    _addScore(pts) {
      this.score += pts;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this._saveBestScore(this.bestScore);
      }
    }

    _triggerShake(intensity, duration) {
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
      this.shakeTimer = Math.max(this.shakeTimer, duration);
    }

    _triggerGameOver() {
      this.state = 'gameover';
      this.sound.playGameOver();
      this.btnPause.disabled = true;
      this.goScoreEl.textContent = String(this.score);
      this.goBestEl.textContent = String(this.bestScore);
      this.goWaveEl.textContent = String(this.wave);
      this.goWindowsEl.textContent = String(this.windowStrikes);
      this.gameOverScreen.classList.remove('hidden');
      this._updateHUD();
    }

    _updateHUD() {
      const pips = this.healthPips.children;
      for (let i = 0; i < pips.length; i++) {
        pips[i].classList.toggle('active', i < this.player.hp);
      }

      // Dash bar
      const dashReadyRatio = 1 - this.player.dashCooldownTimer / this.player.dashCooldown;
      this.dashBar.style.width = `${Math.max(0, Math.min(100, dashReadyRatio * 100))}%`;
      this.dashStatus.textContent = this.player.canDash ? 'READY' : `${this.player.dashCooldownTimer.toFixed(1)}s`;

      // Attack bar
      const atkReadyRatio = 1 - this.player.attackCooldownTimer / this.player.attackCooldown;
      this.attackBar.style.width = `${Math.max(0, Math.min(100, atkReadyRatio * 100))}%`;
      this.attackStatus.textContent = this.player.canAttack ? 'READY' : 'WAIT';

      const remaining = this.spawnQueue.length + this.enemies.filter((e) => !e.isDead).length;
      this.wavePill.textContent = `WAVE ${this.wave}`;
      this.enemiesLeftEl.textContent = `Enemies: ${remaining}`;
      this.scoreEl.textContent = String(this.score);
      this.bestEl.textContent = String(this.bestScore);

      if (this.combo >= 2) {
        this.comboBadge.classList.remove('hidden');
        this.comboCountEl.textContent = `x${this.combo}`;
      } else {
        this.comboBadge.classList.add('hidden');
      }
    }

    _render() {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.clearRect(0, 0, w, h);

      let shakeX = 0;
      let shakeY = 0;
      if (this.shakeTimer > 0) {
        shakeX = (Math.random() - 0.5) * 2 * this.shakeIntensity;
        shakeY = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      }

      this.world.drawBackground(ctx, this.cameraX, w, h, this.totalTime);

      ctx.save();
      ctx.translate(-this.cameraX + shakeX, shakeY);

      this.world.drawForeground(ctx, this.cameraX, w, this.totalTime);

      for (const enemy of this.enemies) {
        enemy.draw(ctx);
      }

      if (this.state !== 'start') {
        this.player.draw(ctx);
      }

      this.particles.draw(ctx);

      // Gentle new-player in-world hint during Wave 1 until first Window Strike
      if (this.state === 'playing' && this.wave === 1 && !this.hasCompletedFirstWindowStrike) {
        this._drawTutorialPrompt(ctx);
      }

      ctx.restore();

      // Red damage vignette
      if (this.damageFlashTimer > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(244, 63, 94, ${this.damageFlashTimer * 1.1})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    _drawTutorialPrompt(ctx) {
      const exposedEnemy = this.enemies.find((e) => !e.isDead && e.isWindowOpen);
      const nearestEnemy = this.enemies.find((e) => !e.isDead);
      if (!nearestEnemy) return;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '800 13px "Segoe UI", sans-serif';

      if (exposedEnemy) {
        const px = exposedEnemy.centerX;
        const py = exposedEnemy.y - 44;
        ctx.fillStyle = 'rgba(9, 14, 26, 0.85)';
        ctx.beginPath();
        ctx.roundRect(px - 138, py - 18, 276, 26, 8);
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.fillText('NOW! Press J / Left-Click to SLASH!', px, py - 1);
      } else if (Math.abs(nearestEnemy.centerX - this.player.centerX) < 340) {
        const px = this.player.centerX;
        const py = this.player.y - 26;
        ctx.fillStyle = 'rgba(9, 14, 26, 0.85)';
        ctx.beginPath();
        ctx.roundRect(px - 148, py - 18, 296, 26, 8);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('Press SHIFT / Right-Click to DASH THROUGH', px, py - 1);
      }
      ctx.restore();
    }

    _rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.BladeDash.instance = new Game();
  });
})();
