// 本站倍率設定：只要改這些數字。1 = 原版。
export const RATES = {
  exp: 20,  // 角色 Base／Job 經驗（戰鬥內升級速度不受影響）
  gear: 5,  // 裝備掉落率
  card: 10, // 卡片掉落率
  quality: 10, // 史詩、傳說、聖物的抽選權重（不是機率直接乘 10；關卡原本不掉的品質仍不掉）
};

// 南門官方組隊、PVP 與世界王會連到原作者的伺服器，和其他玩家一起玩，一律維持原版。
export function siteRate(game, kind) {
  const party = game?.standaloneParty;
  if (game?.pvp || game?.wbRun || (party && !party.fromPlaza)) return 1;
  return RATES[kind] ?? 1;
}
