// 本站倍率設定：只要改這三個數字。1 = 原版。
export const RATES = {
  exp: 20,  // 角色 Base／Job 經驗（戰鬥內升級速度不受影響）
  gear: 20, // 裝備掉落率
  card: 10, // 卡片掉落率
};

// 南門官方組隊、PVP 與世界王會連到原作者的伺服器，和其他玩家一起玩，一律維持原版。
export function siteRate(game, kind) {
  const party = game?.standaloneParty;
  if (game?.pvp || game?.wbRun || (party && !party.fromPlaza)) return 1;
  return RATES[kind] ?? 1;
}
