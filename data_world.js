// data_world.js - 《煙雨魂谷》關卡難度、四大BOSS、隨從絕學、六扇門懸賞與圖鑑
const WorldData = {
  difficulties: [
    { id: 'normal', label: '普通', multHp: 1.0, multAtk: 1.0, multExp: 1.0, color: '#a8a29e' },
    { id: 'hard',   label: '困難', multHp: 2.4, multAtk: 1.8, multExp: 1.9, color: '#38bdf8' },
    { id: 'master', label: '宗師', multHp: 5.5, multAtk: 3.4, multExp: 3.5, color: '#facc15' }
  ],

  maps: [
    {
      id: 0, name: '煙雨鎮野外', reqLvl: 1, baseLvl: 1, killGoal: 12,
      mobName: '黑風探子', bossName: '黑風寨主・獨眼龍', bossSkill: '狂風亂披風斬',
      bossColor: '#78350f', enemyHp: 65, enemyAtk: 8, exp: 25
    },
    {
      id: 1, name: '黑風寨山道', reqLvl: 5, baseLvl: 6, killGoal: 15,
      mobName: '山寨刀客', bossName: '血衣樓判官・無常', bossSkill: '血影奪命連環刺',
      bossColor: '#991b1b', enemyHp: 210, enemyAtk: 19, exp: 70
    },
    {
      id: 2, name: '血衣樓密林', reqLvl: 12, baseLvl: 13, killGoal: 18,
      mobName: '血衣死士', bossName: '枯骨門主・玄冥子', bossSkill: '萬毒噬心掌',
      bossColor: '#4c1d95', enemyHp: 550, enemyAtk: 38, exp: 165
    },
    {
      id: 3, name: '枯骨門禁地', reqLvl: 20, baseLvl: 22, killGoal: 20,
      mobName: '天一教護法', bossName: '天一教主・祖顯', bossSkill: '焚天紫雷大陣',
      bossColor: '#be123c', enemyHp: 1350, enemyAtk: 72, exp: 380
    }
  ],

  sects: {
    none:    { name: '江湖散修', style: 'sword', skillName: '基礎劍法',   ultName: '江湖亂披風',       bonusDesc: '無門派心法加成' },
    taiyi:   { name: '太乙教',   style: 'sword', skillName: '太乙星雲劍', ultName: '萬劍歸宗・太乙訣', bonusDesc: '劍氣攻速 +25%、殘頁傷害大幅提升' },
    tiandao: { name: '天刀門',   style: 'blade', skillName: '天刀三式',   ultName: '天刀無雙・血月斬', bonusDesc: '會心暴擊 +20%、暴擊傷害倍增' },
    shaolin: { name: '少林寺',   style: 'fist',  skillName: '大光明神拳', ultName: '如來神掌・金剛印', bonusDesc: '氣血上限 +35%、拳勁附帶重擊' }
  },

  // 隨從夥伴資料（含獨立冷卻大招與戰鬥定位）
  allies: {
    sunianxue: {
      name: '蘇念雪', title: '弈劍閣傳人', cost: 200, color: '#ec4899',
      role: '高攻速劍氣＋每6秒施放《弈劍五連斬》',
      atkMult: 0.55, atkCd: 34, ultCd: 360, ultName: '弈劍・五連斬！'
    },
    tianpeng: {
      name: '田鵬', title: '鐵砂掌傳人', cost: 350, color: '#d97706',
      role: '重擊破甲＋每7秒衝鋒施放《鐵砂震嶽掌》',
      atkMult: 0.85, atkCd: 52, ultCd: 420, ultName: '鐵砂・震嶽掌！'
    },
    liuruyi: {
      name: '柳如意', title: '藥王谷傳人', cost: 500, color: '#10b981',
      role: '真氣加速＋每8秒展開《藥王回春水墨陣》',
      atkMult: 0.35, atkCd: 48, ultCd: 480, ultName: '藥王・回春陣！'
    }
  },

  // 怪物圖鑑成就（累積擊殺解鎖永久稱號）
  bestiaryMilestones: [
    { mapId: 0, req: 30,  title: '煙雨除暴者', bonusText: '永久外功 +12',          stat: 'atk',  val: 12 },
    { mapId: 1, req: 50,  title: '黑風剿匪使', bonusText: '永久會心率 +5%',       stat: 'crit', val: 0.05 },
    { mapId: 2, req: 80,  title: '血衣終結者', bonusText: '永久氣血上限 +250',    stat: 'hp',   val: 250 },
    { mapId: 3, req: 100, title: '武林神話',   bonusText: '傳世神物掉率永久 +15%', stat: 'luck', val: 0.15 }
  ],

  // 動態生成六扇門懸賞令
  createBounty(mapIdx) {
    const m = this.maps[mapIdx] || this.maps[0];
    const types = [
      { type: 'kill_mob',  desc: `清剿【${m.name}】的 ${m.mobName}`, target: 15, rewardGold: 120 + mapIdx * 60, rewardStones: 2 + mapIdx, rewardPages: 1 },
      { type: 'kill_boss', desc: `斬殺鎮守首領【${m.bossName}】`,     target: 1,  rewardGold: 250 + mapIdx * 100, rewardStones: 4 + mapIdx, rewardPages: 2 },
      { type: 'collect',   desc: `在野外歷練中拾取任意神兵防具`,       target: 3,  rewardGold: 150 + mapIdx * 70, rewardStones: 3 + mapIdx, rewardPages: 1 }
    ];
    const pick = types[Math.floor(Math.random() * types.length)];
    return { ...pick, progress: 0, completed: false };
  }
};

