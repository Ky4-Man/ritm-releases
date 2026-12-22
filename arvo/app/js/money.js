// Разделы «Ещё»: счета, лимиты, категории, накопления, долги, регулярные платежи, валюты.
import * as L from './logic.js';
import { db, commit, put, del, newId } from './store.js';
import { t, plural, fmtDay } from './i18n.js';
import * as M from './model.js';
import { h, icon, badge, button, row, card, segmented, sheet, menuSheet, pickSheet, currencySheet, moneyInput, dateInput, decimalInput, textInput, field, choice, toast, toggle, confirmSheet } from './ui.js';
import { guard, accountIcon, pickAccount, pickCategory, transferSheet } from './entry.js';

let changed = () => {};
export const onChanged = (fn) => { changed = fn; };
const save = (fn, s) => guard(async () => { await fn(); if (s) s.close(); changed(); });
const long = { day: 'numeric', month: 'long', year: 'numeric' };
const pickBtn = (label, onclick) => h('button', { type: 'button', class: 'input pick', onclick }, label, icon('chevron-down', 18));
const bar = (share, color) => h('span', { class: 'bar' }, h('i', { style: { width: `${Math.max(0, Math.min(100, share * 100))}%`, background: color } }));
const swap = (store, list, i, by) => { const a = list[i], b = list[i + by]; if (!b) return Promise.resolve(); return commit(list.map((x, k) => put(store, { ...x, sortOrder: k === i ? i + by : k === i + by ? i : k }))); };
const moves = (store, list, x, s) => { const i = list.findIndex((y) => y.id === x.id); return h('div', { class: 'two' }, button(t('move_up'), () => save(() => swap(store, list, i, -1), s), { kind: 'plain', ic: 'arrow-up', disabled: i <= 0 }), button(t('move_down'), () => save(() => swap(store, list, i, 1), s), { kind: 'plain', ic: 'arrow-down', disabled: i >= list.length - 1 })); };

// ---------- счета ----------
export function accountsScreen() {
  const o = M.overview();
  return { title: t('accounts_title'), body: [
    card(h('div', { class: 'muted' }, t('acc_total_all')), h('div', { class: 'big' }, M.money(o.total))),
    card(o.cards.map(({ account: a, balance, inBase }) => row({ lead: badge(...accountIcon(a)), title: a.name, sub: a.currency !== M.base() && inBase != null ? `≈ ${M.short(inBase)}` : null, right: M.money(balance, a.currency), chevron: true, onclick: () => accountSheet(a) }))),
    button(t('acc_add'), () => accountSheet(null), { ic: 'plus' }), button(t('acc_transfer'), () => transferSheet(), { kind: 'plain', ic: 'arrow-left-right' }),
  ] };
}
export function accountSheet(a) {
  const now = a ? L.balances([a], db.tx, M.today() + 1)[a.id] : 0;
  let code = a ? a.currency : M.base();
  const used = a && db.tx.some((x) => x.accountId === a.id || x.toAccountId === a.id);
  const name = textInput(a?.name, { placeholder: t('account_card') }), type = choice([['CARD', t('acc_card'), 'credit-card'], ['CASH', t('acc_cash'), 'banknote'], ['SAVINGS', t('acc_savings'), 'piggy-bank']], a?.type || 'CARD'), sum = moneyInput(now, code, { allowNegative: true });
  const list = M.accounts();
  const s = sheet((api) => [field(t('name'), name), field(t('acc_type'), type.el), field(t('ex_currency'), used ? h('div', { class: 'input' }, L.curLabel(code)) : pickBtn(L.curLabel(code), () => currencySheet(code, (c) => { code = c; sum.setCurrency(c); api.redraw(); }, { crypto: true }))),
    field(t('acc_initial'), sum.el, a ? t('acc_now_hint') : null),
    button(t('save'), () => {
      const n = name.value.trim() || (type.value() === 'CASH' ? t('account_cash') : type.value() === 'SAVINGS' ? t('acc_savings') : t('account_card'));
      const v = sum.value() ?? 0;
      return save(() => commit([put('accounts', a ? { ...a, name: n, type: type.value(), currency: code, initialBalance: a.initialBalance + v - now } : { id: newId(), name: n, type: type.value(), currency: code, initialBalance: v, sortOrder: list.length, archived: false })]).then(() => { M.ensureRates(code).then(changed, () => {}); }), s);
    }),
    a && moves('accounts', list, a, s),
    a && list.length > 1 && button(t('acc_remove'), () => { s.close(); confirmSheet(t('acc_remove'), t('w_acc_hide_hint'), t('delete'), () => save(() => M.removeAccount(a))); }, { kind: 'plain' })], { title: a ? t('acc_edit') : t('acc_add') });
}

