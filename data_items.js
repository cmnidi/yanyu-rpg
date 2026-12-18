// data_items.js - 《煙雨魂谷》五部位裝備系統、等級掉率梯度與歐冶子淬火
const ItemSystem = {
  slots: {
    weapon: { label: '神兵', icon: '⚔️' },
    armor:  { label: '內甲', icon: '🥋' },
    bracer: { label: '護腕', icon: '🥊' },
    boots:  { label: '輕功靴', icon: '👢' },
    relic:  { label: '江湖信物', icon: '📿' }
  },

  rarities: {
    white:  { label: '凡品', mult: 1.0, color: '#e7e5e4', cls: 'q-white', affixChance: 0.1 },
    green:  { label: '精品', mult: 1.45, color: '#4ade80', cls: 'q-green', affixChance: 0.45 },
    blue:   { label: '稀有', mult: 2.0, color: '#38bdf8', cls: 'q-blue', affixChance: 0.8 },
    purple: { label: '史詩', mult: 2.8, color: '#c084fc', cls: 'q-purple', affixChance: 1.0 },
    gold:   { label: '傳世神物', mult: 4.0, color: '#facc15', cls: 'q-gold', affixChance: 1.0 }
  },

  // 五部位各品階命名庫
  namePool: {
    weapon: ['凡鐵劍', '青鋒劍', '兩儀玄劍', '星雲神劍', '軒轅殘劍'],
    armor:  ['粗布勁裝', '鎖子軟甲', '烏蠶寶衣', '天蠶金絲甲', '混元無極袍'],
    bracer: ['麻布護手', '精鋼護腕', '玄鐵臂甲', '龍紋護手', '焚天麒麟腕'],
    boots:  ['草鞋', '疾風布靴', '踏雪無痕靴', '凌波神行履', '御風踏雲靴'],
    relic:  ['木製平安符', '青玉佩', '太極陰陽佩', '血玉龍鳳珏', '傳國和氏璧']
  },

  // 歐冶子淬火詞綴池
  affixes: [
    { id: 'lifesteal',   name: '嗜血淬毒', desc: '每次攻擊吸取 8% 傷害轉為氣血' },
    { id: 'armorbreak',  name: '寒鐵破甲', desc: '無視防禦，額外造成 25% 穿透傷害' },
    { id: 'multistrike', name: '連環劍意', desc: '35% 機率額外迸發一道追魂劍氣' },
    { id: 'qiflow',      name: '紫氣東來', desc: '擊中敵人額外回復 4% 真氣聚氣' },
    { id: 'critdmg',     name: '會心一擊', desc: '暴擊傷害倍率提升至 2.4 倍' },
    { id: 'thorns',      name: '金剛反震', desc: '氣血上限額外 +15% 且受擊反彈傷害' },
    { id: 'swiftness',   name: '凌波微步', desc: '攻擊冷卻縮短 12%，身法更加靈動' }
  ],

  // 依據「怪物等級 + 關卡難度 + 是否為首領」計算掉寶品階與物品等級
  generateLoot(enemyLvl, diffIdx, isBoss, luckBonus = 0) {
    // 難度掉率加成：普通(0), 困難(+0.22), 宗師(+0.45)
    const diffDropBonus = diffIdx * 0.22;
    const roll = Math.random() + (isBoss ? 0.42 : 0) + diffDropBonus + luckBonus;

    let rarity = 'white';
    if (roll > 1.25) rarity = 'gold';
    else if (roll > 0.98) rarity = 'purple';
    else if (roll > 0.72) rarity = 'blue';
    else if (roll > 0.42) rarity = 'green';

    const slotKeys = Object.keys(this.slots);
    const slot = slotKeys[Math.floor(Math.random() * slotKeys.length)];
    const rKeys = Object.keys(this.rarities);
    const rIdx = rKeys.indexOf(rarity);
    const rInfo = this.rarities[rarity];

    // 物品等級隨怪物等級與難度浮動 (高難度掉更高等級裝備)
    const itemLvl = Math.max(1, enemyLvl + diffIdx * 3 + (isBoss ? 2 : 0) + Math.floor(Math.random() * 2));
    const scaleFactor = (1 + itemLvl * 0.28) * rInfo.mult;

    // 依裝備部位分配主屬性
    let atk = 0, hp = 0, crit = 0, spd = 0;
    if (slot === 'weapon') {
      atk = Math.floor(10 * scaleFactor);
      crit = Number((0.02 + rIdx * 0.02).toFixed(2));
    } else if (slot === 'armor') {
      hp = Math.floor(65 * scaleFactor);
      atk = Math.floor(2 * scaleFactor);
    } else if (slot === 'bracer') {
      atk = Math.floor(6 * scaleFactor);
      crit = Number((0.03 + rIdx * 0.025).toFixed(2));
    } else if (slot === 'boots') {
      hp = Math.floor(30 * scaleFactor);
      spd = Number((0.15 + rIdx * 0.12).toFixed(2));
    } else if (slot === 'relic') {
      atk = Math.floor(5 * scaleFactor);
      hp = Math.floor(40 * scaleFactor);
      crit = Number((0.02 + rIdx * 0.02).toFixed(2));
    }

    const affix = (Math.random() < rInfo.affixChance)
      ? this.affixes[Math.floor(Math.random() * this.affixes.length)]
      : null;

    return {
      id: Date.now() + Math.random(),
      name: this.namePool[slot][rIdx],
      slot: slot,
      rarity: rarity,
      lvl: itemLvl,
      temper: 0, // 百煉鑄魂強化次數
      atk: atk,
      hp: hp,
      crit: crit,
      spd: spd,
      affix: affix
    };
  },

  // 計算全身 5 件裝備提供的總加成與已啟動的詞綴清單
  calcEquipStats(equippedMap) {
    let totalAtk = 0, totalHp = 0, totalCrit = 0, totalSpd = 0;
    let activeAffixes = [];

    Object.values(equippedMap).forEach(eq => {
      if (!eq) return;
      const temperMult = 1 + (eq.temper || 0) * 0.15;
      totalAtk += Math.floor((eq.atk || 0) * temperMult);
      totalHp += Math.floor((eq.hp || 0) * temperMult);
      totalCrit += (eq.crit || 0);
      totalSpd += (eq.spd || 0);
      if (eq.affix) activeAffixes.push(eq.affix.id);
    });

    return { totalAtk, totalHp, totalCrit, totalSpd, activeAffixes };
  }
};
