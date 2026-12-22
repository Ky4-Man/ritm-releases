// Хранилище: всё лежит в памяти и в IndexedDB этого устройства (база arvo-web). Ничего не отправляется.
import { dec, isKnownCurrency } from './logic.js';

export const STORES = ['accounts', 'groups', 'categories', 'tx', 'budgets', 'goals', 'goalRates', 'debts', 'recurring', 'rates'];
const NAME = 'arvo-web', VERSION = 1;
export const db = { settings: {} };
STORES.forEach((s) => { db[s] = []; });

let idb = null, onExternal = () => {}, onBlocked = () => {};
const channel = 'BroadcastChannel' in self ? new BroadcastChannel('arvo-web') : null;
if (channel) channel.onmessage = () => load().then(() => onExternal());
export const listen = (ext, blocked) => { onExternal = ext; onBlocked = blocked; };

let last = 0;
/** Номер новой записи: растёт со временем и не повторяется в соседней вкладке. */
export function newId() { last = Math.max(last + 1, Date.now() * 1000 + Math.floor(Math.random() * 900)); return last; }

export function open() {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => { for (const s of [...STORES, 'kv']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onsuccess = () => { idb = r.result; idb.onversionchange = () => { idb.close(); onBlocked(); }; idb.onclose = () => { idb = null; }; ok(); };
    r.onerror = () => fail(r.error);
    r.onblocked = () => fail(new Error('blocked'));
  });
}
export async function load() {
  if (!idb) await open();
  await new Promise((ok, fail) => {
    const t = idb.transaction([...STORES, 'kv']), got = {};
    for (const s of [...STORES, 'kv']) t.objectStore(s).getAll().onsuccess = (e) => { got[s] = e.target.result; };
    t.oncomplete = () => { STORES.forEach((s) => { db[s] = got[s]; }); db.settings = got.kv.find((x) => x.id === 'settings') || {}; ok(); };
    t.onerror = () => fail(t.error);
  });
}
async function write(fn) {
  // iOS иногда закрывает базу у свёрнутого приложения — тогда открываем заново.
  if (!idb) await open();
  const run = () => new Promise((ok, fail) => {
    const t = idb.transaction([...STORES, 'kv'], 'readwrite');
    t.oncomplete = ok; t.onerror = () => fail(t.error); t.onabort = () => fail(t.error || new Error('abort'));
    fn(t);
  });
  try { await run(); } catch (e) { if (e && e.name === 'InvalidStateError') { idb = null; await open(); await run(); } else throw e; }
}
export const put = (s, value) => ({ s, value });
export const del = (s, id) => ({ s, id });

/** Все изменения — одним действием: или записались все, или ни одного. */
export async function commit(ops, settings) {
  ops = ops.filter(Boolean);
  const next = settings ? { ...db.settings, ...settings, id: 'settings' } : null;
  await write((t) => {
    for (const o of ops) { if (o.value) t.objectStore(o.s).put(o.value); else t.objectStore(o.s).delete(o.id); }
    if (next) t.objectStore('kv').put(next);
  });
  for (const o of ops) {
    const list = db[o.s], id = o.value ? o.value.id : o.id, i = list.findIndex((x) => x.id === id);
    if (o.value) { if (i >= 0) list[i] = o.value; else list.push(o.value); } else if (i >= 0) list.splice(i, 1);
  }
  if (next) db.settings = next;
  if (channel) channel.postMessage(1);
}
export async function replaceAll(data) {
  await write((t) => {
    for (const s of STORES) { const o = t.objectStore(s); o.clear(); (data[s] || []).forEach((x) => o.put(x)); }
    t.objectStore('kv').clear();
    if (data.settings) t.objectStore('kv').put({ ...data.settings, id: 'settings' });
  });
  await load();
  if (channel) channel.postMessage(1);
}

