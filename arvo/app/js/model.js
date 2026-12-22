// Действия с данными: записать, изменить, удалить, посчитать для экранов.
import * as L from './logic.js';
import { db, commit, put, del, newId } from './store.js';
import { t, lang } from './i18n.js';

export const today = () => L.dayOf(Date.now());
export const base = () => db.settings.baseCurrency || 'USD';
export const money = (v, c = base(), o) => L.formatMoney(v, c, lang, o);
export const short = (v, c = base(), o) => L.formatShort(v, c, lang, o);
export const byId = (store, id) => (id == null ? null : db[store].find((x) => x.id === id) || null);
const order = (a, b) => a.sortOrder - b.sortOrder || a.id - b.id;

// ---------- группы и подкатегории ----------
export const GROUPS = [
  ['food', 'utensils', '#E8833A', 'EXPENSE', [['groceries', 'shopping-cart'], ['cafe', 'coffee'], ['restaurants', 'utensils-crossed'], ['delivery', 'bike']]],
  ['home', 'house', '#5E5CE6', 'EXPENSE', [['rent', 'key'], ['utilities', 'zap'], ['phone', 'smartphone'], ['subscriptions', 'repeat']]],
  ['transport', 'car', '#2E86AB', 'EXPENSE', [['taxi', 'car-taxi-front'], ['fuel', 'fuel'], ['public', 'bus'], ['car_repair', 'wrench']]],
  ['health', 'heart-pulse', '#D94F70', 'EXPENSE', [['pharmacy', 'pill'], ['doctors', 'stethoscope'], ['sport', 'dumbbell']]],
  ['leisure', 'tree-palm', '#2F9E55', 'EXPENSE', [['entertainment', 'ticket'], ['travel', 'plane'], ['hobby', 'palette']]],
  ['shopping', 'shopping-bag', '#5B7DB1', 'EXPENSE', [['clothes', 'shirt'], ['electronics', 'laptop'], ['household', 'sofa'], ['gifts', 'gift']]],
  ['habits', 'wine', '#9B4F96', 'EXPENSE', [['alcohol', 'wine'], ['tobacco', 'cigarette']]],
  ['other', 'ellipsis', '#8E8E93', 'EXPENSE', [['other', 'ellipsis'], ['credit_interest', 'percent'], ['debt_write_off', 'hand-coins']]],
  ['salary', 'briefcase', '#1E7A3F', 'INCOME', [['salary', 'briefcase']]],
  ['side', 'hand-coins', '#3A9FA0', 'INCOME', [['side', 'hand-coins']]],
  ['interest', 'percent', '#5E5CE6', 'INCOME', [['savings_interest', 'piggy-bank'], ['loan_interest', 'hand-coins']]],
  ['gifts_in', 'gift', '#D94F70', 'INCOME', [['gifts_in', 'gift']]],
  ['other_in', 'ellipsis', '#8E8E93', 'INCOME', [['other_in', 'ellipsis']]],
];
const GROUP_NAMES = { food: 'grp_food', home: 'grp_home', transport: 'grp_transport', health: 'grp_health', leisure: 'grp_leisure', shopping: 'grp_shopping', habits: 'grp_habits', other: 'grp_other', salary: 'grp_salary', side: 'grp_side', interest: 'grp_interest', gifts_in: 'grp_gifts_in', other_in: 'grp_other' };
const CAT_NAMES = {
  groceries: 'sub_groceries', cafe: 'sub_cafe', restaurants: 'sub_restaurants', delivery: 'sub_delivery', rent: 'sub_rent', utilities: 'sub_utilities', phone: 'sub_phone', subscriptions: 'sub_subscriptions', taxi: 'sub_taxi', fuel: 'sub_fuel', public: 'sub_public', car_repair: 'sub_car_repair',
  pharmacy: 'sub_pharmacy', doctors: 'sub_doctors', sport: 'sub_sport', entertainment: 'sub_entertainment', travel: 'sub_travel', hobby: 'sub_hobby', clothes: 'sub_clothes', electronics: 'sub_electronics', household: 'sub_household', gifts: 'sub_gifts', alcohol: 'sub_alcohol', tobacco: 'sub_tobacco',
  other: 'grp_other', credit_interest: 'sub_credit_interest', debt_write_off: 'sub_debt_write_off', salary: 'grp_salary', side: 'grp_side', savings_interest: 'sub_savings_interest', loan_interest: 'sub_loan_interest', gifts_in: 'grp_gifts_in', other_in: 'grp_other',
};
export const SYSTEM = new Set(['credit_interest', 'debt_write_off', 'savings_interest', 'loan_interest']);
/** Своё название, а у стандартной — перевод на язык экрана. */
export const groupName = (g) => (g ? g.name || t(GROUP_NAMES[g.key] || 'no_category') : t('no_category'));
export function catName(c) {
  if (!c) return t('no_category');
  if (c.key === 'general') return groupName(byId('groups', c.groupId));
  return c.name || t(CAT_NAMES[c.key] || 'no_category');
}
export function defaultCatalog() {
  const ops = [];
  GROUPS.forEach(([key, icon, color, kind, subs], i) => {
    const g = { id: newId(), name: null, key, icon, color, kind, sortOrder: i };
    ops.push(put('groups', g), put('categories', { id: newId(), groupId: g.id, name: null, key: 'general', icon, sortOrder: -1 }));
    subs.forEach(([k, ic], j) => ops.push(put('categories', { id: newId(), groupId: g.id, name: null, key: k, icon: ic, sortOrder: j })));
  });
  return ops;
}
export const groups = (kind) => db.groups.filter((g) => g.kind === kind).sort(order);
/** Подкатегории для выбора: без «общей» и без «Списанных долгов». */
export const cats = (groupId, all) => db.categories.filter((c) => c.groupId === groupId && c.key !== 'general' && (all || c.key !== 'debt_write_off')).sort(order);
export const general = (groupId) => db.categories.find((c) => c.groupId === groupId && c.key === 'general') || null;
export const catByKey = (key) => db.categories.find((c) => c.key === key) || null;
export const accounts = () => db.accounts.filter((a) => !a.archived).sort(order);
export const defaultAccount = () => accounts().find((a) => a.id === db.settings.defaultAccountId) || accounts()[0] || null;
export function lastCategory(groupId) {
  const ids = new Set(cats(groupId).map((c) => c.id));
  let hit = null;
  for (const x of db.tx) if (ids.has(x.categoryId) && x.savingsGoalId == null && x.debtId == null && (!hit || x.occurredAt > hit.occurredAt)) hit = x;
  return hit ? hit.categoryId : cats(groupId)[0]?.id ?? null;
}

