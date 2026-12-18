// game_core.js - 《煙雨魂谷》主戰鬥引擎、闖關機制、隨從絕學與UI串接
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const defaultState = {
  lvl: 1, exp: 0, maxExp: 100,
  gold: 200, stones: 4, pages: 0,
  hp: 320, maxHp: 320,
  baseAtk: 16, critRate: 0.15,
  qi: 0,
  sect: 'none',
  skillLvl: 1,
  activeAlly: null,
  unlockedAllies: [],
  mapIdx: 0,
  diffIdx: 0,
  stageKills: 0,
  unlockedMap: 0,
  gauntletBestSec: null,
  forgeSlot: 'weapon',
  killsByMap: {},
  bounty: WorldData.createBounty(0),
  equipped: {
    weapon: { id: 1, name: '凡鐵劍', slot: 'weapon', rarity: 'white', lvl: 1, temper: 0, atk: 12, hp: 0, crit: 0.03, spd: 0, affix: null },
    armor:  { id: 2, name: '粗布勁裝', slot: 'armor', rarity: 'white', lvl: 1, temper: 0, atk: 2, hp: 50, crit: 0, spd: 0, affix: null },
    bracer: null,
    boots:  null,
    relic:  null
  },
  bag: []
};

let state = JSON.parse(localStorage.getItem('yanyuhungu_v4')) || defaultState;
if (!state.bounty) state.bounty = WorldData.createBounty(state.mapIdx);
function saveGame() { localStorage.setItem('yanyuhungu_v4', JSON.stringify(state)); }

let player = { x: 225, y: 340, baseSpd: 3.1, vx: 0, vy: 0, facing: 1, atkCd: 0 };
let ally = { x: 190, y: 355, facing: 1, atkCd: 0, ultTimer: 0, healZoneTimer: 0, healX: 0, healY: 0 };
let keys = {};
let enemies = [];
let drops = [];
let projectiles = [];
let floatTexts = [];
let tick = 0;
let isGauntlet = false;
let gauntletStartTime = 0;

window.addEventListener('keydown', e => keys[e.key.toLowerCase()] = true);
window.addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);

const joyZone = document.getElementById('joystick-zone');
const joyKnob = document.getElementById('joystick-knob');
let joyActive = false;

function handleJoyMove(clientX, clientY) {
  const rect = joyZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = clientX - cx, dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > 36) { dx = (dx / dist) * 36; dy = (dy / dist) * 36; }
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  const { totalSpd } = getTotalStats();
  player.vx = (dx / 36) * totalSpd;
  player.vy = (dy / 36) * totalSpd;
  if (dx !== 0) player.facing = dx > 0 ? 1 : -1;
}

joyZone.addEventListener('touchstart', e => { e.preventDefault(); joyActive = true; handleJoyMove(e.touches[0].clientX, e.touches[0].clientY); });
joyZone.addEventListener('touchmove', e => { e.preventDefault(); if (joyActive) handleJoyMove(e.touches[0].clientX, e.touches[0].clientY); });
joyZone.addEventListener('touchend', () => { joyActive = false; joyKnob.style.transform = 'translate(0,0)'; player.vx = 0; player.vy = 0; });
joyZone.addEventListener('mousedown', e => { joyActive = true; handleJoyMove(e.clientX, e.clientY); });
window.addEventListener('mousemove', e => { if (joyActive) handleJoyMove(e.clientX, e.clientY); });
window.addEventListener('mouseup', () => { if (joyActive) { joyActive = false; joyKnob.style.transform = 'translate(0,0)'; player.vx = 0; player.vy = 0; } });

function getTotalStats() {
  const eqStats = ItemSystem.calcEquipStats(state.equipped);
  let bestiaryAtk = 0, bestiaryHp = 0, bestiaryCrit = 0, bestiaryLuck = 0;

  WorldData.bestiaryMilestones.forEach(m => {
    if ((state.killsByMap[m.mapId] || 0) >= m.req) {
      if (m.stat === 'atk') bestiaryAtk += m.val;
      if (m.stat === 'hp') bestiaryHp += m.val;
      if (m.stat === 'crit') bestiaryCrit += m.val;
      if (m.stat === 'luck') bestiaryLuck += m.val;
    }
  });

  const skillMult = 1 + (state.skillLvl - 1) * 0.22;
  const armorBreakMult = eqStats.activeAffixes.includes('armorbreak') ? 1.25 : 1.0;
  const totalAtk = Math.floor((state.baseAtk + eqStats.totalAtk + bestiaryAtk) * skillMult * armorBreakMult);

  let rawHp = state.maxHp + eqStats.totalHp + bestiaryHp;
  if (state.sect === 'shaolin') rawHp = Math.floor(rawHp * 1.35);
  if (eqStats.activeAffixes.includes('thorns')) rawHp = Math.floor(rawHp * 1.15);

  const totalCrit = Math.min(0.88, state.critRate + eqStats.totalCrit + bestiaryCrit + (state.sect === 'tiandao' ? 0.20 : 0));
  const totalSpd = player.baseSpd + eqStats.totalSpd;

  return { totalAtk, effMaxHp: rawHp, totalCrit, totalSpd, activeAffixes: eqStats.activeAffixes, luckBonus: bestiaryLuck };
}
function updateHUD() {
  const { totalAtk, effMaxHp } = getTotalStats();
  if (state.hp > effMaxHp) state.hp = effMaxHp;
  const sectInfo = WorldData.sects[state.sect];
  const m = WorldData.maps[state.mapIdx];
  const d = WorldData.difficulties[state.diffIdx];

  document.getElementById('lvl-badge').innerText = `Lv.${state.lvl} ${sectInfo.name}`;
  document.getElementById('gold-txt').innerText = state.gold;
  document.getElementById('stone-txt').innerText = state.stones;
  document.getElementById('page-txt').innerText = state.pages;
  document.getElementById('hp-txt').innerText = `${Math.max(0, Math.floor(state.hp))}/${effMaxHp}`;
  document.getElementById('hp-fill').style.width = `${Math.max(0, (state.hp / effMaxHp) * 100)}%`;
  document.getElementById('exp-fill').style.width = `${Math.min(100, (state.exp / state.maxExp) * 100)}%`;

  document.getElementById('map-name-hud').innerText = isGauntlet ? '🔥武林通緝連戰' : `${m.name}(${d.label})`;
  document.getElementById('atk-txt').innerText = totalAtk;
  document.getElementById('bag-cnt').innerText = state.bag.length;

  const progPct = isGauntlet ? 100 : Math.min(100, (state.stageKills / m.killGoal) * 100);
  document.getElementById('stage-prog-fill').style.width = `${progPct}%`;
  document.getElementById('stage-prog-txt').innerText = isGauntlet ? '多王連戰中！' : `清剿進度 ${state.stageKills}/${m.killGoal}`;

  if (state.activeAlly) {
    const aInfo = WorldData.allies[state.activeAlly];
    const ultPct = Math.min(100, Math.floor((ally.ultTimer / aInfo.ultCd) * 100));
    document.getElementById('ally-hud').innerText = `隨從：${aInfo.name} [絕學蓄力 ${ultPct}%]`;
  } else {
    document.getElementById('ally-hud').innerText = '隨從：無 (可至客棧招募)';
  }

  const ultBtn = document.getElementById('ult-btn');
  if (state.qi >= 100) {
    ultBtn.disabled = false;
    ultBtn.innerText = `🔥 ${sectInfo.ultName}！`;
  } else {
    ultBtn.disabled = true;
    ultBtn.innerText = `🔥 真氣聚氣 (${Math.floor(state.qi)}%)`;
  }
}

