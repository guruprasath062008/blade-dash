(function () {
  window.BladeDash = window.BladeDash || {};

  class ParticleSystem {
    constructor() {
      this.particles = [];
      this.afterimages = [];
      this.slashArcs = [];
      this.floatingTexts = [];
    }

    clear() {
      this.particles.length = 0;
      this.afterimages.length = 0;
      this.slashArcs.length = 0;
      this.floatingTexts.length = 0;
    }

    spawnBurst(x, y, color, count = 12, speed = 220, size = 4) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const mag = speed * (0.35 + Math.random() * 0.75);
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag - 40,
          size: size * (0.6 + Math.random() * 0.7),
          color,
          life: 0.28 + Math.random() * 0.25,
          maxLife: 0.53,
          gravity: 480
        });
      }
    }

    spawnDirectionalSparks(x, y, dir, color, count = 10) {
      for (let i = 0; i < count; i++) {
        const spread = (Math.random() - 0.5) * 1.1;
        const speed = 190 + Math.random() * 240;
        const angle = (dir > 0 ? 0 : Math.PI) + spread;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          size: 3 + Math.random() * 3,
          color,
          life: 0.22 + Math.random() * 0.18,
          maxLife: 0.4,
          gravity: 420
        });
      }
    }

    spawnAfterimage(x, y, w, h, facing, color = '#38bdf8') {
      this.afterimages.push({
        x,
        y,
        w,
        h,
        facing,
        color,
        life: 0.22,
        maxLife: 0.22
      });
    }

    spawnSlashArc(x, y, dir, radius, color = '#fbbf24', isCrit = false) {
      this.slashArcs.push({
        x,
        y,
        dir,
        radius,
        color,
        isCrit,
        life: 0.16,
        maxLife: 0.16
      });
    }

    spawnFloatingText(x, y, text, color = '#fbbf24', scale = 1) {
      this.floatingTexts.push({
        x,
        y,
        vy: -58,
        text,
        color,
        scale,
        life: 0.85,
        maxLife: 0.85
      });
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        const a = this.afterimages[i];
        a.life -= dt;
        if (a.life <= 0) {
          this.afterimages.splice(i, 1);
        }
      }

      for (let i = this.slashArcs.length - 1; i >= 0; i--) {
        const s = this.slashArcs[i];
        s.life -= dt;
        if (s.life <= 0) {
          this.slashArcs.splice(i, 1);
        }
      }

      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const t = this.floatingTexts[i];
        t.life -= dt;
        if (t.life <= 0) {
          this.floatingTexts.splice(i, 1);
          continue;
        }
        t.y += t.vy * dt;
        t.vy *= 0.96;
      }
    }

    draw(ctx) {
      // Afterimages
      for (const a of this.afterimages) {
        const alpha = (a.life / a.maxLife) * 0.48;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = a.color;
        ctx.beginPath();
        ctx.roundRect(a.x, a.y + 4, a.w, a.h - 4, 8);
        ctx.fill();
        // Flowing scarf silhouette
        ctx.beginPath();
        ctx.moveTo(a.x + a.w * 0.5, a.y + 12);
        ctx.lineTo(a.x + a.w * 0.5 - a.facing * 24, a.y + 6);
        ctx.lineTo(a.x + a.w * 0.5 - a.facing * 18, a.y + 18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Slash arcs
      for (const s of this.slashArcs) {
        const progress = 1 - s.life / s.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.isCrit ? 8 : 5;
        ctx.lineCap = 'round';
        ctx.shadowColor = s.color;
        ctx.shadowBlur = s.isCrit ? 18 : 10;

        const startAngle = s.dir > 0 ? -0.95 : Math.PI - 0.95;
        const endAngle = s.dir > 0 ? 0.95 : Math.PI + 0.95;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius * (0.88 + progress * 0.2), startAngle, endAngle);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius * (0.8 + progress * 0.2), startAngle + 0.15, endAngle - 0.15);
        ctx.stroke();
        ctx.restore();
      }

      // Sparks & dust
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.25));
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
        ctx.restore();
      }

      // Floating combat text
      for (const t of this.floatingTexts) {
        const alpha = Math.min(1, t.life / 0.35);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${Math.round(15 * t.scale)}px "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(7, 11, 20, 0.9)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
        ctx.restore();
      }
    }
  }

  window.BladeDash.ParticleSystem = ParticleSystem;
})();
