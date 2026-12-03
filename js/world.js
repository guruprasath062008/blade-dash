(function () {
  window.BladeDash = window.BladeDash || {};

  class World {
    constructor() {
      this.width = 2800;
      this.height = 620;
      this.groundY = 528;
      this.gravity = 1650;

      // Elevated one-way wooden/stone platforms across the scrolling dojo courtyard
      this.platforms = [
        { x: 240, y: 416, w: 200, h: 16 },
        { x: 560, y: 342, w: 220, h: 16 },
        { x: 930, y: 410, w: 210, h: 16 },
        { x: 1290, y: 325, w: 240, h: 16 },
        { x: 1670, y: 410, w: 210, h: 16 },
        { x: 2020, y: 342, w: 220, h: 16 },
        { x: 2370, y: 416, w: 200, h: 16 }
      ];

      // Solid stone pillar obstacles (can jump on top or dash/leap around)
      this.obstacles = [
        { x: 475, y: this.groundY - 56, w: 46, h: 56 },
        { x: 1185, y: this.groundY - 64, w: 50, h: 64 },
        { x: 1585, y: this.groundY - 64, w: 50, h: 64 },
        { x: 2295, y: this.groundY - 56, w: 46, h: 56 }
      ];

      // Floor spike hazards (jump over or dash cleanly across!)
      this.hazards = [
        { x: 785, y: this.groundY - 16, w: 72, h: 16 },
        { x: 1900, y: this.groundY - 16, w: 72, h: 16 }
      ];

      // Pre-computed parallax lanterns and stars
      this.stars = [];
      for (let i = 0; i < 65; i++) {
        this.stars.push({
          x: (i * 173) % this.width,
          y: 28 + ((i * 89) % 240),
          r: (i % 3 === 0) ? 2 : 1.2,
          twinkle: i * 0.7
        });
      }

      this.lanterns = [180, 620, 1080, 1400, 1740, 2180, 2600];
    }

    drawBackground(ctx, cameraX, viewW, viewH, time) {
      // Twilight sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, viewH);
      sky.addColorStop(0, '#070b14');
      sky.addColorStop(0.55, '#111c33');
      sky.addColorStop(1, '#1b2845');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, viewW, viewH);

      // Crescent Moon (slow parallax)
      const moonX = 860 - cameraX * 0.08;
      const moonY = 108;
      ctx.save();
      ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
      ctx.shadowColor = 'rgba(56, 189, 248, 0.35)';
      ctx.shadowBlur = 35;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Twinkling stars
      for (const s of this.stars) {
        const sx = ((s.x - cameraX * 0.12) % viewW + viewW) % viewW;
        const alpha = 0.35 + 0.45 * Math.sin(time * 2 + s.twinkle);
        ctx.fillStyle = `rgba(241, 245, 249, ${alpha})`;
        ctx.fillRect(sx, s.y, s.r, s.r);
      }

      // Distant mountains (0.2x parallax)
      ctx.fillStyle = '#0d1526';
      ctx.beginPath();
      ctx.moveTo(0, this.groundY);
      for (let x = -100; x <= viewW + 200; x += 140) {
        const worldSample = x + cameraX * 0.2;
        const peak = 290 + Math.sin(worldSample * 0.005) * 65 + Math.cos(worldSample * 0.011) * 35;
        ctx.lineTo(x, peak);
      }
      ctx.lineTo(viewW, this.groundY);
      ctx.closePath();
      ctx.fill();

      // Midground pagoda & bamboo silhouettes (0.45x parallax)
      ctx.fillStyle = '#101a2e';
      for (let i = -1; i < 10; i++) {
        const bx = i * 320 - (cameraX * 0.45) % 320;
        // Bamboo stalks
        for (let b = 0; b < 3; b++) {
          ctx.fillRect(bx + 30 + b * 24, 210 + b * 18, 6, this.groundY - 210);
        }
        // Dojo rooftop silhouette
        ctx.beginPath();
        ctx.moveTo(bx + 150, 315);
        ctx.lineTo(bx + 270, 315);
        ctx.lineTo(bx + 250, 290);
        ctx.lineTo(bx + 170, 290);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(bx + 182, 315, 56, this.groundY - 315);
      }
    }

    drawForeground(ctx, cameraX, viewW, time) {
      // Glowing lanterns in courtyard
      for (const lx of this.lanterns) {
        if (lx < cameraX - 80 || lx > cameraX + viewW + 80) continue;
        // Post
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(lx - 4, this.groundY - 120, 8, 120);
        ctx.fillRect(lx - 12, this.groundY - 122, 24, 6);
        // Glow
        const pulse = 0.75 + Math.sin(time * 4 + lx) * 0.15;
        const rad = ctx.createRadialGradient(lx, this.groundY - 102, 2, lx, this.groundY - 102, 42);
        rad.addColorStop(0, `rgba(251, 191, 36, ${0.42 * pulse})`);
        rad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(lx, this.groundY - 102, 42, 0, Math.PI * 2);
        ctx.fill();
        // Lantern body
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(lx - 7, this.groundY - 112, 14, 18);
      }

      // Platforms
      for (const p of this.platforms) {
        if (p.x + p.w < cameraX - 40 || p.x > cameraX + viewW + 40) continue;
        // Support beams
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(p.x + 14, p.y + p.h, 8, 14);
        ctx.fillRect(p.x + p.w - 22, p.y + p.h, 8, 14);

        // Wooden/Stone deck
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 4);
        ctx.fill();

        // Top cyan highlight edge so players read jumpable platforms clearly
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(p.x + 2, p.y, p.w - 4, 3);
      }

      // Stone pillar obstacles
      for (const o of this.obstacles) {
        if (o.x + o.w < cameraX - 40 || o.x > cameraX + viewW + 40) continue;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2;
        ctx.strokeRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2);
        // Stone cap
        ctx.fillStyle = '#475569';
        ctx.fillRect(o.x - 3, o.y, o.w + 6, 8);
      }

      // Floor spike hazards
      for (const h of this.hazards) {
        if (h.x + h.w < cameraX - 40 || h.x > cameraX + viewW + 40) continue;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(h.x, this.groundY - 5, h.w, 5);
        const spikes = 6;
        const sw = h.w / spikes;
        for (let i = 0; i < spikes; i++) {
          const sx = h.x + i * sw;
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(sx, this.groundY - 2);
          ctx.lineTo(sx + sw * 0.5, h.y);
          ctx.lineTo(sx + sw, this.groundY - 2);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Ground Floor
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cameraX - 20, this.groundY, viewW + 40, this.height - this.groundY + 20);
      ctx.fillStyle = '#334155';
      ctx.fillRect(cameraX - 20, this.groundY, viewW + 40, 4);

      // Subtle stone tile joints
      ctx.fillStyle = '#1e293b';
      const startTile = Math.floor(cameraX / 80) * 80;
      for (let tx = startTile; tx < cameraX + viewW + 80; tx += 80) {
        ctx.fillRect(tx, this.groundY + 4, 2, 34);
      }

      // Arena energy boundaries (left/right edges)
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.fillRect(0, 0, 8, this.groundY);
      ctx.fillRect(this.width - 8, 0, 8, this.groundY);
      ctx.restore();
    }
  }

  window.BladeDash.World = World;
})();