// ---------- курсы ----------
export function rateTable() {
  const l = db.settings.latest, extra = [];
  if (l && l.base === base()) for (const [currency, rate] of Object.entries(l.rates)) if (!db.rates.some((r) => r.currency === currency)) extra.push({ currency, day: l.day, rate });
  return new L.RateTable(base(), [...db.rates, ...extra]);
}
function usedCurrencies() {
  const s = new Set();
  for (const k of ['accounts', 'tx', 'goals', 'debts', 'recurring', 'rates']) for (const x of db[k]) s.add(x.currency);
  s.delete(base());
  return s;
}
let running = null;
/** Скачать курсы: свежие на сегодня; вписанный вручную на сегодня не трогаем. */
export function refreshRates(force) {
  if (running) return running;
  if (!force && Date.now() - (db.settings.lastRates || 0) < 6 * 3600e3) return Promise.resolve(false);
  running = fetchRates().catch(() => false).finally(() => { running = null; });
  return running;
}
async function getJson(url) {
  const c = new AbortController(), tm = setTimeout(() => c.abort(), 12000);
  try { const r = await fetch(url, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(tm); }
}
async function fetchRates() {
  const b = base(), day = today();
  const rates = L.parseRates(await getJson(`https://open.er-api.com/v6/latest/${b}`), b);
  if (!Object.keys(rates).length || b !== base()) return false;
  const used = usedCurrencies();
  if ([...used].some(L.isCrypto) || !db.settings.latest) {
    try { Object.assign(rates, L.parseCoins(await getJson(`https://api.coingecko.com/api/v3/simple/price?ids=${Object.values(L.COINS).join(',')}&vs_currencies=usd`), b === 'USD' ? '1' : rates.USD)); } catch { /* монеты подождут следующего раза */ }
  }
  const old = db.settings.latest?.base === b ? db.settings.latest.rates : {};
  const ops = Object.entries(rates).filter(([c]) => used.has(c) && !db.rates.some((r) => r.currency === c && r.day === day && r.manual)).map(([currency, rate]) => put('rates', { id: `${currency}|${day}`, currency, day, rate, manual: false }));
  await commit(ops, { lastRates: Date.now(), latest: { base: b, day, rates: { ...old, ...rates } } });
  return true;
}
export class NoRate extends Error { constructor(currency) { super('no rate'); this.currency = currency; } }
/** Курс нужен, а его нет: пробуем скачать, иначе — ошибка с названием валюты. */
export async function ensureRates(...codes) {
  const lack = () => codes.find((c) => c && !rateTable().has(c));
  if (lack()) await refreshRates(true);
  const c = lack();
  if (c) throw new NoRate(c);
}
export const manualRate = (currency, day, rate) => put('rates', { id: `${currency}|${day}`, currency, day, rate, manual: true });

// ---------- записи ----------
/** Собрать запись: сумма в основной валюте и в валюте счёта — по курсу на дату. */
export async function buildTx(x) {
  const day = L.dayOf(x.occurredAt), from = byId('accounts', x.accountId), to = byId('accounts', x.toAccountId);
  await ensureRates(x.currency, from?.currency, to?.currency);
  const table = rateTable(), into = (a, given) => (!a || a.currency === x.currency ? null : given ?? table.convert(x.amount, x.currency, a.currency, day));
  return {
    id: newId(), categoryId: null, note: null, parentId: null, savingsGoalId: null, debtId: null, transferKind: null, createdAt: Date.now(), ...x,
    accountId: x.accountId ?? null, toAccountId: x.toAccountId ?? null, amountBase: table.toBase(x.amount, x.currency, day), accountAmount: into(from, x.accountAmount), toAmount: into(to, x.toAmount),
  };
}
export async function addTx(x) { const tx = await buildTx(x); await commit([put('tx', tx)]); return tx; }
/** Правка: пересчёт только если менялись сумма, валюта, счёт или день — иначе старые суммы остаются как были. */
export async function editTx(old, x) {
  const same = old.amount === x.amount && old.currency === x.currency && old.accountId === x.accountId && old.toAccountId === (x.toAccountId ?? null) && L.dayOf(old.occurredAt) === L.dayOf(x.occurredAt) && (x.toAmount === undefined || x.toAmount === old.toAmount);
  const tx = same ? { ...old, ...x, toAmount: old.toAmount } : await buildTx({ ...old, accountAmount: undefined, toAmount: undefined, ...x });
  await commit([put('tx', tx)]);
  return tx;
}
/** Удалить (с частями разделённой траты). Возвращает удалённое — для «Отменить». */
export async function removeTx(id) { const l = L.deletionSet(id, db.tx); await commit(l.map((x) => del('tx', x.id))); return l; }
export const restoreTx = (l) => commit(l.map((x) => put('tx', x)));
export async function splitTx(tx, move, categoryId) {
  const r = L.split(tx, move, categoryId, newId());
  await commit([put('tx', r.original), r.part && put('tx', r.part)]);
  return () => commit([put('tx', tx), r.part && del('tx', r.part.id)]);
}
/** Запись со всем, что нужно экрану. */
export function rich(x) {
  const c = byId('categories', x.categoryId), g = c ? byId('groups', c.groupId) : null;
  return { ...x, day: L.dayOf(x.occurredAt), cat: c, group: g, categoryKey: c?.key ?? null, groupId: g?.id ?? null, tx: x };
}
export function richAll() {
  const c = new Map(db.categories.map((x) => [x.id, x])), g = new Map(db.groups.map((x) => [x.id, x]));
  return db.tx.map((x) => { const cat = c.get(x.categoryId) || null, group = cat ? g.get(cat.groupId) || null : null; return { ...x, day: L.dayOf(x.occurredAt), cat, group, categoryKey: cat?.key ?? null, groupId: group?.id ?? null, tx: x }; })
    .sort((a, b) => b.occurredAt - a.occurredAt || b.id - a.id);
}
const KIND_TITLES = { SAVINGS_DEPOSIT: 'sav_deposit', SAVINGS_WITHDRAW: 'sav_withdraw', DEBT_LEND: 'debt_i_lent', DEBT_RETURNED: 'debt_got_back', DEBT_BORROW: 'debt_i_borrowed', DEBT_REPAY: 'debt_paid_back' };
export function describe(r) {
  const acc = (id) => byId('accounts', id)?.name;
  if (r.type === 'TRANSFER') {
    const between = r.transferKind === 'BETWEEN_ACCOUNTS';
    const what = byId('goals', r.savingsGoalId)?.name || byId('debts', r.debtId)?.person;
    return { title: between ? t('ex_transfer') : t(KIND_TITLES[r.transferKind] || 'ex_transfer'), sub: between ? `${acc(r.accountId) || '—'} → ${acc(r.toAccountId) || '—'}` : [what, acc(r.accountId)].filter(Boolean).join(' · '), icon: r.savingsGoalId ? 'piggy-bank' : r.debtId ? 'handshake' : 'arrow-left-right', color: '#8E8E93', sign: 0 };
  }
  const isGeneral = r.categoryKey === 'general';
  return { title: r.note || catName(r.cat), sub: [r.note ? catName(r.cat) : isGeneral ? null : groupName(r.group), accounts().length > 1 ? acc(r.accountId) : null, r.parentId ? t('split_part') : null].filter(Boolean).join(' · '), icon: r.cat?.icon || 'ellipsis', color: r.group?.color || '#8E8E93', sign: r.type === 'INCOME' ? 1 : -1 };
}

// ---------- сводка ----------
export function firstDow() {
  try { const l = new Intl.Locale(navigator.language); const w = l.getWeekInfo ? l.getWeekInfo() : l.weekInfo; return w ? (w.firstDay + 6) % 7 : 0; } catch { return 0; }
}
export const goalTxs = (id) => db.tx.filter((x) => x.savingsGoalId === id);
export const debtTxs = (id) => db.tx.filter((x) => x.debtId === id);
export const goalSaved = (g) => L.goalBalance(g, goalTxs(g.id).filter((x) => L.dayOf(x.occurredAt) <= today()));
export const goalRates = (id) => db.goalRates.filter((r) => r.goalId === id);
export const debtState = (d) => L.debtStatus(d, debtTxs(d.id).filter((x) => L.dayOf(x.occurredAt) <= today()), catByKey('debt_write_off')?.id, today());
export function overview() {
  const now = today(), table = rateTable(), rows = richAll().filter((r) => r.day <= now), month = rows.filter((r) => r.day >= L.monthStart(now));
  const stats = L.monthStats(month, now), sum = L.spendSummary(rows, now, firstDow());
  const bal = L.balances(db.accounts, db.tx, now + 1);
  const cards = accounts().map((a) => ({ account: a, balance: bal[a.id], inBase: table.toBase(bal[a.id], a.currency, now) }));
  const goals = db.goals.map((g) => ({ g, saved: goalSaved(g) }));
  const saved = goals.reduce((s, { g, saved: v }) => s + (v > 0 ? table.toBase(v, g.currency, now) || 0 : 0), 0);
  const plan = goals.filter(({ g, saved: v }) => !g.paused && v < g.target).reduce((s, { g }) => s + (table.toBase(g.monthlyContribution, g.currency, now) || 0), 0);
  const mandatory = db.recurring.filter((r) => r.active && L.recurringDue(r, now) > now).reduce((s, r) => s + (table.toBase(r.amount, r.currency, now) || 0), 0);
  const estimate = db.settings.monthlyIncome || 0;
  const can = estimate || stats.income ? L.spendable({ incomeEstimate: estimate, incomeActual: stats.income, incomeExtra: stats.extra, mandatory, savingsPlan: plan, savingsNet: stats.savingsNet, spentMonth: stats.spentSpendable, spentToday: stats.spentToday, lent: stats.lent, returned: stats.returned, repaid: stats.repaid, days: L.daysLeftInMonth(now) }) : null;
  return { now, rows, stats, sum, cards, total: cards.reduce((s, c) => s + (c.inBase || 0), 0), saved, can, budgets: L.budgetsFor(db.budgets, L.monthKey(now)) };
}
/** Лимит (0 — убрать). Перед первой правкой месяца прежние лимиты копируются в него. */
export function setLimit(groupId, categoryId, limit) {
  const month = L.monthKey(today());
  let list = db.budgets.filter((b) => b.month === month);
  const ops = [];
  if (!list.length) { list = L.budgetsFor(db.budgets, month).list.map((b) => ({ ...b, id: newId(), month })); ops.push(...list.map((b) => put('budgets', b))); }
  const hit = list.find((b) => (b.groupId ?? null) === groupId && (b.categoryId ?? null) === categoryId);
  ops.push(put('budgets', { ...(hit || { id: newId(), groupId, categoryId, month }), limit }));
  return commit(ops);
}

// ---------- долги ----------
export async function debtTx(event, debt, amount, accountId, day) {
  if (!(amount > 0)) return null;
  const r = L.DEBT_RULES[event];
  return buildTx({ type: r.type, transferKind: r.transferKind, amount, currency: debt.currency, occurredAt: L.momentFor(day), accountId: event === 'WRITTEN_OFF' ? null : accountId, categoryId: r.key ? catByKey(r.key)?.id ?? null : null, debtId: debt.id, note: debt.person });
}
export async function payDebt(debt, amount, accountId, day, onlyInterest) {
  const lent = debt.direction === 'LENT', a = onlyInterest ? { interest: amount, principal: 0 } : L.allocate(amount, debtState(debt));
  const l = [await debtTx(lent ? 'INTEREST_RECEIVED' : 'INTEREST_PAID', debt, a.interest, accountId, day), await debtTx(lent ? 'RETURNED_TO_ME' : 'REPAID_MINE', debt, a.principal, accountId, day)].filter(Boolean);
  await commit(l.map((x) => put('tx', x)));
}

// ---------- смена основной валюты ----------
export async function changeBase(next) {
  const old = base();
  if (next === old) return;
  await ensureRates(next, ...usedCurrencies());
  const table = rateTable(), now = today(), conv = (v, day) => table.convert(v, old, next, day);
  const all = [...db.rates];
  if (!all.length) all.push({ currency: next, day: now, rate: L.decStr(table.rateFor(next, now)) });
  for (const c of [next, ...usedCurrencies()]) if (!all.some((r) => r.currency === c)) all.push({ currency: c, day: now, rate: L.decStr(table.rateFor(c, now)) });
  const rates = L.rebaseRates(all, old, next).map((r) => ({ ...r, id: `${r.currency}|${r.day}`, manual: false }));
  await commit([
    ...db.rates.map((r) => del('rates', r.id)), ...rates.map((r) => put('rates', r)),
    ...db.tx.map((x) => put('tx', { ...x, amountBase: x.currency === next ? x.amount : conv(x.amountBase, L.dayOf(x.occurredAt)) })),
    ...db.budgets.map((b) => put('budgets', { ...b, limit: conv(b.limit, now) })),
  ], { baseCurrency: next, monthlyIncome: conv(db.settings.monthlyIncome || 0, now), latest: null, lastRates: 0 });
  refreshRates(true);
}

// ---------- удаление счёта, группы, подкатегории ----------
export function removeAccount(a) {
  const used = db.tx.some((x) => x.accountId === a.id || x.toAccountId === a.id);
  return commit([used ? put('accounts', { ...a, archived: true }) : del('accounts', a.id)]);
}
export function removeCategories(list, target) {
  const ids = new Set(list.map((c) => c.id));
  return [...db.tx.filter((x) => ids.has(x.categoryId)).map((x) => put('tx', { ...x, categoryId: target.id })), ...db.recurring.filter((r) => ids.has(r.categoryId)).map((r) => put('recurring', { ...r, categoryId: target.id })),
    ...db.budgets.filter((b) => ids.has(b.categoryId)).map((b) => del('budgets', b.id)), ...list.map((c) => del('categories', c.id))];
}
export const groupCount = (g) => { const ids = new Set(db.categories.filter((c) => c.groupId === g.id).map((c) => c.id)); return db.tx.filter((x) => ids.has(x.categoryId)).length; };
export const isSystemGroup = (g) => db.categories.some((c) => c.groupId === g.id && SYSTEM.has(c.key));
export function removeGroup(g, target) {
  return commit([...removeCategories(db.categories.filter((c) => c.groupId === g.id), general(target.id)), ...db.budgets.filter((b) => b.groupId === g.id).map((b) => del('budgets', b.id)), del('groups', g.id)]);
}