// ---------- лимиты ----------
export function limitsScreen() {
  const o = M.overview(), b = o.budgets;
  return { title: t('budgets_title'), body: [
    h('p', { class: 'muted' }, t('budgets_hint')),
    card(row({ lead: badge('target', '#5E5CE6'), title: t('budget_total'), sub: b.total != null ? t('budget_spent_of', M.short(o.stats.spent), M.short(b.total)) : t('budget_total_none'), right: b.total != null ? null : M.short(o.stats.spent), chevron: true, onclick: () => limitSheet(t('budget_total'), null, null, b.total, t('budget_total_hint')) }), b.total != null && bar(o.stats.spent / b.total, '#5E5CE6')),
    card(M.groups('EXPENSE').map((g) => {
      const spent = o.stats.byGroup[g.id] || 0, lim = b.byGroup[g.id], subs = M.cats(g.id).filter((c) => b.byCategory[c.id]).length;
      return h('div', null, row({ lead: badge(g.icon, g.color), title: M.groupName(g), sub: [lim != null ? t('budget_spent_of', M.short(spent), M.short(lim)) : t('budget_none'), subs ? t('budget_sub_limits', subs) : null].filter(Boolean).join(' · '), right: lim == null && spent ? M.short(spent) : null, chevron: true, onclick: () => groupLimitSheet(g) }), lim != null && bar(spent / lim, g.color));
    })),
  ] };
}
function limitSheet(title, groupId, catId, value, hint) {
  const inp = moneyInput(value, M.base());
  const s = sheet(() => [hint && h('p', { class: 'muted' }, hint), field(`${t('split_amount')}, ${L.cur(M.base()).symbol}`, inp.el), button(t('save'), () => save(() => M.setLimit(groupId, catId, inp.value() || 0), s)), value != null && button(t('clear'), () => save(() => M.setLimit(groupId, catId, 0), s), { kind: 'plain' })], { title });
}
export function groupLimitSheet(g) {
  const b = L.budgetsFor(db.budgets, L.monthKey(M.today())), whole = moneyInput(b.byGroup[g.id], M.base()), subs = M.cats(g.id).map((c) => [c, moneyInput(b.byCategory[c.id], M.base())]);
  const s = sheet(() => [field(t('budget_group_limit'), whole.el), h('h3', null, t('budget_sub_title')), subs.map(([c, i]) => field(M.catName(c), i.el)),
    button(t('save'), () => save(async () => {
      if ((whole.value() || 0) !== (b.byGroup[g.id] || 0)) await M.setLimit(g.id, null, whole.value() || 0);
      for (const [c, i] of subs) if ((i.value() || 0) !== (b.byCategory[c.id] || 0)) await M.setLimit(null, c.id, i.value() || 0);
    }, s))], { title: M.groupName(g) });
}

