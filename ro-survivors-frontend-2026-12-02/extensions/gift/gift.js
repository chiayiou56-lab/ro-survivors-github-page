// 禮包格式與入帳規則。遊戲的兌換視窗和本機 GM 工具共用這一份，兩邊不會不一致。
// 禮包碼沒有簽章：存檔本來就在玩家自己的瀏覽器裡，這裡只擋格式錯誤與同一瀏覽器重複領取。
import { jobLevelCap } from "../../standalone-awakening.js";
import { hasGlastAdvancement } from "../../standalone-glast-heim-story.js";

export const charactersKey = "ro-survivors.characters.v1";
export const accountKey = "ro-survivors.account.v1";
export const redeemedKey = "ro-gift.redeemed.v1";
export const playingLock = "ro-survivors-playing";
export const maxRefine = 10;
export const maxQuality = 5;
export const maxCount = 9999;
export const maxKafra = 10_000_000;
export const maxGear = 50;
export const maxJob = 100;
// 含 Job 等級的禮包用 2。還在用舊版快取的遊戲會直接拒絕，不會領了卻漏掉等級。
const prefixOf = gift => gift.job === undefined ? "ROGIFT1-" : "ROGIFT2-";

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isInt = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const isId = key => /^[1-9]\d{0,9}$/.test(key);
const isCounts = value => isRecord(value) && Object.entries(value).every(([id, n]) => isId(id) && isInt(n, 1, maxCount));
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), byte => byte.toString(36).padStart(2, "0")).join("");

// 和遊戲相同的 Job 上限：一轉、二轉 50，進階二轉與覺醒後的忍者、神槍手 100。
export const jobCap = character => hasGlastAdvancement(character) ? maxJob : jobLevelCap(character, 50);

// gear: [{id, refine, quality}]，cards / materials: {物品編號: 數量}，to: 選填的角色名稱，job: 選填，把 Job 等級提升到這一級
const hasItems = gift => gift.gear.length > 0 || Object.keys(gift.cards).length > 0 || Object.keys(gift.materials).length > 0 || gift.kafra > 0;

export function checkGift(gift) {
  const ok = isRecord(gift) && typeof gift.id === "string" && /^[a-z0-9]{8,40}$/.test(gift.id)
    && (gift.to === undefined || typeof gift.to === "string" && gift.to.length >= 1 && gift.to.length <= 16)
    && Array.isArray(gift.gear) && gift.gear.length <= maxGear
    && gift.gear.every(item => isRecord(item) && isInt(item.id, 1, 1e9) && isInt(item.refine, 0, maxRefine) && isInt(item.quality, 0, maxQuality))
    && isCounts(gift.cards) && isCounts(gift.materials) && isInt(gift.kafra, 0, maxKafra)
    && (gift.job === undefined || isInt(gift.job, 2, maxJob));
  if (!ok) throw new Error("禮包內容不正確");
  if (!hasItems(gift) && gift.job === undefined) {
    throw new Error("禮包是空的");
  }
  return gift;
}

export function createGift({to, gear = [], cards = {}, materials = {}, kafra = 0, job}) {
  return checkGift({id: newId(), ...(to ? {to} : {}), gear, cards, materials, kafra, ...(job === undefined ? {} : {job})});
}

export function encodeGift(gift) {
  const bytes = new TextEncoder().encode(JSON.stringify(checkGift(gift)));
  return prefixOf(gift) + btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function decodeGift(text) {
  // 聊天軟體可能在長碼中間插入換行或空白。
  const code = text.replace(/\s+/g, "");
  const prefix = /^ROGIFT[12]-/.exec(code)?.[0];
  if (!prefix || code.length > 20000) throw new Error("這不是禮包碼，請確認有完整複製");
  let gift;
  try {
    const data = atob(code.slice(prefix.length).replaceAll("-", "+").replaceAll("_", "/"));
    gift = JSON.parse(new TextDecoder("utf-8", {fatal: true}).decode(Uint8Array.from(data, char => char.charCodeAt(0))));
  } catch {
    throw new Error("禮包碼不完整，請重新複製");
  }
  checkGift(gift);
  if (prefix !== prefixOf(gift)) throw new Error("禮包內容不正確");
  return gift;
}

// 卡片和其他物品在遊戲素材清單裡是兩張表。
export const isKnownGift = (gift, { items, cards }) => Object.keys(gift.cards).every(id => Object.hasOwn(cards, id))
  && [...gift.gear.map(item => item.id), ...Object.keys(gift.materials)].every(id => Object.hasOwn(items, id));

function readJson(storage, key, fallback) {
  const text = storage.getItem(key);
  return text === null ? fallback : JSON.parse(text);
}

export function readCharacters(storage) {
  const list = readJson(storage, charactersKey, []);
  return Array.isArray(list) ? list.filter(character => character?.id && character.look) : [];
}

// 一次寫入帳號與角色資料，回傳領取後的角色。任何一步失敗都還原，不會只領到一半，也不會沒領到卻被記成已領。
export function applyGift(storage, gift, characterId) {
  checkGift(gift);
  const characters = readJson(storage, charactersKey, []);
  const character = readCharacters(storage).find(entry => entry.id === characterId);
  if (!character) throw new Error("找不到這個角色");
  if (gift.to && gift.to !== character.name) throw new Error(`這份禮包只能給「${gift.to}」`);
  const redeemed = readJson(storage, redeemedKey, []);
  if (redeemed.includes(gift.id)) throw new Error("這份禮包已經領過了");
  // 只升不降：降級會讓遊戲收回已經點好的技能。
  const jobLevel = Math.min(gift.job ?? 0, jobCap(character)), raised = jobLevel > (character.jobLevel ?? 1);
  if (!raised && !hasItems(gift)) throw new Error(`「${character.name}」目前是 Job ${character.jobLevel ?? 1}，這份禮包不會再提升，所以沒有領取`);
  const updated = raised ? {...character, jobLevel, jobExp: 0} : character;

  const account = readJson(storage, accountKey, null) ?? {inventory: [], cards: {}, kafra: 0, materials: {}, unlocks: []};
  account.inventory ??= [];
  account.cards ??= {};
  account.materials ??= {};
  // 不寫 tier 和 affixes：遊戲載入時會依品質與職業補上詞綴，並調整卡片洞數。
  for (const {id, refine, quality} of gift.gear) {
    account.inventory.push({uid: "gm" + newId(), itemId: id, cards: [], refine, quality, owner: character.id});
  }
  for (const [target, added] of [[account.cards, gift.cards], [account.materials, gift.materials]]) {
    for (const [id, count] of Object.entries(added)) target[id] = (target[id] ?? 0) + count;
  }
  account.kafra = (account.kafra ?? 0) + gift.kafra;

  const before = [accountKey, charactersKey].map(key => [key, storage.getItem(key)]);
  try {
    storage.setItem(accountKey, JSON.stringify(account));
    if (raised) storage.setItem(charactersKey, JSON.stringify(characters.map(entry => entry?.id === characterId ? updated : entry)));
    storage.setItem(redeemedKey, JSON.stringify([...redeemed, gift.id].slice(-2000)));
  } catch (error) {
    for (const [key, text] of before) {
      if (text === null) storage.removeItem(key);
      else storage.setItem(key, text);
    }
    throw new Error("瀏覽器空間不足，沒有發送", {cause: error});
  }
  return updated;
}

// 遊戲開著時記憶體裡有自己的一份背包，從別的分頁寫入可能被蓋掉。
export async function openGames() {
  if (!navigator.locks) return 0;
  const {held} = await navigator.locks.query();
  return held.filter(lock => lock.name === playingLock).length;
}