const spriteMatrix = [
  "00001111110000",
  "00011111111000",
  "00012222221000",
  "00012122121000",
  "00002222220000",
  "00113333331100",
  "01333344333310",
  "01233333333210",
  "00013333331000",
  "00013300331000",
  "00011100111000"
];

function drawPixelEntity(x, y, scale, clothColor, isPlayer, isBoss, facing, label = '') {
  const px = 3 * scale;
  const w = 14 * px, h = 11 * px;
  const sx = x - w / 2, sy = y - h / 2 + Math.sin(tick * 0.15) * 2;

  ctx.fillStyle = isBoss ? 'rgba(185,28,28,0.4)' : 'rgba(28,25,23,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + h / 2, 16 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let r = 0; r < 11; r++) {
    for (let c = 0; c < 14; c++) {
      const col = facing < 0 ? 13 - c : c;
      const v = spriteMatrix[r][col];
      if (v === '0') continue;
      if (v === '1') ctx.fillStyle = '#1c1917';
      if (v === '2') ctx.fillStyle = isPlayer ? '#fed7aa' : '#fca5a5';
      if (v === '3') ctx.fillStyle = clothColor;
      if (v === '4') ctx.fillStyle = isPlayer ? '#facc15' : '#ef4444';
      ctx.fillRect(sx + c * px, sy + r * px, px, px);
    }
  }

  if (isPlayer) {
    ctx.fillStyle = state.sect !== 'none' ? '#facc15' : '#92400e';
    ctx.fillRect(x - 20, sy - 2, 40, 4);
    ctx.fillRect(x - 12, sy - 6, 24, 4);
  }
  if (label) {
    ctx.fillStyle = isBoss ? '#fef08a' : '#1c1917';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(label, x - label.length * 4, sy - 8);
  }
}

function addFloat(x, y, text, color) {
  floatTexts.push({ x, y, text, color, life: 42 });
}

function spawnEnemy(isBoss = false, customMapIdx = null) {
  if (!isBoss && enemies.length >= 11) return;
  const mIdx = customMapIdx !== null ? customMapIdx : state.mapIdx;
  const m = WorldData.maps[mIdx];
  const d = WorldData.difficulties[state.diffIdx];
  const ang = Math.random() * Math.PI * 2;
  const ex = Math.min(415, Math.max(35, player.x + Math.cos(ang) * 210));
  const ey = Math.min(585, Math.max(95, player.y + Math.sin(ang) * 210));

  const hp = Math.floor(m.enemyHp * d.multHp * (isBoss ? 6.5 : 1));
  const atk = Math.floor(m.enemyAtk * d.multAtk * (isBoss ? 1.85 : 1));

  enemies.push({
    x: ex, y: ey, hp, maxHp: hp, atk,
    speed: isBoss ? 1.05 : 1.35,
    isBoss, mapId: mIdx,
    name: isBoss ? m.bossName : '',
    bossSkill: isBoss ? m.bossSkill : '',
    color: isBoss ? m.bossColor : '#292524',
    hitCd: 0, skillCd: 180
  });
}

function triggerManualBoss() {
  if (enemies.some(e => e.isBoss)) {
    addFloat(player.x, player.y - 30, '首領已在陣中！', '#b91c1c');
    return;
  }
  spawnEnemy(true);
  addFloat(player.x, player.y - 40, `⚠️ ${WorldData.maps[state.mapIdx].bossName} 降臨！`, '#b91c1c');
}

