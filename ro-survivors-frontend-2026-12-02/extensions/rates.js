// 本站倍率設定：只要改這些數字。1 = 原版。
export const RATES = {
  exp: 20,  // 角色 Base／Job 經驗（戰鬥內升級速度不受影響）
  gear: 5,  // 裝備掉落率
  card: 10, // 卡片掉落率
  egg: 10,  // 寵物蛋掉落率
  magnet: 5, // 一般怪物的磁鐵掉落率
  eliteMagnet: 2.5, // 菁英怪物的磁鐵掉落率
  quality: 10, // 史詩、傳說、聖物的抽選權重（不是機率直接乘 10；關卡原本不掉的品質仍不掉）
};

// 局內強化卡片的上限：[原版, 本站]。脈衝與目標是「最多 +幾」，個別技能是「總共最多幾次」。
export const CAPS = {
  pulse: [4, 8],
  target: [4, 8],
  swordDance: [4, 6],   // 基礎 3 次脈衝
  fanOfKnives: [3, 5],  // 基礎 2 次
  arrowShower: [5, 8],  // 含技能等級
};

// 南門官方組隊、PVP、公會戰與世界王會連到原作者的伺服器，和其他玩家一起玩，一律維持原版。
function isOfficial(game) {
  const party = game?.standaloneParty;
  return !!(game?.pvp || game?.guildWar || game?.wbRun || (party && !party.fromPlaza));
}

// 沒有傳入遊戲時（例如維基頁面）顯示本站數字。
export function siteCap(game, kind) {
  return CAPS[kind][isOfficial(game) ? 0 : 1];
}

export function siteRate(game, kind) {
  if (isOfficial(game)) return 1;
  return RATES[kind] ?? 1;
}