// ---------- группы и подкатегории ----------
let catKind = 'EXPENSE';
export function categoriesScreen() {
  return { title: t('categories_title'), body: [segmented([['EXPENSE', t('mode_expenses')], ['INCOME', t('mode_income')]], catKind, (v) => { catKind = v; changed(); }),
    card(M.groups(catKind).map((g) => row({ lead: badge(g.icon, g.color), title: M.groupName(g), sub: M.cats(g.id).map(M.catName).join(', ') || t('cat_no_subs'), chevron: true, onclick: () => groupSheet(g) }))), button(t('cat_add_group'), () => groupEdit(null, catKind), { ic: 'plus' })] };
}
export function groupSheet(g) {
  const s = sheet(() => { const list = M.cats(g.id); return [
    list.length ? card(list.map((c) => row({ lead: h('span', { class: 'lead-ic' }, icon(c.icon, 22)), title: M.catName(c), chevron: true, onclick: () => { s.close(); catEdit(c, g); } }))) : h('p', { class: 'muted' }, t('cat_no_subs')),
    button(t('cat_add_sub'), () => { s.close(); catEdit(null, g); }, { ic: 'plus' }), button(t('gm_edit'), () => { s.close(); groupEdit(g, g.kind); }, { kind: 'plain', ic: 'pencil' })]; }, { title: M.groupName(g) });
}
const COLORS = ['#E8833A', '#5E5CE6', '#2E86AB', '#D94F70', '#2F9E55', '#5B7DB1', '#9B4F96', '#8E8E93', '#1E7A3F', '#3A9FA0', '#C9A227', '#7D5CE6'];
const ICONS = 'utensils shopping-cart coffee utensils-crossed bike house key zap smartphone repeat car car-taxi-front fuel bus wrench train-front plane heart-pulse pill stethoscope dumbbell tree-palm ticket palette music film gamepad-2 book graduation-cap shopping-bag shirt laptop sofa gift baby dog wine cigarette briefcase hand-coins percent piggy-bank landmark building-2 droplet flame hammer scissors package receipt credit-card banknote coins users user sparkles ellipsis'.split(' ');
function look(ic, color) {
  const v = { icon: ic, color }, icons = h('div', { class: 'icon-grid' }), colors = h('div', { class: 'color-grid' });
  const draw = () => {
    icons.replaceChildren(...ICONS.map((n) => h('button', { type: 'button', 'aria-label': n, 'aria-pressed': String(n === v.icon), class: n === v.icon ? 'on' : '', style: n === v.icon ? { background: v.color, color: '#fff' } : {}, onclick: () => { v.icon = n; draw(); } }, icon(n, 22))));
    colors.replaceChildren(...COLORS.map((c) => h('button', { type: 'button', 'aria-label': c, 'aria-pressed': String(c === v.color), class: c === v.color ? 'on' : '', style: { background: c }, onclick: () => { v.color = c; draw(); } }, c === v.color && icon('check', 18))));
  };
  draw();
  return { v, icons, colors };
}
export function groupEdit(g, kind) {
  const name = textInput(g ? M.groupName(g) : ''), k = look(g?.icon || 'sparkles', g?.color || COLORS[9]), list = M.groups(kind);
  const s = sheet(() => [field(t('name'), name), field(t('cat_color'), k.colors), field(t('cat_icon'), k.icons),
    button(t('save'), () => {
      const n = name.value.trim();
      if (!n) { toast(t('w_enter_name')); return; }
      if (g) return save(() => commit([put('groups', { ...g, name: n === M.groupName(g) ? g.name : n, icon: k.v.icon, color: k.v.color }), M.general(g.id) && put('categories', { ...M.general(g.id), icon: k.v.icon })]), s);
      const id = newId();
      return save(() => commit([put('groups', { id, name: n, key: null, icon: k.v.icon, color: k.v.color, kind, sortOrder: list.length }), put('categories', { id: newId(), groupId: id, name: null, key: 'general', icon: k.v.icon, sortOrder: -1 })]), s);
    }), g && moves('groups', list, g, s),
    g && list.length > 1 && button(t('cat_delete_group'), () => { s.close(); deleteGroup(g, list); }, { kind: 'plain', ic: 'trash-2' })], { title: g ? t('cat_edit_group') : t('cat_add_group'), full: true });
}
function deleteGroup(g, list) {
  if (M.isSystemGroup(g)) { sheet((api) => [h('p', null, t('cat_delete_group_system')), button(t('ok'), () => api.close())], { title: M.groupName(g) }); return; }
  const n = M.groupCount(g), target = list.find((x) => x.id !== g.id && (x.key === 'other' || x.key === 'other_in')) || list.find((x) => x.id !== g.id);
  confirmSheet(t('cat_delete_group_title', M.groupName(g)), n ? `${plural('history_found', n)} → «${M.groupName(target)}»` : t('cat_delete_group_empty'), t('delete'), () => save(() => M.removeGroup(g, target)));
}
function catEdit(c, g) {
  const name = textInput(c ? M.catName(c) : ''), k = look(c?.icon || g.icon, g.color), list = M.cats(g.id);
  const s = sheet(() => [field(t('name'), name), field(t('cat_icon'), k.icons), button(t('save'), () => {
    const n = name.value.trim();
    if (!n) { toast(t('w_enter_name')); return; }
    return save(() => commit([put('categories', c ? { ...c, name: n === M.catName(c) ? c.name : n, icon: k.v.icon } : { id: newId(), groupId: g.id, name: n, key: null, icon: k.v.icon, sortOrder: list.length })]), s);
  }), c && moves('categories', list, c, s), c && !M.SYSTEM.has(c.key) && button(t('cat_remove_sub'), () => { const old = M.general(g.id); return save(() => commit(M.removeCategories([c], old)), s); }, { kind: 'plain', ic: 'trash-2' })], { title: c ? t('cat_edit_sub') : t('cat_add_sub'), full: true });
}