function startGauntlet() {
  isGauntlet = true;
  gauntletStartTime = Date.now();
  enemies = [];
  drops = [];
  for (let i = 0; i <= state.unlockedMap; i++) {
    spawnEnemy(true, i);
  }
  document.getElementById('drawer').classList.remove('open');
  document.querySelectorAll('.nav-btn').forEach((b, idx) => b.classList.toggle('active', idx === 0));
  addFloat(player.x, player.y - 45, `🔥 通緝連戰！同時迎戰 ${state.unlockedMap + 1} 位首領！`, '#b91c1c');
  updateHUD();
}
function fireAttack(ox, oy, style, dmgMult = 1.0, isAlly = false, angleOverride = null) {
  if (enemies.length === 0) return false;
  let target = null, minDist = 185;
  enemies.forEach(e => {
    const d = Math.hypot(e.x - ox, e.y - oy);
    if (d < minDist) { minDist = d; target = e; }
  });
  if (!target && angleOverride === null) return false;

  const angle = angleOverride !== null ? angleOverride : Math.atan2(target.y - oy, target.x - ox);
  if (!isAlly) player.facing = Math.cos(angle) >= 0 ? 1 : -1;
  else ally.facing = Math.cos(angle) >= 0 ? 1 : -1;

  const { totalAtk, totalCrit, activeAffixes } = getTotalStats();
  const isCrit = Math.random() < totalCrit;
  const critMult = activeAffixes.includes('critdmg') ? 2.4 : 1.8;
  const dmg = Math.floor(totalAtk * dmgMult * (isCrit ? critMult : 1.0));

  projectiles.push({
    x: ox, y: oy, vx: Math.cos(angle) * 7.5, vy: Math.sin(angle) * 7.5,
    dmg, isCrit, style, life: 28, isUlt: false, isAlly
  });

  if (!isAlly && angleOverride === null && activeAffixes.includes('multistrike') && Math.random() < 0.35) {
    projectiles.push({
      x: ox, y: oy, vx: Math.cos(angle + 0.16) * 7.8, vy: Math.sin(angle + 0.16) * 7.8,
      dmg: Math.floor(dmg * 0.65), isCrit: false, style, life: 26, isUlt: false, isAlly: false
    });
  }
  return true;
}

function castUltimate() {
  if (state.qi < 100) return;
  state.qi = 0;
  updateHUD();
  const { totalAtk } = getTotalStats();
  const sectInfo = WorldData.sects[state.sect];
  InkEngine.spawnInkSplash(player.x, player.y, '#1c1917', 18);
  addFloat(player.x, player.y - 35, `🔥 ${sectInfo.ultName}！`, '#b91c1c');

  for (let i = 0; i < 16; i++) {
    const ang = (Math.PI * 2 / 16) * i;
    projectiles.push({
      x: player.x, y: player.y, vx: Math.cos(ang) * 8.5, vy: Math.sin(ang) * 8.5,
      dmg: Math.floor(totalAtk * 3.5), isCrit: true, style: sectInfo.style, life: 42, isUlt: true, isAlly: false
    });
  }
}

