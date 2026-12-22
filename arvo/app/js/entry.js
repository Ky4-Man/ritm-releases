// Панель записи: группа → подкатегория → сумма → «Готово». Здесь же правка, разделение и перевод между счетами.
import * as L from './logic.js';
import { db, commit, del } from './store.js';
import { t, lang, fmtDay } from './i18n.js';
import * as M from './model.js';
import { h, icon, badge, button, row, card, segmented, sheet, menuSheet, pickSheet, currencySheet, moneyInput, dateInput, decimalInput, textInput, field, choice, toast, confirmSheet } from './ui.js';

/** Показать понятную ошибку вместо молчания. */
export async function guard(fn) {
  try { return await fn(); } catch (e) {
    if (e instanceof M.NoRate) askRate(e.currency); else { console.error(e); toast(t('w_save_failed')); }
    return undefined;
  }
}
function askRate(currency) {
  const inp = decimalInput('');
  const s = sheet(() => [h('p', { class: 'muted' }, t('w_need_rate', currency)), field(t('cur_rate_label', currency, M.base()), inp.el),
    button(t('save'), () => { const v = inp.value(); if (!v || Number(v) <= 0) return; return guard(async () => { await commit([M.manualRate(currency, M.today(), v)]); s.close(); }); })], { title: currency });
}
export const accountIcon = (a) => ({ CASH: ['banknote', '#2F9E55'], CARD: ['credit-card', '#2E86AB'], SAVINGS: ['piggy-bank', '#5E5CE6'] }[a.type] || ['wallet', '#5E5CE6']);
export const pickAccount = (value, onPick, list = M.accounts()) => pickSheet(t('qa_account'), list.map((a) => [a.id, a.name, badge(...accountIcon(a), 36), L.curLabel(a.currency)]), value, onPick);

export function pickGroup(kind, onPick) {
  let k = kind;
  const s = sheet((api) => [segmented([['EXPENSE', t('mode_expenses')], ['INCOME', t('mode_income')]], k, (v) => { k = v; api.redraw(); }),
    h('div', { class: 'grid' }, M.groups(k).map((g) => h('button', { type: 'button', class: 'tile', onclick: () => { s.close(); onPick(g); } }, h('span', { class: 'disc', style: { background: g.color } }, icon(g.icon, 26)), h('span', { class: 'tile-name' }, M.groupName(g)))))], { title: t('qa_new_record') });
}
/** Выбор подкатегории из всех групп. */
export function pickCategory(kind, onPick, title = t('move_title')) {
  const s = sheet(() => M.groups(kind).map((g) => card(h('div', { class: 'cat-head' }, badge(g.icon, g.color, 32), h('b', null, M.groupName(g))),
    h('div', { class: 'chips wrap' }, [M.general(g.id), ...M.cats(g.id)].filter(Boolean).map((c) => h('button', { type: 'button', class: 'chip', onclick: () => { s.close(); onPick(c); } }, icon(c.icon, 18), c.key === 'general' ? t('cat_no_sub') : M.catName(c)))))), { title, full: true });
}