// ---------- накопления ----------
function goalInfo(g) {
  const now = M.today(), saved = M.goalSaved(g), rate = L.rateOn(M.goalRates(g.id), now), months = g.deadlineDay != null ? L.monthsUntil(now, g.deadlineDay) : null;
  return { saved, rate, months, done: saved >= g.target, need: months != null ? L.requiredContribution(saved, g.target, rate, months, g.accrual, g.taxPercent) : null, forecast: months != null ? L.futureValue(saved, g.monthlyContribution, rate, months, g.accrual, g.taxPercent) : null };
}
export function savingsScreen() {
  const list = [...db.goals].sort((a, b) => a.id - b.id);
  return { title: t('tile_savings'), body: [!list.length && h('p', { class: 'empty' }, t('sav_empty')), list.map((g) => { const i = goalInfo(g); return h('button', { type: 'button', class: 'card tap', onclick: () => goalSheet(g.id) }, h('div', { class: 'line' }, h('b', null, g.name), h('span', { class: 'muted' }, i.done ? t('sav_achieved') : g.paused ? t('sav_paused') : g.monthlyContribution ? t('sav_monthly', M.short(g.monthlyContribution, g.currency)) : '')), bar(g.target ? i.saved / g.target : 0, '#2F9E55'), h('div', { class: 'muted' }, t('sav_of', M.money(i.saved, g.currency), M.money(g.target, g.currency)))); }), button(t('sav_new'), () => goalEdit(null), { ic: 'plus' })] };
}
export function goalSheet(id) {
  const s = sheet((api) => {
    const g = M.byId('goals', id);
    if (!g) return null;
    const i = goalInfo(g), txs = M.goalTxs(id).sort((a, b) => b.occurredAt - a.occurredAt), paid = txs.filter((x) => x.type === 'INCOME').reduce((a, x) => a + x.amount, 0), hasRate = Number(i.rate) > 0;
    const mv = txs.map((x) => ({ day: L.dayOf(x.occurredAt), amount: x.type === 'INCOME' || x.transferKind === 'SAVINGS_DEPOSIT' ? x.amount : -x.amount }));
    const lastInterest = txs.find((x) => x.type === 'INCOME'), from = lastInterest ? L.dayOf(lastInterest.occurredAt) + 1 : g.startDay;
    const est = hasRate ? L.accrue([{ day: g.startDay - 1, amount: g.initialBalance }, ...mv], M.goalRates(id).map((r) => ({ fromDay: r.fromDay, percent: r.percent })), g.accrual, from, M.today()).interest : 0;
    const again = () => { changed(); api.redraw(); };
    const op = (title, kind, start, hint) => moneyDaySheet(title, g.currency, start, hint, kind !== 'interest' ? (kind === 'SAVINGS_DEPOSIT' ? t('debt_from_account') : t('debt_to_account')) : null, async (amount, accountId, day) => {
      await M.addTx(kind === 'interest' ? { type: 'INCOME', amount, currency: g.currency, categoryId: M.catByKey('savings_interest')?.id, accountId: null, savingsGoalId: id, occurredAt: L.momentFor(day) } : { type: 'TRANSFER', transferKind: kind, amount, currency: g.currency, accountId, savingsGoalId: id, note: g.name, occurredAt: L.momentFor(day) });
      again();
    }, kind === 'SAVINGS_WITHDRAW' ? i.saved : null);
    return [h('div', { class: 'big' }, M.money(i.saved, g.currency)), h('div', { class: 'muted' }, t('sav_target_of', M.money(g.target, g.currency))), bar(g.target ? i.saved / g.target : 0, '#2F9E55'),
      h('div', { class: 'two' }, button(t('sav_deposit'), () => op(t('sav_deposit'), 'SAVINGS_DEPOSIT', i.done ? null : Math.min(Math.max(g.monthlyContribution, i.need?.contribution || 0), g.target - i.saved) || null, t('sav_transfer_hint')), { ic: 'plus' }), button(t('sav_withdraw'), () => op(t('sav_withdraw'), 'SAVINGS_WITHDRAW', null, t('sav_transfer_hint')), { kind: 'plain', ic: 'minus' })),
      hasRate && button(t('sav_record_interest'), () => op(t('sav_record_interest'), 'interest', est || null, est ? t('sav_reconcile_text', M.money(est, g.currency)) : t('sav_interest_hint')), { kind: 'plain', ic: 'percent' }),
      card(g.deadlineDay != null && row({ title: t('sav_deadline'), right: fmtDay(g.deadlineDay, long) }), g.monthlyContribution > 0 && row({ title: t('sav_contribution'), right: M.money(g.monthlyContribution, g.currency) }), i.need && !i.done && row({ title: t('sav_need'), right: M.money(i.need.contribution, g.currency) }), i.forecast && !i.done && row({ title: t('sav_forecast'), right: M.money(i.forecast.futureValue, g.currency) }),
        hasRate && row({ title: t('sav_rate_now'), sub: { DAILY: t('sav_accrual_daily'), MONTHLY: t('sav_accrual_monthly'), END_OF_TERM: t('sav_accrual_end') }[g.accrual], right: `${i.rate}%` }), paid > 0 && row({ title: t('sav_interest_recorded'), right: M.money(paid, g.currency) }), g.place && row({ title: t('sav_place'), right: g.place })),
      card(toggle(t('sav_pause'), t('sav_pause_hint'), g.paused, (v) => save(() => commit([put('goals', { ...M.byId('goals', id), paused: v })])))),
      txs.length > 0 && card(txs.slice(0, 30).map((x) => { const plus = x.type === 'INCOME' || x.transferKind === 'SAVINGS_DEPOSIT'; return row({ title: x.type === 'INCOME' ? t('sav_interest') : t(plus ? 'sav_deposit' : 'sav_withdraw'), sub: fmtDay(L.dayOf(x.occurredAt), long), right: M.money(plus ? x.amount : -x.amount, x.currency, { sign: true }), onclick: () => dropTx(x, again) }); })),
      button(t('edit'), () => { s.close(); goalEdit(M.byId('goals', id)); }, { kind: 'plain', ic: 'pencil' }),
      button(t('delete'), () => { s.close(); confirmSheet(t('sav_delete_title'), t('sav_delete_text'), t('delete'), () => save(() => commit([...M.goalTxs(id).map((x) => put('tx', { ...x, savingsGoalId: null })), ...M.goalRates(id).map((r) => del('goalRates', r.id)), del('goals', id)]))); }, { kind: 'plain', ic: 'trash-2' })];
  }, { title: M.byId('goals', id).name, full: true });
}
const dropTx = (x, done) => menuSheet(M.money(x.amount, x.currency), [['trash-2', t('delete'), () => guard(async () => { const l = await M.removeTx(x.id); done(); toast(t('deleted'), t('undo'), async () => { await M.restoreTx(l); done(); }); })]], h('p', { class: 'muted' }, fmtDay(L.dayOf(x.occurredAt), long)));
/** Сумма + счёт + дата: пополнение, снятие, платёж по долгу. */
function moneyDaySheet(title, currency, start, hint, accLabel, act, max) {
  const inp = moneyInput(start, currency), date = dateInput(M.today());
  let acc = M.defaultAccount();
  const s = sheet((api) => [hint && h('p', { class: 'muted' }, hint), field(`${t('debt_amount')}, ${L.cur(currency).symbol}`, inp.el), accLabel && field(accLabel, pickBtn(acc ? acc.name : t('qa_account'), () => pickAccount(acc?.id, (id) => { acc = M.byId('accounts', id); api.redraw(); }))), field(t('debt_date'), date.el),
    button(t('save'), () => { const v = inp.value(); if (!(v > 0)) { toast(t('w_enter_amount')); return; } if (max != null && v > max) { toast(`≤ ${M.money(max, currency)}`); return; } return guard(async () => { await act(v, acc?.id ?? null, date.value() ?? M.today()); s.close(); }); })], { title });
}
function goalEdit(g) {
  let code = g?.currency || M.base();
  const rates = g ? M.goalRates(g.id) : [], oldRate = g ? L.rateOn(rates, M.today()) : '0';
  const name = textInput(g?.name, { placeholder: t('sav_name_hint') }), target = moneyInput(g?.target, code, { oninput: () => calc() }), already = moneyInput(g?.initialBalance, code, { oninput: () => calc() }), deadline = dateInput(g?.deadlineDay ?? null, () => calc(), { optional: true }), contrib = moneyInput(g?.monthlyContribution, code), place = textInput(g?.place, { placeholder: t('sav_place_hint') });
  const rate = decimalInput(Number(oldRate) ? oldRate : '', { placeholder: '0', oninput: () => calc() }), tax = decimalInput(g?.taxPercent || '', { placeholder: '0', oninput: () => calc() }), accrual = choice([['DAILY', t('sav_accrual_daily')], ['MONTHLY', t('sav_accrual_monthly')], ['END_OF_TERM', t('sav_accrual_end')]], g?.accrual || 'MONTHLY', () => calc());
  let withRate = Number(oldRate) > 0;
  const tip = h('div', { class: 'tip', hidden: true });
  const pc = (i) => (withRate ? i.value() || '0' : '0');
  function calc() {
    const tg = target.value(), dl = deadline.value();
    if (!(tg > 0) || dl == null || dl <= M.today()) { tip.hidden = true; return; }
    const have = g ? M.goalSaved(g) - g.initialBalance + (already.value() || 0) : already.value() || 0;
    if (Number(pc(rate)) > 200 || Number(pc(tax)) > 100) { tip.hidden = false; tip.replaceChildren(t('sav_rate_error')); return; }
    const r = L.requiredContribution(have, tg, pc(rate), L.monthsUntil(M.today(), dl), accrual.value(), pc(tax));
    tip.hidden = false;
    tip.replaceChildren(h('span', null, r.interest > 0 ? t('sav_need_per_month', M.money(r.contribution, code), M.money(r.interest, code)) : t('sav_need_per_month_plain', M.money(r.contribution, code))), h('button', { type: 'button', class: 'link', onclick: () => contrib.set(r.contribution) }, t('sav_take')));
  }
  const rateBox = h('div', { hidden: !withRate }, field(t('sav_rate'), rate.el), field(t('sav_accrual'), accrual.el, t('sav_accrual_hint')), field(t('sav_tax_hint'), tax.el));
  const s = sheet((api) => { calc(); return [field(t('name'), name), field(t('ex_currency'), g && M.goalTxs(g.id).length ? h('div', { class: 'input' }, L.curLabel(code)) : pickBtn(L.curLabel(code), () => currencySheet(code, (c) => { code = c; [target, already, contrib].forEach((x) => x.setCurrency(c)); api.redraw(); }))),
    field(t('sav_target'), target.el), field(t('sav_already'), already.el), field(t('sav_deadline'), deadline.el), card(toggle(t('sav_interest_toggle'), t('sav_interest_toggle_hint'), withRate, (v) => { withRate = v; rateBox.hidden = !v; calc(); })), rateBox, tip, field(t('sav_contribution'), contrib.el), field(t('sav_place'), place),
    button(t('save'), () => {
      const tg = target.value(), pr = pc(rate), px = pc(tax);
      if (!name.value.trim()) { toast(t('w_enter_name')); return; }
      if (!(tg > 0)) { toast(t('w_enter_amount')); return; }
      if (Number(pr) > 200 || Number(px) > 100) { toast(t('sav_rate_error')); return; }
      const now = M.today(), id = g?.id ?? newId(), dl = deadline.value();
      return save(async () => {
        await M.ensureRates(code);
        const v = { id, name: name.value.trim(), currency: code, target: tg, initialBalance: already.value() || 0, deadlineDay: dl, monthlyContribution: contrib.value() || 0, place: place.value.trim() || null, accrual: accrual.value(), taxPercent: Number(px) ? px : null, paused: g?.paused || false, startDay: g?.startDay ?? now };
        // Новая ставка действует с сегодня; прежняя остаётся в истории.
        const ops = [put('goals', v)];
        if (!g || Number(pr) !== Number(oldRate)) { const hit = rates.find((r) => r.fromDay === now); ops.push(put('goalRates', { id: hit?.id ?? newId(), goalId: id, fromDay: g ? now : v.startDay, percent: pr })); }
        await commit(ops);
      }, s);
    })]; }, { title: g ? t('edit') : t('sav_new'), full: true });
}