function loop() {
  tick++;
  InkEngine.render(ctx, canvas.width, canvas.height, state.mapIdx, tick);

  const { totalSpd, effMaxHp, activeAffixes, luckBonus } = getTotalStats();
  let kx = 0, ky = 0;
  if (keys['w'] || keys['arrowup']) ky -= 1;
  if (keys['s'] || keys['arrowdown']) ky += 1;
  if (keys['a'] || keys['arrowleft']) kx -= 1;
  if (keys['d'] || keys['arrowright']) kx += 1;
  if (kx !== 0 || ky !== 0) {
    const len = Math.hypot(kx, ky);
    player.x += (kx / len) * totalSpd;
    player.y += (ky / len) * totalSpd;
    if (kx !== 0) player.facing = kx > 0 ? 1 : -1;
  } else {
    player.x += player.vx;
    player.y += player.vy;
  }
  player.x = Math.min(425, Math.max(25, player.x));
  player.y = Math.min(600, Math.max(85, player.y));

  if (tick % 60 === 0 && state.hp < effMaxHp) {
    state.hp = Math.min(effMaxHp, state.hp + Math.floor(effMaxHp * 0.04));
    updateHUD();
  }
  if (ally.healZoneTimer > 0) {
    ally.healZoneTimer--;
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ally.healX, ally.healY, 48 + Math.sin(tick * 0.1) * 4, 0, Math.PI * 2);
    ctx.stroke();
    if (tick % 30 === 0 && Math.hypot(player.x - ally.healX, player.y - ally.healY) < 55) {
      state.hp = Math.min(effMaxHp, state.hp + Math.floor(effMaxHp * 0.06));
      state.qi = Math.min(100, state.qi + 5);
      updateHUD();
    }
  }

  player.atkCd--;
  if (player.atkCd <= 0) {
    const sectStyle = WorldData.sects[state.sect].style;
    fireAttack(player.x, player.y, sectStyle, 1.0, false);
    let cdMult = state.sect === 'taiyi' ? 0.75 : 1.0;
    if (activeAffixes.includes('swiftness')) cdMult *= 0.88;
    player.atkCd = Math.floor((sectStyle === 'sword' ? 24 : (sectStyle === 'fist' ? 28 : 32)) * cdMult);
  }

  if (state.activeAlly) {
    const aInfo = WorldData.allies[state.activeAlly];
    ally.x += ((player.x - player.facing * 28) - ally.x) * 0.09;
    ally.y += ((player.y + 15) - ally.y) * 0.09;

    ally.atkCd--;
    if (ally.atkCd <= 0) {
      fireAttack(ally.x, ally.y, 'sword', aInfo.atkMult, true);
      ally.atkCd = aInfo.atkCd;
    }

    ally.ultTimer++;
    if (tick % 20 === 0) updateHUD();
    if (ally.ultTimer >= aInfo.ultCd && enemies.length > 0) {
      ally.ultTimer = 0;
      addFloat(ally.x, ally.y - 28, `${aInfo.name}：${aInfo.ultName}`, aInfo.color);
      InkEngine.spawnInkSplash(ally.x, ally.y, aInfo.color, 12);

      if (state.activeAlly === 'sunianxue') {
        for (let a = -0.4; a <= 0.4; a += 0.2) fireAttack(ally.x, ally.y, 'sword', 1.1, true, a + (ally.facing < 0 ? Math.PI : 0));
      } else if (state.activeAlly === 'tianpeng') {
        const { totalAtk } = getTotalStats();
        enemies.forEach(e => {
          if (Math.hypot(e.x - ally.x, e.y - ally.y) < 150) {
            e.hp -= Math.floor(totalAtk * 1.8);
            addFloat(e.x, e.y - 20, `震嶽!-${Math.floor(totalAtk * 1.8)}`, '#d97706');
          }
        });
      } else if (state.activeAlly === 'liuruyi') {
        ally.healZoneTimer = 240;
        ally.healX = player.x;
        ally.healY = player.y;
      }
    }
    drawPixelEntity(ally.x, ally.y, 0.95, aInfo.color, false, false, ally.facing, aInfo.name);
  }

  if (!isGauntlet && tick % 72 === 0) spawnEnemy(false);

  drops.forEach((d, idx) => {
    d.life--;
    const rInfo = ItemSystem.rarities[d.item.rarity];
    ctx.fillStyle = rInfo.color;
    ctx.globalAlpha = 0.4 + Math.sin(tick * 0.2) * 0.15;
    ctx.fillRect(d.x - 6, d.y - 30, 12, 32);
    ctx.globalAlpha = 1;
    ctx.fillRect(d.x - 5, d.y - 5, 10, 10);

    if (Math.hypot(d.x - player.x, d.y - player.y) < 28) {
      if (state.bag.length < 24) {
        state.bag.push(d.item);
        addFloat(player.x, player.y - 30, `拾取 Lv.${d.item.lvl} [${rInfo.label}]${d.item.name}`, rInfo.color);
      } else {
        state.gold += 40;
        addFloat(player.x, player.y - 30, '行囊已滿折現 +40金', '#b45309');
      }
      if (state.bounty && state.bounty.type === 'collect' && !state.bounty.completed) {
        state.bounty.progress++;
        if (state.bounty.progress >= state.bounty.target) state.bounty.completed = true;
      }
      updateHUD(); saveGame();
      drops.splice(idx, 1);
    } else if (d.life <= 0) {
      drops.splice(idx, 1);
    }
  });

  drawPixelEntity(player.x, player.y, 1.1, state.sect !== 'none' ? '#0369a1' : '#1e3a8a', true, false, player.facing);

  enemies.forEach((e) => {
    const ang = Math.atan2(player.y - e.y, player.x - e.x);
    e.x += Math.cos(ang) * e.speed;
    e.y += Math.sin(ang) * e.speed;
    drawPixelEntity(e.x, e.y, e.isBoss ? 1.85 : 1.0, e.color, false, e.isBoss, Math.cos(ang) >= 0 ? 1 : -1, e.name);

    const bw = e.isBoss ? 56 : 28;
    ctx.fillStyle = '#1c1917'; ctx.fillRect(e.x - bw / 2, e.y - 24 * (e.isBoss ? 1.5 : 1), bw, 4);
    ctx.fillStyle = '#dc2626'; ctx.fillRect(e.x - bw / 2, e.y - 24 * (e.isBoss ? 1.5 : 1), bw * Math.max(0, e.hp / e.maxHp), 4);

    if (e.isBoss) {
      e.skillCd--;
      if (e.skillCd <= 0) {
        e.skillCd = 220;
        InkEngine.spawnInkSplash(e.x, e.y, '#991b1b', 14);
        addFloat(e.x, e.y - 35, `💢 ${e.bossSkill}！`, '#dc2626');
        if (Math.hypot(e.x - player.x, e.y - player.y) < 120) {
          const skillDmg = Math.floor(e.atk * 1.4);
          state.hp -= skillDmg;
          addFloat(player.x, player.y - 25, `-${skillDmg}`, '#dc2626');
        }
      }
    }

    e.hitCd--;
    if (Math.hypot(e.x - player.x, e.y - player.y) < (e.isBoss ? 32 : 20) && e.hitCd <= 0) {
      state.hp -= e.atk;
      e.hitCd = 45;
      addFloat(player.x, player.y - 25, `-${e.atk}`, '#dc2626');
      if (activeAffixes.includes('thorns')) e.hp -= Math.floor(e.atk * 1.5);
      if (state.hp <= 0) {
        state.hp = effMaxHp;
        enemies = [];
        isGauntlet = false;
        addFloat(player.x, player.y - 40, '重傷調息！已撤離戰圈', '#0284c7');
      }
      updateHUD();
    }
  });

  // 劍氣、刀芒、拳勁命中與擊殺結算
  projectiles.forEach((p, pIdx) => {
    p.x += p.vx;
    p.y += p.vy;
    p.life--;

    ctx.save();
    if (p.isAlly) {
      ctx.fillStyle = '#db2777';
      ctx.fillRect(p.x - 6, p.y - 2, 12, 4);
    } else if (p.style === 'sword') {
      ctx.fillStyle = p.isUlt ? '#d97706' : '#0284c7';
      ctx.fillRect(p.x - 8, p.y - 3, 16, 6);
    } else if (p.style === 'blade') {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.isUlt ? 16 : 10, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(p.x - 7, p.y - 7, 14, 14);
    }
    ctx.restore();

    for (let eIdx = enemies.length - 1; eIdx >= 0; eIdx--) {
      const e = enemies[eIdx];
      if (Math.hypot(p.x - e.x, p.y - e.y) < (e.isBoss ? 34 : 22)) {
        e.hp -= p.dmg;
        InkEngine.spawnInkSplash(e.x, e.y, p.isCrit ? '#b91c1c' : '#1c1917', p.isCrit ? 8 : 4);
        addFloat(e.x, e.y - 20, `${p.isCrit ? '會心!' : ''}-${p.dmg}`, p.isCrit ? '#b45309' : '#1c1917');

        if (!p.isAlly) {
          if (activeAffixes.includes('lifesteal')) state.hp = Math.min(effMaxHp, state.hp + Math.max(1, Math.floor(p.dmg * 0.08)));
          if (activeAffixes.includes('qiflow')) state.qi = Math.min(100, state.qi + 4);
        }
        if (!p.isUlt) p.life = 0;

        if (e.hp <= 0) {
          const mapData = WorldData.maps[e.mapId];
          const diffData = WorldData.difficulties[state.diffIdx];
          state.exp += Math.floor(mapData.exp * diffData.multExp * (e.isBoss ? 5 : 1));
          state.gold += Math.floor((e.isBoss ? 140 : 16 + e.mapId * 10) * diffData.multExp);
          state.qi = Math.min(100, state.qi + (e.isBoss ? 50 : 12));
          state.killsByMap[e.mapId] = (state.killsByMap[e.mapId] || 0) + 1;

          if (Math.random() < (e.isBoss ? 1.0 : 0.3)) state.stones++;
          if (Math.random() < (e.isBoss ? 1.0 : 0.24)) {
            state.pages++;
            addFloat(e.x, e.y - 35, '📜 獲得武學殘頁 +1', '#7e22ce');
          }
          if (Math.random() < (e.isBoss ? 1.0 : 0.38)) {
            const loot = ItemSystem.generateLoot(mapData.baseLvl, state.diffIdx, e.isBoss, luckBonus);
            drops.push({ x: e.x, y: e.y, item: loot, life: 600 });
          }

          // 懸賞進度與闖關解鎖結算
          if (!isGauntlet) {
            if (e.isBoss) {
              if (state.bounty && state.bounty.type === 'kill_boss' && !state.bounty.completed) {
                state.bounty.progress++;
                if (state.bounty.progress >= state.bounty.target) state.bounty.completed = true;
              }
              if (state.mapIdx === state.unlockedMap && state.unlockedMap < WorldData.maps.length - 1) {
                state.unlockedMap++;
                addFloat(player.x, player.y - 50, `🎉 通關解鎖新章節：【${WorldData.maps[state.unlockedMap].name}】！`, '#15803d');
              }
            } else {
              state.stageKills++;
              if (state.bounty && state.bounty.type === 'kill_mob' && !state.bounty.completed) {
                state.bounty.progress++;
                if (state.bounty.progress >= state.bounty.target) state.bounty.completed = true;
              }
              if (state.stageKills >= mapData.killGoal && !enemies.some(x => x.isBoss)) {
                state.stageKills = 0;
                spawnEnemy(true);
                addFloat(player.x, player.y - 42, `⚠️ 清剿達成！【${mapData.bossName}】現身！`, '#b91c1c');
              }
            }
          }

          while (state.exp >= state.maxExp) {
            state.exp -= state.maxExp;
            state.lvl++;
            state.maxExp = Math.floor(state.maxExp * 1.25);
            state.baseAtk += 6;
            state.maxHp += 45;
            state.hp = getTotalStats().effMaxHp;
            addFloat(player.x, player.y - 45, `🎉 內功突破 Lv.${state.lvl}！`, '#15803d');
          }
          enemies.splice(eIdx, 1);

          // 多王連戰勝利計時結算
          if (isGauntlet && enemies.length === 0) {
            isGauntlet = false;
            const sec = Number(((Date.now() - gauntletStartTime) / 1000).toFixed(1));
            if (!state.gauntletBestSec || sec < state.gauntletBestSec) state.gauntletBestSec = sec;
            state.gold += 300; state.stones += 5;
            addFloat(player.x, player.y - 45, `🏆 通緝連戰制霸！耗時 ${sec} 秒！`, '#b45309');
          }
          updateHUD(); saveGame();
        }
        break;
      }
    }
    if (p.life <= 0) projectiles.splice(pIdx, 1);
  });

  floatTexts.forEach((ft, i) => {
    ft.y -= 0.7;
    ft.life--;
    ctx.fillStyle = ft.color;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(ft.text, ft.x - 20, ft.y);
    if (ft.life <= 0) floatTexts.splice(i, 1);
  });

  requestAnimationFrame(loop);
}
// 底部五大分頁切換
function toggleTab(tab, btnEl) {
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  btnEl.classList.add('active');
  const drawer = document.getElementById('drawer');
  if (tab === 'battle') { drawer.classList.remove('open'); return; }
  drawer.classList.add('open');
  if (tab === 'bag') renderBag();
  if (tab === 'forge') renderForge();
  if (tab === 'sect') renderSect();
  if (tab === 'ally') renderAlly();
}

