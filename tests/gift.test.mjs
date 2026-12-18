import assert from "node:assert/strict";
import test from "node:test";
import { accountKey, applyGift, charactersKey, createGift, decodeGift, encodeGift, redeemedKey }
  from "../ro-survivors-frontend-2026-12-02/extensions/gift/gift.js";

function storage(entries = {}) {
  const data = new Map(Object.entries(entries).map(([key, value]) => [key, JSON.stringify(value)]));
  return {
    getItem: key => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value),
    removeItem: key => void data.delete(key), read: key => JSON.parse(data.get(key) ?? "null"),
  };
}
const people = [{ id: "a1", name: "勇者", look: {} }, { id: "b2", name: "Mage", look: {} }];
const full = { gear: [{ id: 1108, refine: 7, quality: 4 }], cards: { 4001: 2 }, materials: { 984: 5 }, kafra: 300 };

test("codes round trip, including whitespace added by chat apps", () => {
  const gift = createGift({ ...full, to: "勇者" });
  const code = encodeGift(gift);
  assert.deepEqual(decodeGift(code), gift);
  assert.deepEqual(decodeGift(` ${code.slice(0, 30)}\n${code.slice(30)} `), gift);
});

test("damaged, foreign and out-of-range gifts are refused", () => {
  const code = encodeGift(createGift(full));
  for (const bad of ["", "ROS1-abc", code.slice(0, -9), code + "!"]) assert.throws(() => decodeGift(bad));
  const forge = gift => "ROGIFT1-" + Buffer.from(JSON.stringify(gift)).toString("base64url");
  const base = { id: "abcdefgh12", gear: [], cards: {}, materials: {}, kafra: 1 };
  assert.ok(decodeGift(forge(base)));
  for (const patch of [{ kafra: -5 }, { kafra: 1.5 }, { cards: { x: 1 } }, { cards: { 4001: -1 } }, { kafra: 0 },
    { gear: [{ id: 1108, refine: 11, quality: 0 }] }, { gear: [{ id: 1108, refine: 0, quality: 9 }] }, { id: "<b>" }]) {
    assert.throws(() => decodeGift(forge({ ...base, ...patch })), undefined, JSON.stringify(patch));
  }
});

test("a gift adds to existing progress and binds gear to the chosen character", () => {
  const old = { uid: "old", itemId: 1101, cards: [] };
  const store = storage({ [charactersKey]: people, [accountKey]: { inventory: [old], cards: { 4001: 1 }, kafra: 50, materials: {}, unlocks: ["x"], dust: 9 } });
  applyGift(store, createGift(full), "b2");
  const account = store.read(accountKey);
  assert.deepEqual(account.inventory[0], old);
  const { uid, ...item } = account.inventory[1];
  assert.ok(uid.length > 8);
  assert.deepEqual(item, { itemId: 1108, cards: [], refine: 7, quality: 4, owner: "b2" });
  assert.deepEqual([account.cards, account.materials, account.kafra, account.unlocks, account.dust], [{ 4001: 3 }, { 984: 5 }, 350, ["x"], 9]);
});

test("gifts are single use and honour the named character", () => {
  const store = storage({ [charactersKey]: people });
  const gift = createGift({ ...full, to: "勇者" });
  assert.throws(() => applyGift(store, gift, "b2"), /只能給/);
  assert.throws(() => applyGift(store, gift, "nobody"), /找不到/);
  assert.equal(store.read(accountKey), null);
  applyGift(store, gift, "a1");
  assert.throws(() => applyGift(store, gift, "a1"), /已經領過/);
  assert.equal(store.read(accountKey).kafra, 300);
});

test("a failed write leaves the save untouched and the gift redeemable", () => {
  const before = { inventory: [], cards: {}, kafra: 10, materials: {}, unlocks: [] };
  const store = storage({ [charactersKey]: people, [accountKey]: before });
  const write = store.setItem;
  store.setItem = (key, value) => { if (key === redeemedKey) throw new Error("quota"); write(key, value); };
  const gift = createGift(full);
  assert.throws(() => applyGift(store, gift, "a1"), /空間不足/);
  assert.deepEqual(store.read(accountKey), before);
  store.setItem = write;
  applyGift(store, gift, "a1");
  assert.equal(store.read(accountKey).kafra, 310);
});