// ---------- долги ----------
let debtSide = 'LENT';
export function debtsScreen() {
  const list = db.debts.filter((d) => d.direction === debtSide).map((d) => ({ d, st: M.debtState(d) })).sort((a, b) => a.st.closed - b.st.closed || (a.d.dueDay ?? 1e9) - (b.d.dueDay ?? 1e9)), now = M.today(), table = M.rateTable();
  const total = list.reduce((s, { d, st }) => s + (st.closed ? 0 : table.toBase(st.totalLeft, d.currency, now) || 0), 0);
  return { title: t('debts_title'), body: [segmented([['LENT', t('debts_owed_to_me')], ['BORROWED', t('debts_i_owe')]], debtSide, (v) => { debtSide = v; changed(); }), total > 0 && card(h('div', { class: 'big' }, M.money(total))),
    !db.debts.length ? h('p', { class: 'empty' }, t('debts_empty')) : list.length ? card(list.map(({ d, st }) => row({ lead: badge('user', st.closed ? '#8E8E93' : '#2E86AB'), title: d.person, sub: st.writtenOff > 0 ? t('debt_written_off') : st.closed ? t('debt_closed') : d.dueDay == null ? null : t(d.dueDay < now ? 'debt_overdue_since' : 'debt_due', fmtDay(d.dueDay)), right: M.money(st.closed ? d.amount : st.totalLeft, d.currency), chevron: true, onclick: () => debtSheet(d.id) }))) : h('p', { class: 'empty' }, t('w_no_records')), button(t('debts_new'), () => debtEdit(null), { ic: 'plus' })] };
}
export function debtSheet(id) {
  const s = sheet((api) => {
    const d = M.byId('debts', id);
    if (!d) return null;
    const st = M.debtState(d), lent = d.direction === 'LENT', txs = M.debtTxs(id).sort((a, b) => b.occurredAt - a.occurredAt || b.id - a.id), again = () => { changed(); api.redraw(); };
    const remind = async () => { const text = d.dueDay == null ? t('debt_share_text', d.person, M.money(st.totalLeft, d.currency), fmtDay(d.startDay)) : t('debt_share_text_due', d.person, M.money(st.totalLeft, d.currency), fmtDay(d.startDay), fmtDay(d.dueDay)); if (navigator.share) { try { await navigator.share({ text }); } catch { /* человек передумал */ } } else { await navigator.clipboard.writeText(text); toast(t('w_done')); } };
    const label = (x) => (x.type === 'EXPENSE' && x.categoryId === M.catByKey('debt_write_off')?.id ? t('debt_write_off') : x.type === 'TRANSFER' ? M.describe(M.rich(x)).title : t('debt_interest'));
    return [h('div', { class: 'muted' }, st.closed ? t(st.writtenOff ? 'debt_written_off' : 'debt_closed') : lent ? t('debt_owes_me') : t('debt_i_owe_person')), h('div', { class: 'big' }, M.money(st.totalLeft, d.currency)), st.interestDue > 0 && h('div', { class: 'muted' }, `${t('debt_interest')}: ${M.money(st.interestDue, d.currency)}`),
      !st.closed && button(t(lent ? 'debt_got_back' : 'debt_paid_back'), () => moneyDaySheet(t(lent ? 'debt_got_back' : 'debt_paid_back'), d.currency, st.totalLeft, st.interestDue ? t('debt_payment_hint', M.money(st.interestDue, d.currency)) : null, t(lent ? 'debt_to_account' : 'debt_from_account'), async (v, acc, day) => { await M.payDebt(d, v, acc, day); again(); }, st.totalLeft), { ic: 'check' }),
      !st.closed && lent && h('div', { class: 'two' }, button(t('debt_remind_person'), remind, { kind: 'plain', ic: 'share-2' }), button(t('debt_write_off'), () => confirmSheet(t('debt_write_off_title'), t('debt_write_off_text', M.money(st.principalLeft, d.currency)), t('debt_write_off'), () => guard(async () => { await commit([put('tx', await M.debtTx('WRITTEN_OFF', d, st.principalLeft, null, M.today()))]); again(); })), { kind: 'plain', ic: 'x', disabled: st.principalLeft <= 0 })),
      card(row({ title: t('debt_amount'), right: M.money(d.amount, d.currency) }), st.returned > 0 && row({ title: t('debt_returned'), right: M.money(st.returned, d.currency) }), st.accrued > 0 && row({ title: t('debt_interest_accrued'), right: M.money(st.accrued, d.currency) }), st.interestPaid > 0 && row({ title: t('debt_interest_paid'), right: M.money(st.interestPaid, d.currency) }), row({ title: t('debt_date'), right: fmtDay(d.startDay, long) }), d.dueDay != null && row({ title: t('debt_due_label'), right: fmtDay(d.dueDay, long) }), d.note && row({ title: t('qa_note'), sub: d.note })),
      card(txs.map((x, k) => row({ title: label(x), sub: fmtDay(L.dayOf(x.occurredAt), long), right: M.money(x.amount, x.currency), onclick: k < txs.length - 1 || !['DEBT_LEND', 'DEBT_BORROW'].includes(x.transferKind) ? (['DEBT_LEND', 'DEBT_BORROW'].includes(x.transferKind) ? null : () => dropTx(x, again)) : null }))),
      button(t('edit'), () => { s.close(); debtEdit(d); }, { kind: 'plain', ic: 'pencil' }), button(t('delete'), () => { s.close(); confirmSheet(t('debt_delete_title'), t('debt_delete_text'), t('delete'), () => save(() => commit([...M.debtTxs(id).map((x) => del('tx', x.id)), del('debts', id)]))); }, { kind: 'plain', ic: 'trash-2' })];
  }, { title: M.byId('debts', id).person, full: true });
}
function debtEdit(d) {
  let code = d?.currency || M.base(), acc = M.defaultAccount();
  const dir = choice([['LENT', t('debt_i_lent')], ['BORROWED', t('debt_i_borrowed')]], d?.direction || debtSide, () => s.redraw()), person = textInput(d?.person, { placeholder: t('debt_person_hint') }), amount = moneyInput(d?.amount, code), start = dateInput(d?.startDay ?? M.today()), due = dateInput(d?.dueDay ?? null, null, { optional: true }), rate = decimalInput(Number(d?.ratePercent) ? d.ratePercent : '', { placeholder: '0' }), fixed = moneyInput(d?.fixedInterest, code), note = textInput(d?.note, { max: 200 });
  const kind = choice([['NONE', t('debt_int_none')], ['SIMPLE', t('debt_int_simple')], ['MONTHLY', t('debt_int_monthly')], ['FIXED', t('debt_int_fixed')]], d?.interestType || 'NONE', () => s.redraw());
  const s = sheet((api) => [!d && dir.el, field(t('debt_person'), person), d ? null : field(t('ex_currency'), pickBtn(L.curLabel(code), () => currencySheet(code, (c) => { code = c; amount.setCurrency(c); fixed.setCurrency(c); api.redraw(); }))), !d && field(t('debt_amount'), amount.el),
    !d && field(t(dir.value() === 'LENT' ? 'debt_from_account' : 'debt_to_account'), pickBtn(acc ? acc.name : t('qa_account'), () => pickAccount(acc?.id, (id) => { acc = M.byId('accounts', id); api.redraw(); }))), !d && field(t('debt_date'), start.el), field(t('debt_due_label'), due.el), field(t('debt_interest'), kind.el),
    ['SIMPLE', 'MONTHLY'].includes(kind.value()) && field(t('sav_rate'), rate.el), kind.value() === 'FIXED' && field(t('debt_fixed'), fixed.el), field(t('qa_note'), note),
    button(t('save'), () => {
      const a = d ? d.amount : amount.value(), r = rate.value() || '0';
      if (!person.value.trim()) { toast(t('w_enter_name')); return; }
      if (!(a > 0)) { toast(t('w_enter_amount')); return; }
      if (Number(r) > 1000) { toast(t('sav_rate_error')); return; }
      const v = { id: d?.id ?? newId(), direction: d?.direction ?? dir.value(), person: person.value.trim(), amount: a, currency: code, startDay: d?.startDay ?? start.value() ?? M.today(), dueDay: due.value(), interestType: kind.value(), ratePercent: r, fixedInterest: kind.value() === 'FIXED' ? fixed.value() || 0 : 0, note: note.value.trim() || null };
      return save(async () => {
        if (d) await commit([put('debts', v), ...(v.person !== d.person ? M.debtTxs(d.id).map((x) => put('tx', { ...x, note: v.person })) : [])]);
        else { const x = await M.debtTx(v.direction === 'LENT' ? 'LENT' : 'BORROWED', v, a, acc?.id ?? null, v.startDay); await commit([put('debts', v), put('tx', x)]); debtSide = v.direction; }
      }, s);
    })], { title: d ? t('edit') : t('debts_new'), full: true });
}