/** Новая запись (group) или правка (tx). */
export function entrySheet({ group, tx, accountId, categoryId }) {
  let g = group || M.byId('groups', M.byId('categories', tx.categoryId)?.groupId) || M.groups(tx.type === 'INCOME' ? 'INCOME' : 'EXPENSE').at(-1);
  let cat = tx ? tx.categoryId : categoryId ?? M.lastCategory(g.id);
  let acc = tx ? M.byId('accounts', tx.accountId) : M.byId('accounts', accountId) || M.defaultAccount();
  let code = tx ? tx.currency : acc && !L.isCrypto(acc.currency) ? acc.currency : M.base();
  let expr = tx ? L.exprFrom(tx.amount, code) : '';
  let day = tx ? L.dayOf(tx.occurredAt) : M.today();
  let note = tx?.note || '';
  const s = sheet((api) => {
    const amount = h('div', { class: 'amount', 'aria-live': 'polite' }), approx = h('div', { class: 'approx' });
    const draw = () => {
      const text = L.exprShow(expr, lang);
      amount.textContent = `${text} ${L.cur(code).symbol}`;
      amount.classList.toggle('long', text.length > 12);
      const v = L.exprMinor(expr, code), other = acc && acc.currency !== code ? acc.currency : M.base() !== code ? M.base() : null, conv = other && v ? M.rateTable().convert(v, code, other, day) : null;
      approx.textContent = /[+−]/.test(expr) ? `= ${M.money(v, code)}` : conv != null ? `≈ ${M.money(conv, other)}` : '';
    };
    const key = (k, label, cls = '', aria) => h('button', { type: 'button', class: `key ${cls}`, 'aria-label': aria, onclick: () => { expr = L.press(expr, k, code); draw(); } }, label);
    const [, dsep] = L.separators(lang);
    const save = async () => {
      const amountMinor = L.exprMinor(expr, code);
      if (!amountMinor) { toast(t('w_enter_amount')); return; }
      const x = { type: g.kind, amount: amountMinor, currency: code, categoryId: cat ?? M.general(g.id)?.id ?? null, accountId: acc?.id ?? null, note: note.trim() || null, occurredAt: tx && L.dayOf(tx.occurredAt) === day ? tx.occurredAt : L.momentFor(day) };
      await guard(async () => {
        const made = tx ? await M.editTx(tx, x) : await M.addTx(x);
        s.close(); changed();
        if (tx) toast(t('w_done')); else toast(t('saved', M.catName(M.byId('categories', made.categoryId)), M.money(made.amount, made.currency)), t('undo'), async () => { await M.removeTx(made.id); changed(); });
      });
    };
    const noteInput = textInput(note, { placeholder: t('qa_comment_hint'), max: 200, oninput: (e) => { note = e.target.value; } });
    const chips = [
      h('button', { type: 'button', class: 'chip', onclick: () => pickAccount(acc?.id, (id) => { const next = M.byId('accounts', id); if (!expr && next && !L.isCrypto(next.currency)) code = next.currency; acc = next; api.redraw(); }) }, icon('wallet', 18), acc ? acc.name : t('qa_account')),
      h('button', { type: 'button', class: 'chip', onclick: () => currencySheet(code, (c) => { const old = L.exprMinor(expr, code); code = c; if (L.cur(c).digits === 0 && /\./.test(expr)) expr = L.exprFrom(L.toMinor(L.toDecimal(old, code), c) ?? 0, c); api.redraw(); }, { crypto: true }) }, icon('coins', 18), L.curLabel(code)),
      h('button', { type: 'button', class: 'chip', onclick: () => pickDay(day, (d) => { day = d; api.redraw(); }) }, icon('calendar', 18), day === M.today() ? t('today') : day === M.today() - 1 ? t('yesterday') : fmtDay(day, { day: 'numeric', month: 'short', year: L.ymd(day).y === L.ymd(M.today()).y ? undefined : 'numeric' })),
      tx && h('button', { type: 'button', class: 'chip', onclick: () => { s.close(); txMenu(M.rich(tx), true); } }, icon('ellipsis', 18), t('more')),
    ];
    draw();
    return h('div', { class: 'entry' },
      h('div', { class: 'entry-head' }, h('button', { type: 'button', class: 'entry-group', onclick: () => pickGroup(g.kind, (n) => { g = n; cat = M.lastCategory(n.id); api.redraw(); }) }, badge(g.icon, g.color, 36), h('b', null, M.groupName(g)), icon('chevron-down', 18)), h('button', { type: 'button', class: 'x', 'aria-label': t('close'), onclick: () => s.close() }, icon('x'))),
      h('div', { class: 'chips' }, M.cats(g.id).map((c) => h('button', { type: 'button', class: `chip ${c.id === cat ? 'on' : ''}`, 'aria-pressed': String(c.id === cat), style: c.id === cat ? { background: g.color, color: '#fff' } : {}, onclick: () => { cat = c.id; api.redraw(); } }, icon(c.icon, 18), M.catName(c)))),
      h('div', { class: 'amount-box' }, amount, approx), h('div', { class: 'note' }, icon('message-square', 20), noteInput), h('div', { class: 'chips' }, chips),
      h('div', { class: 'keys' }, key('1', '1'), key('2', '2'), key('3', '3'), key('⌫', icon('delete', 26), 'k-del', t('erase')), key('4', '4'), key('5', '5'), key('6', '6'), h('div', { class: 'ops' }, key('+', '+', '', t('calc_plus')), key('−', '−', '', t('calc_minus'))),
        key('7', '7'), key('8', '8'), key('9', '9'), h('button', { type: 'button', class: 'key done', onclick: once(save) }, icon('check', 28), h('span', null, t('done'))), L.cur(code).digits ? key('.', dsep) : h('span'), key('0', '0'), key('000', '000')));
  });
}
const once = (fn) => { let busy = false; return async () => { if (busy) return; busy = true; try { await fn(); } finally { busy = false; } }; };
function pickDay(day, onPick) {
  const now = M.today(), d = dateInput(day);
  const s = sheet(() => [h('div', { class: 'chips wrap' }, [[now, 'today'], [now - 1, 'yesterday'], [now - 2, 'day_before_yesterday']].map(([v, k]) => h('button', { type: 'button', class: `chip ${v === day ? 'on' : ''}`, onclick: () => { s.close(); onPick(v); } }, t(k)))), field(t('debt_date'), d.el), button(t('done'), () => { const v = d.value(); if (v != null) { s.close(); onPick(v); } })], { title: t('debt_date') });
}

