// What the player carries. Campaign: one bag for every level, kept in the save. Freeplay: an empty bag per level, never saved. No level hands out starting items.
import { loadItems, loadTorch, loadUsed, storeItems, storeTorch, storeUsed, type Bag } from "../saving/save";

export const ITEM_NAMES: Record<string, string> = { almond: "Almond Water", food: "Royal Ration", flash: "Flash Device", battery: "Battery Pack", bandage: "Bandages", lockpick: "Lockpick", bottle: "Empty Bottle" };
const KEYS: Record<string, string> = { almond: "1", food: "2", flash: "3", battery: "4", bandage: "5", bottle: "6", lockpick: "E" };
const real = (k: string | symbol) => (k === "ration" ? "food" : k) as string;

let campaign = true;
export const setCarrying = (on: boolean) => { campaign = on; };

let kept = 1;
export const loadCharge = () => (kept = campaign ? loadTorch() : 1);
export function keepCharge(charge: number) {
  const v = Math.round(charge * 200) / 200;
  if (campaign && v !== kept) storeTorch((kept = v));
}

export function bag(): Bag {
  const keep = campaign;
  return new Proxy<Bag>(keep ? loadItems() : {}, {
    get: (t, k) => Reflect.get(t, real(k)),
    set: (t, k, v) => { t[real(k)] = v; if (keep) storeItems(t); return true; },
    deleteProperty: (t, k) => { delete t[real(k)]; if (keep) storeItems(t); return true; },
  });
}

export const hudItems = (b: Bag) => Object.keys(KEYS).filter((id) => b[id] > 0).map((id) => ({ id, name: `${KEYS[id]} ${ITEM_NAMES[id]}`, n: b[id] }));

export const full = (b: Bag) => Object.values(b).reduce((a, n) => a + (n || 0), 0) >= 6;

export function takenFrom(world: number): Set<string> {
  const keep = campaign, key = "taken:" + world, old = keep ? loadUsed(key) : null;
  const set = new Set<string>(Array.isArray(old) ? old : []);
  if (keep) {
    set.add = (v) => { Set.prototype.add.call(set, v); storeUsed(key, [...set]); return set; };
    set.delete = (v) => { const had = Set.prototype.delete.call(set, v); storeUsed(key, [...set]); return had; };
  }
  return set;
}
export function stockOf(world: number, name: string): Map<string, number> {
  const keep = campaign, key = name + ":" + world, old = keep ? loadUsed(key) : null;
  const map = new Map<string, number>(Array.isArray(old) ? old : []);
  if (keep) map.set = (k, v) => { Map.prototype.set.call(map, k, v); storeUsed(key, [...map]); return map; };
  return map;
}