// ---------- регулярные платежи ----------
export function recurringScreen() {
  const list = [...db.recurring].sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.id - b.id);
  return { title: t('recurring_title'), body: [h('p', { class: 'muted' }, t('w_rec_hint')), list.length > 0 && card(list.map((r) => { const c = M.byId('categories', r.categoryId), g = c && M.byId('groups', c.groupId); return row({ lead: badge(c?.icon || 'repeat', r.active ? g?.color || '#3A9FA0' : '#8E8E93'), title: r.name, sub: t('rec_day', r.dayOfMonth), right: M.money(r.amount, r.currency), chevron: true, onclick: () => recurringEdit(r) }); })), button(t('rec_add'), () => recurringEdit(null), { ic: 'plus' })] };
}
function recurringEdit(r) {
  let code = r?.currency || M.base(), cat = M.byId('categories', r?.categoryId) || M.catByKey('subscriptions') || null, active = r ? r.active : true;
  const name = textInput(r?.name, { placeholder: t('rec_name_hint') }), amount = moneyInput(r?.amount, code), day = textInput(String(r?.dayOfMonth || L.ymd(M.today()).d), { mode: 'numeric', max: 2 });
  const s = sheet((api) => [field(t('name'), name), field(t('ex_currency'), pickBtn(L.curLabel(code), () => currencySheet(code, (c) => { code = c; amount.setCurrency(c); api.redraw(); }))), field(t('debt_amount'), amount.el), field(t('rec_day_label'), day), field(t('rec_category'), pickBtn(cat ? M.catName(cat) : t('no_category'), () => pickCategory('EXPENSE', (c) => { cat = c; api.redraw(); }, t('rec_category')))), r && card(toggle(t('on'), null, active, (v) => { active = v; })),
    button(t('save'), () => {
      const v = amount.value(), n = Number(day.value);
      if (!name.value.trim()) { toast(t('w_enter_name')); return; }
      if (!(v > 0)) { toast(t('w_enter_amount')); return; }
      if (!(Number.isInteger(n) && n >= 1 && n <= 31)) { toast(`${t('rec_day_label')}: 1–31`); return; }
      return save(async () => { await M.ensureRates(code); await commit([put('recurring', { id: r?.id ?? newId(), name: name.value.trim(), amount: v, currency: code, categoryId: cat?.id ?? null, dayOfMonth: n, active, lastRecordedMonth: r?.lastRecordedMonth ?? null })]); }, s);
    }), r && button(t('delete'), () => save(() => commit([del('recurring', r.id)]), s), { kind: 'plain', ic: 'trash-2' })], { title: t('rec_add') });
}
export const skipRecurring = (r) => save(() => commit([put('recurring', { ...r, lastRecordedMonth: L.monthKey(M.today()) })]));
export const recordRecurring = (r) => guard(async () => {
  const tx = await M.buildTx({ type: 'EXPENSE', amount: r.amount, currency: r.currency, categoryId: r.categoryId ?? M.catByKey('other')?.id ?? null, accountId: M.defaultAccount()?.id, note: r.name, occurredAt: Date.now() });
  await commit([put('tx', tx), put('recurring', { ...r, lastRecordedMonth: L.monthKey(M.today()) })]);
  changed(); toast(t('rec_recorded', r.name), t('undo'), async () => { await commit([del('tx', tx.id), put('recurring', r)]); changed(); });
});

