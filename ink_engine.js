// ink_engine.js - 《煙雨魂谷》動態水墨渲染與天氣引擎
const InkEngine = {
  paperCache: null,
  cachedMapIdx: -1,
  particles: [],
  inkSplashes: [],
  ripples: [],
  bamboos: [
    { x: 35, h: 140, swayOffset: 0 },
    { x: 52, h: 110, swayOffset: 1.2 },
    { x: 405, h: 155, swayOffset: 2.5 },
    { x: 422, h: 120, swayOffset: 0.8 }
  ],
  lanterns: [
    { x: 75, y: 165 },
    { x: 375, y: 165 },
    { x: 65, y: 490 },
    { x: 385, y: 490 }
  ],

  themes: [
    { name: '煙雨鎮', paper: '#e7e2d8', inkFar: 'rgba(68,64,60,0.14)', inkMid: 'rgba(41,37,36,0.24)', inkNear: 'rgba(28,25,23,0.38)', weather: 'rain' },
    { name: '黑風寨', paper: '#ded7c8', inkFar: 'rgba(87,65,45,0.16)', inkMid: 'rgba(67,48,32,0.28)', inkNear: 'rgba(45,30,18,0.42)', weather: 'leaves' },
    { name: '血衣樓', paper: '#e5d4d0', inkFar: 'rgba(127,29,29,0.14)', inkMid: 'rgba(95,20,20,0.25)', inkNear: 'rgba(60,12,12,0.40)', weather: 'petals' },
    { name: '枯骨門', paper: '#d6dce0', inkFar: 'rgba(30,41,59,0.16)', inkMid: 'rgba(15,23,42,0.28)', inkNear: 'rgba(9,13,22,0.45)', weather: 'snow' }
  ],

  // 離屏烘焙宣紙纖維與水墨遠山（高效能、手機不發燙）
  buildBackdrop(width, height, mapIdx) {
    const off = document.createElement('canvas');
    off.width = width;
    off.height = height;
    const octx = off.getContext('2d');
    const th = this.themes[mapIdx] || this.themes[0];

    // 1. 宣紙底色與做舊暗角
    octx.fillStyle = th.paper;
    octx.fillRect(0, 0, width, height);

    const grad = octx.createRadialGradient(width / 2, height / 2, 80, width / 2, height / 2, 380);
    grad.addColorStop(0, 'rgba(255,255,255,0.15)');
    grad.addColorStop(1, 'rgba(28,25,23,0.28)');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, width, height);

    // 2. 宣紙細微纖維顆粒
    octx.fillStyle = 'rgba(28,25,23,0.035)';
    for (let i = 0; i < 900; i++) {
      octx.fillRect(Math.random() * width, Math.random() * height, 2, 1);
    }

    // 3. 三層淡墨遠山剪影
    this.drawMountainLayer(octx, width, 155, 55, th.inkFar, 0.015);
    this.drawMountainLayer(octx, width, 185, 42, th.inkMid, 0.022);
    this.drawMountainLayer(octx, width, 215, 28, th.inkNear, 0.035);

    // 4. 古道青石板淡墨紋理
    octx.strokeStyle = 'rgba(28,25,23,0.08)';
    octx.lineWidth = 1.5;
    for (let y = 240; y < height; y += 52) {
      octx.beginPath();
      octx.moveTo(20, y);
      octx.bezierCurveTo(150, y - 8, 300, y + 8, width - 20, y);
      octx.stroke();
    }

    // 5. 水墨卷軸四邊框線
    octx.strokeStyle = 'rgba(28,25,23,0.35)';
    octx.lineWidth = 3;
    octx.strokeRect(8, 8, width - 16, height - 16);

    this.paperCache = off;
    this.cachedMapIdx = mapIdx;
    this.initWeather(width, height, th.weather);
  },

  drawMountainLayer(octx, width, baseY, amp, color, freq) {
    octx.fillStyle = color;
    octx.beginPath();
    octx.moveTo(0, 0);
    for (let x = 0; x <= width; x += 10) {
      const y = baseY - Math.abs(Math.sin(x * freq + baseY) * amp + Math.cos(x * freq * 1.7) * (amp * 0.4));
      octx.lineTo(x, y);
    }
    octx.lineTo(width, baseY + 35);
    octx.lineTo(0, baseY + 35);
    octx.closePath();
    octx.fill();
  },

  initWeather(width, height, type) {
    this.particles = [];
    const count = type === 'rain' ? 45 : 28;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        speedY: type === 'rain' ? 7 + Math.random() * 4 : 1.2 + Math.random() * 1.5,
        speedX: type === 'rain' ? -1.8 : (Math.random() - 0.5) * 1.6,
        size: type === 'rain' ? 10 : 3 + Math.random() * 3,
        rot: Math.random() * Math.PI * 2,
        type: type
      });
    }
  },

  // 戰鬥受擊水墨飛濺特效
  spawnInkSplash(x, y, color = '#1c1917', count = 8) {
    for (let i = 0; i < count; i++) {
      if (this.inkSplashes.length > 60) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * 3.5;
      this.inkSplashes.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 2 + Math.random() * 4,
        color,
        life: 22
      });
    }
  },

  render(ctx, width, height, mapIdx, tick) {
    if (!this.paperCache || this.cachedMapIdx !== mapIdx) {
      this.buildBackdrop(width, height, mapIdx);
    }

    // 貼上烘焙好的宣紙水墨背景
    ctx.drawImage(this.paperCache, 0, 0);

    // 繪製搖曳水墨竹林
    this.bamboos.forEach(b => {
      const sway = Math.sin(tick * 0.03 + b.swayOffset) * 6;
      ctx.strokeStyle = 'rgba(28,25,23,0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(b.x, 235);
      ctx.quadraticCurveTo(b.x + sway * 0.5, 235 - b.h * 0.5, b.x + sway, 235 - b.h);
      ctx.stroke();

      // 竹葉剪影
      ctx.fillStyle = 'rgba(28,25,23,0.48)';
      for (let j = 1; j <= 3; j++) {
        const ly = 235 - (b.h * 0.3 * j);
        const lx = b.x + sway * (j * 0.33);
        ctx.beginPath();
        ctx.ellipse(lx + 10, ly, 11, 3, 0.3, 0, Math.PI * 2);
        ctx.ellipse(lx - 10, ly - 5, 11, 3, -0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 繪製江湖石燈籠與暖黃微光
    this.lanterns.forEach(l => {
      ctx.fillStyle = '#44403c';
      ctx.fillRect(l.x - 6, l.y, 12, 18);
      ctx.fillRect(l.x - 10, l.y - 4, 20, 4);
      const glow = 0.22 + Math.sin(tick * 0.08 + l.x) * 0.06;
      ctx.fillStyle = `rgba(251, 191, 36, ${glow})`;
      ctx.beginPath();
      ctx.arc(l.x, l.y + 6, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(l.x - 3, l.y + 4, 6, 6);
    });

    // 更新與繪製受擊墨跡粒子
    for (let i = this.inkSplashes.length - 1; i >= 0; i--) {
      const s = this.inkSplashes[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vx *= 0.9;
      s.vy *= 0.9;
      s.life--;
      ctx.globalAlpha = Math.max(0, s.life / 22);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (s.life <= 0) this.inkSplashes.splice(i, 1);
    }

    // 更新與繪製動態天氣粒子（細雨 / 落葉 / 血櫻 / 飛雪）
    this.particles.forEach(p => {
      p.x += p.speedX;
      p.y += p.speedY;
      p.rot += 0.04;
      if (p.y > height) {
        if (p.type === 'rain' && Math.random() < 0.25 && this.ripples.length < 15) {
          this.ripples.push({ x: p.x, y: p.y - 10, r: 2, life: 20 });
        }
        p.y = -10;
        p.x = Math.random() * width;
      }
      if (p.x < 0) p.x = width;
      if (p.x > width) p.x = 0;

      ctx.save();
      if (p.type === 'rain') {
        ctx.strokeStyle = 'rgba(41,37,36,0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - 2, p.y + p.size);
        ctx.stroke();
      } else if (p.type === 'leaves') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(180,83,9,0.55)';
        ctx.fillRect(-p.size, -2, p.size * 2, 4);
      } else if (p.type === 'petals') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(225,29,72,0.55)';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    // 雨滴水面水墨漣漪
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += 0.6;
      rp.life--;
      ctx.strokeStyle = `rgba(41,37,36,${rp.life / 40})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r * 1.6, rp.r * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (rp.life <= 0) this.ripples.splice(i, 1);
    }
  }
};