// ---------- резервная копия ----------
export function backup(now = Date.now()) {
  const data = { settings: { ...db.settings } };
  STORES.forEach((s) => { data[s] = db[s]; });
  return JSON.stringify({ app: 'arvo-web', format: 1, createdAt: now, data });
}
const isInt = Number.isSafeInteger, str = (v, n = 500) => (typeof v === 'string' ? v.slice(0, n) : null);
const ref = (v) => (isInt(v) ? v : null), one = (v, list, def) => (list.includes(v) ? v : def);
const rate = (v) => { const x = typeof v === 'string' ? dec(v) : null; return x !== null && x >= 0n ? v : null; };
const color = (v) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : '#8E8E93'), code = (v) => (typeof v === 'string' && isKnownCurrency(v) ? v : null);
const need = (o, ...keys) => (keys.every((k) => o[k] !== null && o[k] !== undefined) ? o : null);
const KINDS = ['BETWEEN_ACCOUNTS', 'SAVINGS_DEPOSIT', 'SAVINGS_WITHDRAW', 'DEBT_LEND', 'DEBT_RETURNED', 'DEBT_BORROW', 'DEBT_REPAY'];
const pos = (v) => (isInt(v) && v >= 0 ? v : null);
/** Проверка каждой записи копии: чужой или испорченный файл не должен сломать приложение. */
const CLEAN = {
  accounts: (x) => need({ id: ref(x.id), name: str(x.name, 80), currency: code(x.currency), initialBalance: isInt(x.initialBalance) ? x.initialBalance : 0, type: one(x.type, ['CASH', 'CARD', 'SAVINGS'], 'CARD'), sortOrder: ref(x.sortOrder) ?? 0, archived: !!x.archived }, 'id', 'name', 'currency'),
  groups: (x) => need({ id: ref(x.id), name: str(x.name, 80), key: str(x.key, 40), icon: str(x.icon, 40) || 'ellipsis', color: color(x.color), kind: one(x.kind, ['EXPENSE', 'INCOME'], 'EXPENSE'), sortOrder: ref(x.sortOrder) ?? 0 }, 'id'),
  categories: (x) => need({ id: ref(x.id), groupId: ref(x.groupId), name: str(x.name, 80), key: str(x.key, 40), icon: str(x.icon, 40) || 'ellipsis', sortOrder: ref(x.sortOrder) ?? 0 }, 'id', 'groupId'),
  tx: (x) => need({ id: ref(x.id), type: one(x.type, ['EXPENSE', 'INCOME', 'TRANSFER'], null), amount: isInt(x.amount) && x.amount > 0 ? x.amount : null, currency: code(x.currency), amountBase: pos(x.amountBase), occurredAt: pos(x.occurredAt), accountId: ref(x.accountId), toAccountId: ref(x.toAccountId), categoryId: ref(x.categoryId), note: str(x.note), parentId: ref(x.parentId), savingsGoalId: ref(x.savingsGoalId), debtId: ref(x.debtId), transferKind: one(x.transferKind, KINDS, null), accountAmount: pos(x.accountAmount), toAmount: pos(x.toAmount), createdAt: pos(x.createdAt) ?? 0 }, 'id', 'type', 'amount', 'currency', 'amountBase', 'occurredAt'),
  budgets: (x) => need({ id: ref(x.id), groupId: ref(x.groupId), categoryId: ref(x.categoryId), month: ref(x.month), limit: pos(x.limit) }, 'id', 'month', 'limit'),
  goals: (x) => need({ id: ref(x.id), name: str(x.name, 80), target: pos(x.target), currency: code(x.currency), deadlineDay: ref(x.deadlineDay), place: str(x.place, 80), accrual: one(x.accrual, ['DAILY', 'MONTHLY', 'END_OF_TERM'], 'MONTHLY'), taxPercent: rate(x.taxPercent), monthlyContribution: pos(x.monthlyContribution) ?? 0, initialBalance: pos(x.initialBalance) ?? 0, paused: !!x.paused, startDay: ref(x.startDay) }, 'id', 'name', 'target', 'currency', 'startDay'),
  goalRates: (x) => need({ id: ref(x.id), goalId: ref(x.goalId), fromDay: ref(x.fromDay), percent: rate(x.percent) }, 'id', 'goalId', 'fromDay', 'percent'),
  debts: (x) => need({ id: ref(x.id), direction: one(x.direction, ['LENT', 'BORROWED'], null), person: str(x.person, 80), amount: pos(x.amount), currency: code(x.currency), startDay: ref(x.startDay), dueDay: ref(x.dueDay), ratePercent: rate(x.ratePercent) ?? '0', interestType: one(x.interestType, ['NONE', 'SIMPLE', 'MONTHLY', 'FIXED'], 'NONE'), fixedInterest: pos(x.fixedInterest) ?? 0, note: str(x.note) }, 'id', 'direction', 'person', 'amount', 'currency', 'startDay'),
  recurring: (x) => need({ id: ref(x.id), name: str(x.name, 80), amount: pos(x.amount), currency: code(x.currency), categoryId: ref(x.categoryId), dayOfMonth: isInt(x.dayOfMonth) && x.dayOfMonth >= 1 && x.dayOfMonth <= 31 ? x.dayOfMonth : null, active: !!x.active, lastRecordedMonth: ref(x.lastRecordedMonth) }, 'id', 'name', 'amount', 'currency', 'dayOfMonth'),
  rates: (x) => need({ id: str(x.id, 40), currency: code(x.currency), day: ref(x.day), rate: rate(x.rate), manual: !!x.manual }, 'id', 'currency', 'day', 'rate'),
};
/** Последние скачанные курсы: без них счета в другой валюте выпали бы из суммы до выхода в интернет. */
function cleanLatest(l, base) {
  if (!l || l.base !== base || !isInt(l.day) || !l.rates || typeof l.rates !== 'object') return null;
  const rates = {};
  for (const [c, v] of Object.entries(l.rates)) if (code(c) && c !== base && rate(v) && dec(v) > 0n) rates[c] = v;
  return { base, day: l.day, rates };
}
/** Разобрать файл копии; ошибка — это не копия Arvo или она испорчена. */
export function parseBackup(text) {
  let j;
  try { j = JSON.parse(text); } catch { throw new Error('not'); }
  if (!j || j.app !== 'arvo-web' || !j.data) throw new Error('not');
  if (j.format !== 1) throw new Error('newer');
  const out = {};
  for (const s of STORES) {
    if (!Array.isArray(j.data[s])) throw new Error('broken');
    out[s] = j.data[s].map((x) => { const y = x && typeof x === 'object' ? CLEAN[s](x) : null; if (!y) throw new Error('broken'); return y; });
  }
  const s = j.data.settings || {};
  if (!code(s.baseCurrency) || !out.accounts.length || !out.groups.length) throw new Error('broken');
  // Запись не может ссылаться на то, чего в копии нет.
  const has = (list) => { const ids = new Set(out[list].map((x) => x.id)); return (v) => (ids.has(v) ? v : null); };
  const acc = has('accounts'), grp = has('groups');
  if (out.categories.some((c) => grp(c.groupId) === null)) throw new Error('broken');
  const cat = has('categories'), goal = has('goals'), debt = has('debts');
  out.tx.forEach((t) => { t.accountId = acc(t.accountId); t.toAccountId = acc(t.toAccountId); t.categoryId = cat(t.categoryId); t.savingsGoalId = goal(t.savingsGoalId); t.debtId = debt(t.debtId); });
  out.recurring.forEach((r) => { r.categoryId = cat(r.categoryId); });
  out.goalRates = out.goalRates.filter((r) => goal(r.goalId) !== null);
  out.settings = {
    id: 'settings', ready: true, baseCurrency: s.baseCurrency, monthlyIncome: pos(s.monthlyIncome) ?? 0, defaultAccountId: acc(s.defaultAccountId), theme: one(s.theme, ['system', 'light', 'dark'], 'system'),
    lang: str(s.lang, 5), hideAmounts: !!s.hideAmounts, showDaily: s.showDaily !== false, lastBackup: pos(s.lastBackup) ?? 0, lastRates: 0, latest: cleanLatest(s.latest, s.baseCurrency),
  };
  return out;
}