// ---------- валюты ----------
export function currenciesScreen() {
  const seen = new Set(), rows = [...db.rates].sort((a, b) => b.day - a.day).filter((r) => !seen.has(r.currency) && seen.add(r.currency)).sort((a, b) => a.currency.localeCompare(b.currency));
  const last = db.settings.lastRates;
  return { title: t('currencies_title'), body: [card(row({ lead: h('span', { class: 'cur-sym' }, L.cur(M.base()).symbol), title: t('cur_base'), sub: t('cur_base_hint'), right: M.base(), chevron: true, onclick: () => currencySheet(M.base(), (c) => { if (c !== M.base()) confirmSheet(t('cur_base_change'), t('cur_base_change_text', M.base(), c), t('cur_base_change_go', c), () => save(() => M.changeBase(c))); }) })),
    h('p', { class: 'muted' }, t('cur_auto_hint', last ? new Intl.DateTimeFormat(document.documentElement.lang, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(last) : t('cur_auto_never'))),
    rows.length > 0 && card(rows.map((r) => row({ lead: h('span', { class: 'cur-sym' }, L.cur(r.currency).symbol), title: `1 ${r.currency}`, sub: `${fmtDay(r.day)}${r.manual ? '' : ' · ' + t('cur_auto')}`, right: `${Number(Number(r.rate).toPrecision(6)).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 10 })} ${L.cur(M.base()).symbol}`, onclick: () => rateSheet(r.currency, r.rate) }))),
    button(t('cur_refresh'), async () => { const ok = await M.refreshRates(true); changed(); toast(ok ? t('w_done') : t('w_offline')); }, { ic: 'refresh-cw' }), button(t('cur_add_rate'), () => currencySheet(null, (c) => { if (c !== M.base()) rateSheet(c, ''); }, { crypto: true }), { kind: 'plain', ic: 'plus' })] };
}
function rateSheet(c, value) {
  const inp = decimalInput(value ? L.plain(Number(Number(value).toPrecision(8))) : ''), date = dateInput(M.today());
  const s = sheet(() => [field(t('cur_rate_label', c, M.base()), inp.el), field(t('sav_rate_from'), date.el), button(t('save'), () => { const v = inp.value(); if (!v || !(Number(v) > 0)) return; return save(() => commit([M.manualRate(c, date.value() ?? M.today(), v)]), s); })], { title: c });
}
export { pickSheet };
