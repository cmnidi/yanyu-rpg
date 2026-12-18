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