// 五部位裝備紙娃娃與行囊背包渲染
function renderBag() {
  const drawer = document.getElementById('drawer');
  let eqHtml = '<div class="equip-paperdoll">';
  Object.keys(ItemSystem.slots).forEach(sKey => {
    const sMeta = ItemSystem.slots[sKey];
    const eq = state.equipped[sKey];
    if (eq) {
      const r = ItemSystem.rarities[eq.rarity];
      eqHtml += `
        <div class="eq-box ${r.cls}">
          <div style="font-weight:bold;">${sMeta.icon} ${sMeta.label}：<span style="color:#fde047;">Lv.${eq.lvl}</span> [${r.label}]${eq.name} ${eq.temper ? `+${eq.temper}` : ''}</div>
          <div style="color:#a8a29e; font-size:10px; margin-top:2px;">外功+${eq.atk} 氣血+${eq.hp} 會心+${Math.round(eq.crit * 100)}%</div>
          ${eq.affix ? `<div class="affix-tag">🔥 ${eq.affix.name}</div>` : ''}
        </div>
      `;
    } else {
      eqHtml += `<div class="eq-box" style="color:#78716c;">${sMeta.icon} ${sMeta.label}：尚未穿戴</div>`;
    }
  });
  eqHtml += '</div>';

  let bagHtml = `
    <div class="card">
      <div class="card-title"><span>🧍 江湖行頭（五部位神兵防具）</span></div>
      ${eqHtml}
    </div>
    <div class="card">
      <div class="card-title">
        <span>🎒 行囊 (${state.bag.length}/24)</span>
        <button onclick="sellAllTrash()" style="background:#7f1d1d; color:#fff; border:none; border-radius:4px; padding:3px 8px; font-size:11px; cursor:pointer;">一鍵熔煉換玄鐵銅錢</button>
      </div>
      <div class="item-grid">
  `;

  if (state.bag.length === 0) {
    bagHtml += `<div style="grid-column:1/3; text-align:center; color:#78716c; padding:16px; font-size:12px;">行囊空空如也，快去野外歷練刷寶吧！</div>`;
  } else {
    state.bag.forEach((item, idx) => {
      const r = ItemSystem.rarities[item.rarity];
      const sMeta = ItemSystem.slots[item.slot];
      bagHtml += `
        <div class="item-slot ${r.cls}">
          <div style="font-weight:bold;">${sMeta.icon} Lv.${item.lvl} [${r.label}]${item.name}</div>
          <div style="color:#a8a29e; margin-top:2px;">外功+${item.atk} 氣血+${item.hp} 會心+${Math.round(item.crit * 100)}%</div>
          ${item.affix ? `<div class="affix-tag">🔥 ${item.affix.name}</div>` : ''}
          <button class="action-sm" onclick="equipItem(${idx})">穿戴替換 (${sMeta.label})</button>
        </div>
      `;
    });
  }
  bagHtml += '</div></div>';
  drawer.innerHTML = bagHtml;
}