let changed = () => {};
export const onChanged = (fn) => { changed = fn; };

/** Что сделать с записью. */
export function txMenu(r, fromEdit) {
  const x = r.tx, d = M.describe(r), linked = r.savingsGoalId != null || r.debtId != null;
  const between = r.type === 'TRANSFER' && r.transferKind === 'BETWEEN_ACCOUNTS';
  const top = h('div', { class: 'tx-top' }, badge(d.icon, d.color, 44), h('div', null, h('b', null, M.money(r.amount * (d.sign || 1), r.currency, { sign: d.sign > 0 })), h('div', { class: 'muted' }, [d.sub, fmtDay(r.day, { day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' · '))), linked && h('p', { class: 'muted' }, t('w_linked')));
  menuSheet(d.title, [
    !linked && !fromEdit && ['pencil', t('edit'), () => (between ? transferSheet({ tx: x }) : entrySheet({ tx: x }))],
    !linked && !between && ['repeat', t('tx_repeat'), () => guard(async () => { const made = await M.addTx({ type: x.type, amount: x.amount, currency: x.currency, categoryId: x.categoryId, accountId: x.accountId, note: x.note, accountAmount: x.accountAmount ?? undefined, occurredAt: Date.now() }); changed(); undoable(made); }), t('tx_repeat_hint')],
    !linked && x.type === 'EXPENSE' && ['split', t('split'), () => splitSheet(x)],
    !linked && !between && ['layers', t('tx_move_category'), () => pickCategory(x.type, (c) => guard(async () => { await M.editTx(x, { ...x, categoryId: c.id }); changed(); toast(t('moved_to', M.catName(c)), t('undo'), async () => { await M.restoreTx([x]); changed(); }); }))],
    ['trash-2', t('delete'), () => guard(async () => { const l = await M.removeTx(x.id); changed(); toast(t('deleted'), t('undo'), async () => { await M.restoreTx(l); changed(); }); })],
  ], top);
}
const undoable = (made) => toast(t('saved', M.catName(M.byId('categories', made.categoryId)), M.money(made.amount, made.currency)), t('undo'), async () => { await M.removeTx(made.id); changed(); });
export const quickAdd = (x) => guard(async () => { const made = await M.addTx(x); changed(); undoable(made); });

export function splitSheet(x) {
  pickCategory('EXPENSE', (c) => {
    if (c.id === x.categoryId) return;
    let share = 'half';
    const inp = moneyInput(null, x.currency, { oninput: () => preview() });
    const line = h('p', { class: 'muted' });
    const move = () => (share === 'custom' ? inp.value() || 0 : L.splitShare(share, x.amount));
    const preview = () => { const v = move(); line.textContent = v >= x.amount ? t('split_preview_all', M.catName(c)) : t('split_preview', M.money(x.amount - v, x.currency), M.catName(M.byId('categories', x.categoryId)), M.money(v, x.currency), M.catName(c)); };
    const custom = field(t('split_amount'), inp.el);
    const pick = choice([['quarter', '25%'], ['half', '50%'], ['all', t('split_all')], ['custom', t('split_amount')]], share, (v) => { share = v; custom.hidden = v !== 'custom'; preview(); if (v === 'custom') inp.el.focus(); });
    custom.hidden = true;
    const s = sheet(() => { preview(); return [h('p', null, `${M.money(x.amount, x.currency)} · ${t('split_to', M.catName(c))}`), pick.el, custom, line, button(t('split_move'), () => guard(async () => {
      const v = move();
      if (!(v > 0 && v <= x.amount)) { toast(t('w_enter_amount')); return; }
      const undo = await M.splitTx(x, v, c.id);
      s.close(); changed(); toast(t('split_moved', M.money(v, x.currency), M.catName(c)), t('undo'), async () => { await undo(); changed(); });
    }))]; }, { title: t('split_how_much') });
  }, t('split_where'));
}

export function transferSheet({ tx, fromId, toId } = {}) {
  const list = M.accounts();
  if (!tx && list.length < 2) { toast(t('w_need_account')); return; }
  let from = M.byId('accounts', tx?.accountId ?? fromId) || M.defaultAccount();
  let to = M.byId('accounts', tx?.toAccountId ?? toId) || list.find((a) => a.id !== from.id);
  let touched = tx?.toAmount != null;
  const amount = moneyInput(tx?.amount, tx ? tx.currency : from.currency, { oninput: () => sync() }), got = moneyInput(tx?.toAmount, to?.currency || from.currency, { oninput: () => { touched = true; } });
  const date = dateInput(tx ? L.dayOf(tx.occurredAt) : M.today(), () => sync()), note = textInput(tx?.note, { placeholder: t('qa_comment_hint'), max: 200 });
  const sync = () => { if (touched || !to || to.currency === from.currency) return; const v = amount.value(); const c = v ? M.rateTable().convert(v, from.currency, to.currency, date.value() ?? M.today()) : 0; got.set(c || 0); };
  const s = sheet((api) => {
    const side = (a, label, set) => field(label, h('button', { type: 'button', class: 'input pick', onclick: () => pickAccount(a?.id, (id) => { set(M.byId('accounts', id)); touched = false; amount.setCurrency(from.currency); got.setCurrency(to.currency); sync(); api.redraw(); }) }, a ? `${a.name} · ${L.curLabel(a.currency)}` : t('qa_account'), icon('chevron-down', 18)));
    const cross = to && to.currency !== from.currency;
    return [side(from, t('debt_from_account'), (a) => { if (a.id === to?.id) to = from; from = a; }), side(to, t('debt_to_account'), (a) => { if (a.id === from.id) from = to; to = a; }),
      field(`${t('debt_amount')}, ${L.cur(from.currency).symbol}`, amount.el), cross && field(t('transfer_received', L.cur(to.currency).symbol), got.el, t('transfer_rate_hint')), field(t('debt_date'), date.el), field(t('qa_comment'), note),
      button(t('save'), () => guard(async () => {
        const v = amount.value(), g = cross ? got.value() : null;
        if (!(v > 0)) { toast(t('w_enter_amount')); return; }
        if (!to || to.id === from.id) { toast(t('w_same_account')); return; }
        const day = date.value() ?? M.today();
        const x = { type: 'TRANSFER', transferKind: 'BETWEEN_ACCOUNTS', amount: v, currency: from.currency, accountId: from.id, toAccountId: to.id, note: note.value.trim() || null, occurredAt: tx && L.dayOf(tx.occurredAt) === day ? tx.occurredAt : L.momentFor(day), ...(cross && g > 0 ? { toAmount: g } : {}) };
        const made = tx ? await M.editTx(tx, x) : await M.addTx(x);
        s.close(); changed(); toast(t('transfer_done', M.money(v, from.currency), from.name, to.name), tx ? null : t('undo'), async () => { await commit([del('tx', made.id)]); changed(); });
      })), tx && button(t('delete'), () => { s.close(); txMenu(M.rich(tx), true); }, { kind: 'plain' })];
  }, { title: t('acc_transfer') });
}
export { confirmSheet, row };