function equipItem(idx) {
  const newItem = state.bag[idx];
  const oldItem = state.equipped[newItem.slot];
  state.equipped[newItem.slot] = newItem;
  if (oldItem) state.bag[idx] = oldItem;
  else state.bag.splice(idx, 1);
  updateHUD(); saveGame(); renderBag();
}

function sellAllTrash() {
  if (state.bag.length === 0) return;
  state.gold += state.bag.length * 35;
  state.stones += Math.max(1, Math.floor(state.bag.length / 2));
  state.bag = [];
  updateHUD(); saveGame(); renderBag();
}
// 煙雨江湖：歐冶子五部位鍛造淬火與百煉鑄魂
function renderForge() {
  let slotBtns = '<div class="equip-paperdoll" style="margin-bottom:8px;">';
  Object.keys(ItemSystem.slots).forEach(sKey => {
    const sMeta = ItemSystem.slots[sKey];
    const eq = state.equipped[sKey];
    const isSel = state.forgeSlot === sKey;
    slotBtns += `
      <div class="eq-box ${isSel ? 'selected-forge' : ''}" onclick="selectForgeSlot('${sKey}')">
        <div style="font-weight:bold;">${sMeta.icon} ${sMeta.label}</div>
        <div style="font-size:10px; color:#cbd5e1;">${eq ? `Lv.${eq.lvl} ${eq.name} +${eq.temper || 0}` : '未穿戴'}</div>
      </div>
    `;
  });
  slotBtns += '</div>';

  const targetEq = state.equipped[state.forgeSlot];
  let detailHtml = '';
  if (!targetEq) {
    detailHtml = `<div style="text-align:center; color:#78716c; padding:12px;">該部位尚未穿戴任何裝備，請先點擊上方已穿戴部位！</div>`;
  } else {
    const r = ItemSystem.rarities[targetEq.rarity];
    const temperCostGold = ((targetEq.temper || 0) + 1) * 100;
    const temperCostStone = ((targetEq.temper || 0) + 1) * 3;
    detailHtml = `
      <div class="card ${r.cls}" style="margin-bottom:8px;">
        <div style="font-size:14px; font-weight:bold;">Lv.${targetEq.lvl} [${r.label}] ${targetEq.name} +${targetEq.temper || 0}</div>
        <div style="font-size:11px; color:#cbd5e1; margin-top:3px;">基礎屬性：外功+${targetEq.atk} | 氣血+${targetEq.hp} | 會心+${Math.round(targetEq.crit * 100)}%</div>
        <div style="font-size:11px; color:#fde047; margin-top:4px;">
          當前淬火詞綴：${targetEq.affix ? `【${targetEq.affix.name}】- ${targetEq.affix.desc}` : '尚未淬火覺醒'}
        </div>
      </div>
      <button class="action-sm" style="padding:9px;" onclick="quenchAffix()" ${(state.gold < 70 || state.stones < 2) ? 'disabled' : ''}>
        ✨ 玄鐵淬火重鑄詞綴 (消耗 💰70 + 🪨2玄鐵)
      </button>
      <button class="action-sm" style="padding:9px; background:#0284c7; color:#fff;" onclick="temperWeapon(${temperCostGold}, ${temperCostStone})" ${(state.gold < temperCostGold || state.stones < temperCostStone) ? 'disabled' : ''}>
        ⚒️ 百煉鑄魂・全屬性 +15% (消耗 💰${temperCostGold} + 🪨${temperCostStone}玄鐵)
      </button>
      <div id="forge-msg" style="text-align:center; font-size:12px; margin-top:8px; font-weight:bold; color:#4ade80;"></div>
    `;
  }

  document.getElementById('drawer').innerHTML = `
    <div class="card">
      <div class="card-title"><span>🔥 煙雨鎮・歐冶子鍛造台</span><span>點選部位進行淬火</span></div>
      ${slotBtns}
      ${detailHtml}
    </div>
    <div class="card">
      <div class="card-title"><span>🎁 江湖行腳商・免費領補給</span><span>每日奇遇</span></div>
      <p style="font-size:11px; color:#cbd5e1; margin:0 0 6px 0;">逛逛贊助商好物支持作者開發，立即領取【玄鐵 x4 + 銅錢 250】！</p>
      <a href="https://shopee.tw" target="_blank" onclick="claimAffiliateReward()" style="display:block; text-align:center; background:#ea580c; color:#fff; text-decoration:none; padding:8px; border-radius:6px; font-weight:bold; font-size:12px;">
        🛒 前往江湖百寶閣領取玄鐵補給
      </a>
    </div>
  `;
}

function selectForgeSlot(sKey) {
  state.forgeSlot = sKey;
  renderForge();
}

function quenchAffix() {
  const eq = state.equipped[state.forgeSlot];
  if (!eq || state.gold < 70 || state.stones < 2) return;
  state.gold -= 70; state.stones -= 2;
  eq.affix = ItemSystem.affixes[Math.floor(Math.random() * ItemSystem.affixes.length)];
  updateHUD(); saveGame(); renderForge();
  document.getElementById('forge-msg').innerText = `🔥 淬火成功！【${eq.name}】覺醒詞綴【${eq.affix.name}】！`;
}

function temperWeapon(costGold, costStone) {
  const eq = state.equipped[state.forgeSlot];
  if (!eq || state.gold < costGold || state.stones < costStone) return;
  state.gold -= costGold; state.stones -= costStone;
  eq.temper = (eq.temper || 0) + 1;
  updateHUD(); saveGame(); renderForge();
  document.getElementById('forge-msg').innerText = `⚒️ 百煉成鋼！【${eq.name}】強化至 +${eq.temper}！`;
}

function claimAffiliateReward() {
  state.stones += 4; state.gold += 250;
  updateHUD(); saveGame();
  addFloat(player.x, player.y - 35, '🎁 獲得行腳商補給：玄鐵+4、銅錢+250！', '#b45309');
}
// 門派拜師、武學殘頁、三難度傳送與武林通緝挑戰榜
function renderSect() {
  const sectInfo = WorldData.sects[state.sect];
  const reqPages = state.skillLvl * 5;

  let diffHtml = '<div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:8px;">';
  WorldData.difficulties.forEach((d, idx) => {
    const active = state.diffIdx === idx;
    diffHtml += `
      <button class="action-sm" style="background:${active ? '#eab308' : '#44403c'}; color:${active ? '#000' : '#fff'};" onclick="setDifficulty(${idx})">
        ${d.label}難度<br><span style="font-size:10px;">掉率+${idx * 22}%</span>
      </button>
    `;
  });
  diffHtml += '</div>';

  let mapHtml = '';
  WorldData.maps.forEach((m, i) => {
    const locked = i > state.unlockedMap;
    mapHtml += `
      <button class="action-sm" style="text-align:left; padding:8px; background:${state.mapIdx === i ? '#422006' : '#1c1917'}; color:#fff; border:1px solid ${state.mapIdx === i ? '#fde047' : '#57534e'};" onclick="changeMap(${i})" ${locked ? 'disabled' : ''}>
        <strong>${m.name}</strong> (基礎Lv.${m.baseLvl} | 首領：${m.bossName})
        <span style="float:right; color:${locked ? '#ef4444' : '#4ade80'};">${locked ? '🔒 需通關前章' : (state.mapIdx === i ? '✅ 當前' : '前往')}</span>
      </button>
    `;
  });

  document.getElementById('drawer').innerHTML = `
    <div class="card">
      <div class="card-title"><span>☯️ 拜師入派（當前：${sectInfo.name}）</span></div>
      <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px;">
        <button class="action-sm" style="background:${state.sect === 'taiyi' ? '#eab308' : '#44403c'}; color:${state.sect === 'taiyi' ? '#000' : '#fff'};" onclick="joinSect('taiyi')">太乙教<br>(劍氣攻速)</button>
        <button class="action-sm" style="background:${state.sect === 'tiandao' ? '#eab308' : '#44403c'}; color:${state.sect === 'tiandao' ? '#000' : '#fff'};" onclick="joinSect('tiandao')">天刀門<br>(暴擊狂刀)</button>
        <button class="action-sm" style="background:${state.sect === 'shaolin' ? '#eab308' : '#44403c'}; color:${state.sect === 'shaolin' ? '#000' : '#fff'};" onclick="joinSect('shaolin')">少林寺<br>(氣血金剛)</button>
      </div>
      <div style="font-size:11px; color:#86efac; margin-top:6px;">心法加成：${sectInfo.bonusDesc}</div>
    </div>

    <div class="card">
      <div class="card-title"><span>📜 武學殘頁合成（持有：${state.pages} 張）</span><span>第 ${state.skillLvl} 重</span></div>
      <p style="font-size:11px; color:#cbd5e1; margin:0 0 6px 0;">研讀【${sectInfo.skillName}】，每突破一重永久提升 22% 總外功！</p>
      <button class="action-sm" onclick="synthesizePages(${reqPages})" ${state.pages < reqPages ? 'disabled' : ''}>
        📖 消耗 ${reqPages} 張殘頁突破（升至第 ${state.skillLvl + 1} 重）
      </button>
    </div>

    <div class="card">
      <div class="card-title"><span>🏆 武林通緝榜（多王同時連戰）</span><span>最佳紀錄：${state.gauntletBestSec ? state.gauntletBestSec + '秒' : '尚無'}</span></div>
      <p style="font-size:11px; color:#cbd5e1; margin:0 0 6px 0;">同時迎戰已解鎖的全部 ${state.unlockedMap + 1} 位鎮守首領！制霸可獲大量玄鐵與銅錢。</p>
      <button class="action-sm" style="background:#dc2626; color:#fff; padding:9px;" onclick="startGauntlet()">⚔️ 開啟 ${state.unlockedMap + 1} 王通緝連戰！</button>
    </div>

    <div class="card">
      <div class="card-title"><span>🗺️ 江湖車夫傳送與難度切換</span></div>
      ${diffHtml}
      ${mapHtml}
    </div>
  `;
}

function joinSect(s) { state.sect = s; updateHUD(); saveGame(); renderSect(); }
function synthesizePages(req) {
  if (state.pages < req) return;
  state.pages -= req; state.skillLvl++;
  updateHUD(); saveGame(); renderSect();
}
function setDifficulty(idx) {
  state.diffIdx = idx; enemies = []; drops = []; isGauntlet = false;
  updateHUD(); saveGame(); renderSect();
}
function changeMap(i) {
  if (i > state.unlockedMap) return;
  state.mapIdx = i; state.stageKills = 0; enemies = []; drops = []; isGauntlet = false;
  updateHUD(); saveGame(); renderSect();
}
// 隨從客棧招募、六扇門懸賞委託與怪物圖鑑成就
function renderAlly() {
  let allyHtml = `<div class="card"><div class="card-title"><span>🤝 煙雨客棧・隨從招募與出戰</span></div>`;
  Object.keys(WorldData.allies).forEach(key => {
    const a = WorldData.allies[key];
    const unlocked = state.unlockedAllies.includes(key);
    const isActive = state.activeAlly === key;
    allyHtml += `
      <div class="card" style="background:#1c1917; margin-bottom:7px;">
        <div style="display:flex; justify-content:space-between; font-weight:bold; font-size:12px;">
          <span style="color:${a.color};">${a.name}・${a.title}</span>
          <span>${isActive ? '⚔️ 並肩作戰中' : (unlocked ? '已在隊伍' : `💰 ${a.cost} 結交`)}</span>
        </div>
        <div style="font-size:11px; color:#a8a29e; margin-top:3px;">絕學定位：${a.role}</div>
        ${!unlocked
          ? `<button class="action-sm" onclick="recruitAlly('${key}')" ${state.gold < a.cost ? 'disabled' : ''}>🍺 擺酒結交招募 (💰${a.cost})</button>`
          : `<button class="action-sm" style="background:${isActive ? '#44403c' : '#22c55e'}; color:#fff;" onclick="setActiveAlly('${key}')">${isActive ? '✅ 當前已出戰' : '派遣並肩作戰'}</button>`
        }
      </div>
    `;
  });
  allyHtml += `</div>`;

  // 六扇門懸賞委託卡片
  const b = state.bounty;
  const bountyHtml = `
    <div class="card">
      <div class="card-title"><span>📜 六扇門懸賞令</span><span>進度：${Math.min(b.progress, b.target)}/${b.target}</span></div>
      <div style="font-size:12px; color:#e7e5e4; margin-bottom:4px;">任務目標：${b.desc}</div>
      <div style="font-size:11px; color:#fde047; margin-bottom:6px;">懸賞獎勵：💰${b.rewardGold} ＋ 🪨玄鐵x${b.rewardStones} ＋ 📜殘頁x${b.rewardPages}</div>
      ${b.completed
        ? `<button class="action-sm" style="background:#22c55e; color:#000;" onclick="claimBounty()">🎉 任務達成！點擊領取賞金並接取新懸賞</button>`
        : `<button class="action-sm" style="background:#44403c; color:#a8a29e;" onclick="refreshBounty()">🔄 花費 💰30 更換懸賞令</button>`
      }
    </div>
  `;

  // 江湖異聞錄（怪物圖鑑永久稱號）
  let bestiaryHtml = `<div class="card"><div class="card-title"><span>📖 江湖異聞錄・斬妖圖鑑</span><span>永久屬性稱號</span></div>`;
  WorldData.bestiaryMilestones.forEach(m => {
    const mapName = WorldData.maps[m.mapId].name;
    const cur = state.killsByMap[m.mapId] || 0;
    const done = cur >= m.req;
    bestiaryHtml += `
      <div style="font-size:11px; padding:5px 0; border-bottom:1px solid #44403c; display:flex; justify-content:space-between;">
        <span>【${mapName}】擊殺 (${Math.min(cur, m.req)}/${m.req}) → <strong style="color:${done ? '#fde047' : '#a8a29e'};">${m.title}</strong></span>
        <span style="color:${done ? '#4ade80' : '#78716c'};">${done ? '✅ ' + m.bonusText : m.bonusText}</span>
      </div>
    `;
  });
  bestiaryHtml += `</div>`;

  document.getElementById('drawer').innerHTML = bountyHtml + allyHtml + bestiaryHtml;
}

function recruitAlly(key) {
  const a = WorldData.allies[key];
  if (state.gold < a.cost || state.unlockedAllies.includes(key)) return;
  state.gold -= a.cost;
  state.unlockedAllies.push(key);
  state.activeAlly = key;
  ally.ultTimer = 0;
  updateHUD(); saveGame(); renderAlly();
}

function setActiveAlly(key) {
  state.activeAlly = key;
  ally.ultTimer = 0;
  updateHUD(); saveGame(); renderAlly();
}

function claimBounty() {
  const b = state.bounty;
  if (!b || !b.completed) return;
  state.gold += b.rewardGold;
  state.stones += b.rewardStones;
  state.pages += b.rewardPages;
  state.bounty = WorldData.createBounty(state.mapIdx);
  updateHUD(); saveGame(); renderAlly();
}

function refreshBounty() {
  if (state.gold < 30) return;
  state.gold -= 30;
  state.bounty = WorldData.createBounty(state.mapIdx);
  updateHUD(); saveGame(); renderAlly();
}

// 啟動遊戲
updateHUD();
loop();
