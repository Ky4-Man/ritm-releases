// Каркас: вкладки, «Сегодня», «История», «Отчёты», «Ещё», первый запуск.
import * as L from './logic.js';
import { db, load, commit, put, newId, listen, backup, parseBackup, replaceAll } from './store.js';
import { t, plural, lang, setLang, LANGS, fmtDay, cap } from './i18n.js';
import * as M from './model.js';
import { h, icon, badge, button, row, card, segmented, sheet, menuSheet, pickSheet, currencySheet, moneyInput, dateInput, textInput, field, toast, toggle, confirmSheet, closeSheets, loadIcons, longPress, dayLabel } from './ui.js';
import * as E from './entry.js';
import * as S from './money.js';
import { whatIfScreen } from './whatif.js';

const VERSION = '1.1.0', SUPPORT = 'arvo.app.help@gmail.com';
const root = document.getElementById('app');
const ua = navigator.userAgent, isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let hiddenOverride = null;
const hidden = () => hiddenOverride ?? !!db.settings.hideAmounts;
const veil = (s) => (hidden() ? '•••' : s);

// ---------- вкладки ----------
const TABS = [['today', 'tab_today', 'house', 'tab_today'], ['history', 'tab_history', 'list'], ['add'], ['reports', 'tab_reports', 'chart-pie'], ['more', 'tab_more', 'menu']];
const SCREENS = { accounts: S.accountsScreen, limits: S.limitsScreen, categories: S.categoriesScreen, savings: S.savingsScreen, debts: S.debtsScreen, recurring: S.recurringScreen, whatif: () => whatIfScreen(render), currencies: S.currenciesScreen, settings: settingsScreen, data: dataScreen, about: aboutScreen, privacy: privacyScreen };
const NAMES = { today: () => t('tab_today'), history: () => t('tab_history'), reports: () => t('tab_reports'), more: () => t('tab_more') };
const route = () => { const [a, b] = location.hash.replace(/^#\/?/, '').split('/'); return { tab: NAMES[a] ? a : 'today', sub: a === 'more' && SCREENS[b] ? b : null }; };
const go = (path) => { location.hash = '#/' + path; };
const scrolls = {};
let where = null;

function render() {
  if (!db.settings.ready) return;
  const r = route(), id = r.tab + (r.sub || '');
  const main = document.getElementById('main');
  if (where && main) scrolls[where] = window.scrollY;
  const same = where === id;
  where = id;
  const s = r.sub ? SCREENS[r.sub]() : { today: todayScreen, history: historyScreen, reports: reportsScreen, more: moreScreen }[r.tab]();
  const page = h('main', { id: 'main', class: `page p-${r.sub || r.tab}` }, r.sub && h('button', { type: 'button', class: 'back', onclick: () => (history.length > 1 ? history.back() : go('more')) }, icon('chevron-left', 22), t('back')), s.title && h('h1', null, s.title), s.body);
  const nav = h('nav', { class: 'tabs' }, TABS.map(([k, key, ic]) => (k === 'add'
    ? h('button', { type: 'button', class: 'plus', 'aria-label': t('add_expense'), onclick: () => E.pickGroup('EXPENSE', (g) => E.entrySheet({ group: g })) }, icon('plus', 28))
    : h('button', { type: 'button', class: k === r.tab ? 'on' : '', 'aria-current': k === r.tab ? 'page' : null, onclick: () => { if (route().tab === k && !route().sub) window.scrollTo({ top: 0, behavior: 'smooth' }); else go(k); } }, icon(ic, 24), h('span', null, t(key))))));
  root.replaceChildren(page, nav);
  document.title = 'Arvo';
  fit();
  window.scrollTo(0, same || !r.sub ? scrolls[id] || 0 : 0);
}
/** Крупная сумма всегда в одну строку: длинная — мельче. */
function fit() {
  for (const e of root.querySelectorAll('.main-sum, .hero-mid b, .pocket b')) {
    e.style.fontSize = '';
    let size = parseFloat(getComputedStyle(e).fontSize);
    while (e.scrollWidth > e.clientWidth + 1 && size > 12) { size -= 1; e.style.fontSize = size + 'px'; }
  }
}
addEventListener('resize', fit);
document.fonts.addEventListener('loadingdone', fit);
addEventListener('hashchange', () => { closeSheets(); render(); });
E.onChanged(render); S.onChanged(render);

// ---------- «Сегодня» ----------
let kind = 'EXPENSE';
function txRow(r, note) {
  const d = M.describe(r), planned = r.day > M.today();
  return row({ lead: badge(d.icon, d.color, 42), title: d.title, sub: [planned ? t('tx_planned') : null, note, d.sub].filter(Boolean).join(' · '), cls: planned ? 'planned' : '', onclick: () => E.txMenu(r),
    right: h('span', { class: d.sign > 0 ? 'income' : '' }, M.money(r.amount * (d.sign || 1), r.currency, { sign: d.sign > 0 }), r.currency !== M.base() && h('small', null, `≈ ${M.short(r.amountBase)}`)) });
}
function todayScreen() {
  const o = M.overview(), now = o.now, lim = o.budgets.monthLimit, share = lim ? o.stats.spent / lim : 0;
  const warm = share < 0.6 ? '#4CC47A' : share < 0.85 ? '#E3D52B' : '#F09A3E';
  const daily = db.settings.showDaily !== false && o.can;
  const hero = h('section', { class: 'hero' },
    h('div', { class: 'hero-top' }, h('div', null, h('div', { class: 'cap' }, t('today_spent_today')), h('div', { class: 'main-sum' }, M.short(o.sum.today))),
      h('button', { type: 'button', class: 'pocket', 'aria-label': t(hidden() ? 'show_amounts' : 'hide_amounts'), onclick: () => { hiddenOverride = !hidden(); render(); } }, h('span', null, t('today_money'), icon(hidden() ? 'eye' : 'eye-off', 18)), h('b', null, veil(M.short(o.total))), o.saved > 0 && !hidden() && h('small', null, t('today_in_savings', M.short(o.saved))))),
    h('div', { class: 'hero-mid' }, h('div', null, h('span', null, t('today_spent_week')), h('b', null, M.short(o.sum.week))), h('div', null, h('span', null, t('today_spent_in', fmtDay(now, { month: 'long' }))), h('b', null, M.short(o.sum.month)))),
    lim ? [h('span', { class: 'bar hero-bar' }, h('i', { style: { width: `${Math.min(100, share * 100)}%`, background: warm } })), h('div', { class: 'hero-foot' }, h('span', null, o.stats.spent <= lim ? t('today_limit_left', M.short(lim - o.stats.spent), M.short(lim)) : t('today_limit_over', M.short(o.stats.spent - lim))), h('span', null, plural('days_left', L.daysLeftInMonth(now))))]
      : o.sum.prevToDate > 0 && h('div', { class: 'hero-foot' }, t('today_last_month', M.short(o.sum.prevToDate))),
    daily && h('div', { class: 'hero-can' }, o.can.today >= 0 ? t('today_can_more', M.short(o.can.today)) : t('today_over_plan', M.short(-o.can.today))));
  const accs = h('div', { class: 'accs' }, o.cards.map(({ account: a, balance, inBase }) => longPress(h('button', { type: 'button', class: `acc ${a.id === M.defaultAccount()?.id ? 'on' : ''}`, 'aria-pressed': String(a.id === M.defaultAccount()?.id) }, h('span', { class: 'acc-name' }, badge(...E.accountIcon(a), 28), a.name), h('b', null, veil(M.short(balance, a.currency))), a.currency !== M.base() && inBase != null && h('small', null, veil(`≈ ${M.short(inBase)}`))),
    () => commit([], { defaultAccountId: a.id }).then(render), () => accountMenu(a))), h('button', { type: 'button', class: 'acc plus-acc', 'aria-label': t('acc_add'), onclick: () => S.accountSheet(null) }, icon('plus', 24)));
  const freq = kind === 'EXPENSE' ? L.frequent(db.tx, Date.now()).map((f) => ({ f, r: M.rich({ ...f, occurredAt: 0 }) })).filter((x) => x.r.cat && x.r.group) : [];
  const list = M.groups(kind), recent = o.rows.filter((r) => r.type === kind && r.day <= now).slice(0, 5);
  return { title: null, body: [hero, notices(o), accs,
    freq.length > 0 && [h('div', { class: 'label' }, t('today_frequent')), h('div', { class: 'chips' }, freq.map(({ f, r }) => h('button', { type: 'button', class: 'chip big-chip', onclick: once(() => E.quickAdd({ type: 'EXPENSE', amount: f.amount, currency: f.currency, categoryId: f.categoryId, accountId: M.defaultAccount()?.id, occurredAt: Date.now() })) }, h('span', { style: { color: r.group.color }, class: 'ic' }, icon(r.cat.icon, 20)), M.catName(r.cat), h('b', null, M.money(f.amount, f.currency)))))],
    segmented([['EXPENSE', t('mode_expenses')], ['INCOME', t('mode_income')]], kind, (v) => { kind = v; render(); }),
    h('div', { class: 'grid' }, list.map((g) => {
      const v = (kind === 'EXPENSE' ? o.stats.byGroup : o.stats.incomeByGroup)[g.id] || 0, b = kind === 'EXPENSE' ? o.budgets.byGroup[g.id] : null, name = M.groupName(g);
      return longPress(h('button', { type: 'button', class: 'tile', 'aria-label': b ? t('a11y_group_budget', name, M.short(v), M.short(b)) : t(kind === 'EXPENSE' ? 'a11y_group' : 'a11y_group_income', name, M.short(v)) }, h('span', { class: `disc ${b ? 'ring' : ''}`, style: { background: g.color, '--p': `${Math.min(100, b ? (v / b) * 100 : 0)}%`, '--c': g.color } }, h('span', { class: 'disc-in', style: { background: g.color } }, icon(g.icon, 28))), h('span', { class: 'tile-name' }, name), h('span', { class: 'tile-sum' }, v ? M.short(v) : '\u00a0')),
        () => E.entrySheet({ group: g }), () => groupMenu(g, o, v, b));
    })),
    h('div', { class: 'line head' }, h('h2', null, t('today_recent')), h('button', { type: 'button', class: 'link', onclick: () => { resetFilter(); go('history'); } }, t('all'))),
    recent.length ? card(recent.map((r) => txRow(r, r.day === now ? t('today') : r.day === now - 1 ? t('yesterday') : fmtDay(r.day)))) : h('p', { class: 'empty' }, t(kind === 'EXPENSE' ? 'today_empty' : 'today_empty_income'))] };
}
const once = (fn) => { let busy = false; return async () => { if (busy) return; busy = true; try { await fn(); } finally { busy = false; } }; };
function notices(o) {
  const out = [], note = (ic, text, ...actions) => out.push(h('div', { class: 'notice' }, icon(ic, 22), h('div', null, h('p', null, text), h('div', { class: 'notice-act' }, actions.map(([label, fn]) => h('button', { type: 'button', class: 'link', onclick: once(fn) }, label))))));
  const due = db.recurring.find((r) => L.recurringPending(r, o.now));
  if (due) note('repeat', t('rec_due_line', due.name, M.money(due.amount, due.currency)), [t('rec_record'), () => S.recordRecurring(due)], [t('rec_skip'), () => S.skipRecurring(due)]);
  const late = db.debts.find((d) => d.dueDay != null && d.dueDay < o.now && !M.debtState(d).closed);
  if (late) note('handshake', t(late.direction === 'LENT' ? 'today_debt_overdue_lent' : 'today_debt_overdue_mine', late.person, M.money(M.debtState(late).totalLeft, late.currency)), [t('rec_open'), () => S.debtSheet(late.id)]);
  const fresh = db.tx.filter((x) => x.createdAt > (db.settings.lastBackup || 0)).length;
  if (fresh >= 30 && Date.now() - Math.max(db.settings.lastBackup || 0, db.settings.backupLater || 0) > 14 * 86400e3) note('download', t('w_backup_remind'), [t('backup_save'), saveBackup], [t('later'), () => commit([], { backupLater: Date.now() }).then(render)]);
  return out;
}
function accountMenu(a) {
  const c = L.balances([a], db.tx, M.today() + 1)[a.id];
  menuSheet(a.name, [['arrow-down-left', t('am_income'), () => E.pickGroup('INCOME', (g) => E.entrySheet({ group: g, accountId: a.id }))], ['arrow-up-right', t('am_expense'), () => E.pickGroup('EXPENSE', (g) => E.entrySheet({ group: g, accountId: a.id }))], ['arrow-left-right', t('am_transfer'), () => E.transferSheet({ fromId: a.id })], ['list', t('am_history'), () => { resetFilter(); filter.account = a.id; go('history'); }], ['pencil', t('am_edit'), () => S.accountSheet(a)]], h('div', { class: 'big' }, M.money(c, a.currency)));
}
function groupMenu(g, o, v, b) {
  const last = o.rows.find((r) => r.groupId === g.id && r.type !== 'TRANSFER' && r.savingsGoalId == null && r.debtId == null);
  menuSheet(M.groupName(g), [last && ['repeat', t('gm_repeat', M.catName(last.cat), M.money(last.amount, last.currency)), () => E.quickAdd({ type: last.type, amount: last.amount, currency: last.currency, categoryId: last.categoryId, accountId: last.accountId, note: last.note, occurredAt: Date.now() })], ['list', t('gm_history'), () => { resetFilter(); filter.group = g.id; go('history'); }], g.kind === 'EXPENSE' && ['target', t('gm_limit'), () => S.groupLimitSheet(g)], ['pencil', t('gm_edit'), () => S.groupSheet(g)]],
    h('p', { class: 'muted' }, b ? t('gm_spent_of', M.short(v), M.short(b)) : t('gm_spent', M.short(v))));
}

// ---------- «История» ----------
let filter = {};
const resetFilter = () => { filter = { q: '', type: null, group: null, account: null, limit: 100 }; };
resetFilter();
function historyScreen() {
  const list = h('div'), box = h('div', { class: 'chips' });
  const draw = () => {
    const q = filter.q.trim().toLocaleLowerCase(lang), num = q.replace(/[\s\u00a0]/g, '').replace(',', '.');
    const rows = M.richAll().filter((r) => (!filter.type || r.type === filter.type) && (!filter.group || r.groupId === filter.group) && (!filter.account || r.accountId === filter.account || r.toAccountId === filter.account)
      && (!q || [r.note, M.catName(r.cat), r.group && M.groupName(r.group), M.describe(r).title, M.describe(r).sub].some((s) => s && s.toLocaleLowerCase(lang).includes(q)) || (/^[\d.]+$/.test(num) && L.toDecimal(r.amount, r.currency).startsWith(num))));
    const any = filter.type || filter.group || filter.account;
    box.replaceChildren(...[h('button', { type: 'button', class: `chip ${filter.type ? 'on' : ''}`, onclick: () => pickSheet(t('ex_type'), [[null, t('history_all_types')], ['EXPENSE', t('mode_expenses')], ['INCOME', t('mode_income')], ['TRANSFER', t('history_transfers')]], filter.type, (v) => { filter.type = v; draw(); }) }, icon('funnel', 18), filter.type ? t({ EXPENSE: 'mode_expenses', INCOME: 'mode_income', TRANSFER: 'history_transfers' }[filter.type]) : t('history_all_types')),
      h('button', { type: 'button', class: `chip ${filter.group ? 'on' : ''}`, onclick: () => pickSheet(t('history_group'), [[null, t('history_all_groups'), badge('layers', '#8E8E93', 36)], ...[...M.groups('EXPENSE'), ...M.groups('INCOME')].map((g) => [g.id, M.groupName(g), badge(g.icon, g.color, 36)])], filter.group, (v) => { filter.group = v; draw(); }) }, icon('layers', 18), filter.group ? M.groupName(M.byId('groups', filter.group)) : t('history_group')),
      h('button', { type: 'button', class: `chip ${filter.account ? 'on' : ''}`, onclick: () => pickSheet(t('qa_account'), [[null, t('history_all_accounts')], ...M.accounts().map((a) => [a.id, a.name, badge(...E.accountIcon(a), 36)])], filter.account, (v) => { filter.account = v; draw(); }) }, icon('wallet', 18), filter.account ? M.byId('accounts', filter.account)?.name : t('qa_account')), any && h('button', { type: 'button', class: 'chip', onclick: () => { const q0 = filter.q; resetFilter(); filter.q = q0; draw(); } }, icon('x', 18), t('reset'))].filter(Boolean));
    if (!rows.length) { list.replaceChildren(h('p', { class: 'empty' }, db.tx.length ? t('history_nothing_found') : t('history_empty'))); return; }
    const shown = rows.slice(0, filter.limit), days = new Map(), sum = (l, type) => l.filter((r) => r.type === type).reduce((a, r) => a + r.amountBase, 0);
    shown.forEach((r) => { if (!days.has(r.day)) days.set(r.day, []); days.get(r.day).push(r); });
    const parts = [];
    if (any || q) parts.push(h('p', { class: 'muted' }, [plural('history_found', rows.length), sum(rows, 'EXPENSE') ? t('history_found_spent', M.short(sum(rows, 'EXPENSE'))) : null, sum(rows, 'INCOME') ? t('history_found_income', M.short(sum(rows, 'INCOME'))) : null].filter(Boolean).join(' · ')));
    for (const [day, l] of days) { const e = sum(rows.filter((r) => r.day === day), 'EXPENSE'); parts.push(h('div', { class: 'line day' }, h('b', null, cap(dayLabel(day, M.today()))), h('span', { class: 'muted' }, e ? M.short(-e) : '')), card(l.map((r) => txRow(r)))); }
    if (rows.length > shown.length) parts.push(button(t('rep2_show_all'), () => { filter.limit += 300; draw(); }, { kind: 'plain' }));
    list.replaceChildren(...parts);
  };
  draw();
  return { title: t('tab_history'), body: [textInput(filter.q, { placeholder: t('history_search'), oninput: (e) => { filter.q = e.target.value; draw(); } }), box, list] };
}

// ---------- «Отчёты» ----------
let rep = null, repMode = 'EXPENSE', repAll = false;
const monthName = (day) => cap(fmtDay(day, L.ymd(day).y === L.ymd(M.today()).y ? { month: 'long' } : { month: 'long', year: 'numeric' }));
const repTitle = (p) => (p.kind === 'year' ? String(L.ymd(p.start).y) : p.kind === 'month' ? monthName(p.start) : `${fmtDay(p.start, { day: 'numeric', month: 'short' })} – ${fmtDay(p.end - 1, { day: 'numeric', month: 'short' })}`);
function reportsScreen() {
  const now = M.today();
  if (!rep) rep = L.period('month', now, M.firstDow());
  const all = M.richAll().filter((r) => r.type !== 'TRANSFER'), rows = all.filter((r) => r.day <= now), first = rows.length ? rows[rows.length - 1].day : null;
  const r = L.report(rows, rep, repMode, now, first), max = Math.max(1, ...r.bars.map((b) => Math.max(b.amount, b.second))), last = rep.start > now || now < rep.end;
  const more = (d) => (Math.abs(d) * 50 < Math.max(r.usual, 1) ? t('rep3_same') : d > 0 ? t('rep3_more', M.short(d)) : t('rep3_less', M.short(-d)));
  const label = (b, i) => (rep.kind === 'week' ? fmtDay(b.start, { weekday: 'short' }) : rep.kind === 'year' ? fmtDay(b.start, { month: 'narrow' }) : i % 7 === 0 || b.current ? (b.current || !r.bars.some((x, j) => x.current && Math.abs(j - i) < 3) ? L.ymd(b.start).d : '') : '');
  const open = (b) => { if (b.future || !(b.amount || b.second)) return; if (rep.kind === 'year') { rep = L.period('month', b.start); render(); } else recordsSheet(cap(fmtDay(b.start, { day: 'numeric', month: 'long', weekday: 'long' })), all.filter((x) => x.day === b.start && (repMode === 'TOTAL' || x.type === repMode))); };
  const head = h('section', { class: 'rep-head' }, h('h1', null, t('tab_reports')),
    h('div', { class: 'line' }, h('div', { class: 'rep-nav' }, h('button', { type: 'button', 'aria-label': t('prev_period'), onclick: () => { rep = L.shift(rep, -1); render(); } }, icon('chevron-left', 22)), h('b', null, repTitle(rep)), h('button', { type: 'button', 'aria-label': t('next_period'), disabled: last, onclick: () => { rep = L.shift(rep, 1); render(); } }, icon('chevron-right', 22))),
      segmented([['week', t('rep3_wk')], ['month', t('rep3_mo')], ['year', t('rep3_yr')]], rep.kind, (v) => { rep = L.period(v, now >= rep.start && now < rep.end ? now : rep.start, M.firstDow()); render(); }, 'dark')),
    segmented([['EXPENSE', t('rep3_expenses')], ['INCOME', t('rep3_incomes')], ['TOTAL', t('rep3_total')]], repMode, (v) => { repMode = v; repAll = false; render(); }, 'dark wide'),
    h('div', { class: 'cap' }, t({ EXPENSE: 'rep_spent', INCOME: 'rep3_received', TOTAL: 'rep3_left' }[repMode])), h('div', { class: 'main-sum' }, M.short(r.total)),
    h('div', { class: 'rep-vs' }, repMode === 'TOTAL' ? t('rep3_total_line', M.short(r.income), M.short(r.spent)) : r.compared && (r.usual || r.total) ? more(r.total - r.usual) : t('rep3_no_usual')),
    h('div', { class: `bars ${rep.kind}` }, r.bars.map((b, i) => h('button', { type: 'button', class: `col ${b.current ? 'now' : ''}`, 'aria-label': `${fmtDay(b.start)}: ${M.short(b.amount)}`, onclick: () => open(b) }, h('span', { class: 'pair' }, h('i', { style: { height: `${b.amount ? Math.max(2, (b.amount / max) * 100) : 0}%` } }), repMode === 'TOTAL' && h('i', { class: 'second', style: { height: `${b.second ? Math.max(2, (b.second / max) * 100) : 0}%` } })), h('span', { class: 'tick' }, label(b, i))))),
    h('p', { class: 'rep-note' }, repMode === 'TOTAL' ? t('rep3_note_total') : [r.usual && r.active ? t(repMode === 'INCOME' ? 'rep3_note_income_now' : 'rep3_note_usual_now', M.short(r.usual)) : r.usualFull ? t(repMode === 'INCOME' ? 'rep3_note_income_full' : 'rep3_note_usual_full', M.short(r.usualFull)) : null, r.forecast ? t('rep3_note_forecast', M.short(r.forecast)) : null].filter(Boolean).join(' ')));
  const top = Math.max(1, ...r.lines.map((x) => x.amount)), shown = repAll ? r.lines : r.lines.slice(0, 6), days = r.active ? now - rep.start + 1 : rep.end - rep.start;
  const lines = repMode !== 'TOTAL' && card(h('div', { class: 'line' }, h('h2', null, t(repMode === 'INCOME' ? 'rep3_sources' : 'rep3_where')), r.lines.length > 6 && h('button', { type: 'button', class: 'link', onclick: () => { repAll = !repAll; render(); } }, t(repAll ? 'rep3_collapse' : 'rep3_all'))),
    shown.length ? shown.map((x) => { const c = repMode === 'INCOME' ? M.byId('categories', x.id) : null, g = c ? M.byId('groups', c.groupId) : M.byId('groups', x.id), d = x.amount - x.usual; return h('button', { type: 'button', class: 'rep-line', onclick: () => drill(repMode === 'INCOME' ? { categoryId: x.id } : { groupId: x.id }, rows) }, badge(c?.icon || g?.icon, g?.color, 36), h('span', { class: 'rep-line-main' }, h('span', { class: 'line' }, h('span', null, c ? M.catName(c) : M.groupName(g)), h('b', null, M.short(x.amount))), h('span', { class: 'bar' }, h('i', { style: { width: `${(x.amount / top) * 100}%`, background: g?.color } })), r.compared && h('span', { class: `row-sub ${repMode === 'EXPENSE' && Math.abs(d) * 50 >= Math.max(x.usual, 1) ? (d > 0 ? 'up' : 'down') : ''}` }, Math.abs(d) * 50 < Math.max(x.usual, 1) ? t('rep3_same') : d > 0 ? t('rep3_more', M.short(d)) : t('rep3_less', M.short(-d))))); }) : h('p', { class: 'empty' }, t(repMode === 'INCOME' ? 'rep3_no_income' : 'rep_period_empty')));
  const big = repMode === 'EXPENSE' ? rows.filter((x) => x.type === 'EXPENSE' && x.day >= rep.start && x.day < rep.end).sort((a, b) => b.amountBase - a.amountBase).slice(0, 5) : [];
  return { title: null, body: [head, lines, repMode === 'EXPENSE' && r.total > 0 && rep.kind !== 'year' && card(row({ lead: badge('calendar', '#5E5CE6', 36), title: t('rep_per_day_line', M.short(L.avg(r.total, days))) })),
    big.length > 0 && card(h('h2', null, t('rep_biggest_list')), big.map((x) => txRow(x, fmtDay(x.day))))] };
}
function recordsSheet(title, list) { sheet(() => (list.length ? [h('p', { class: 'muted' }, `${plural('rep3_records', list.length)} · ${M.short(list.reduce((a, r) => a + (r.type === 'INCOME' ? r.amountBase : -r.amountBase), 0))}`), card(list.slice(0, 200).map((r) => { const d = M.describe(r); return row({ lead: badge(d.icon, d.color, 40), title: d.title, sub: [fmtDay(r.day), d.sub].filter(Boolean).join(' · '), right: M.money(r.amount * (d.sign || 1), r.currency, { sign: d.sign > 0 }), onclick: () => { closeSheets(); E.txMenu(r); } }); }))] : h('p', { class: 'empty' }, t('w_no_records'))), { title, full: true }); }
function drill({ groupId, categoryId }, rows) {
  const p = rep, c = M.byId('categories', categoryId), g = M.byId('groups', groupId ?? c?.groupId), mine = rows.filter((r) => (categoryId ? r.categoryId === categoryId : r.groupId === groupId)), inside = mine.filter((r) => r.day >= p.start && r.day < p.end), sum = (l) => l.reduce((a, r) => a + r.amountBase, 0);
  const m0 = L.period('month', Math.min(p.end - 1, M.today())), months = Array.from({ length: 8 }, (_, i) => L.shift(m0, i - 7)).map((w) => ({ w, v: sum(mine.filter((r) => r.day >= w.start && r.day < w.end)) })), max = Math.max(1, ...months.map((x) => x.v));
  const subs = categoryId ? [] : [...new Set(inside.map((r) => r.categoryId))].map((id) => ({ c: M.byId('categories', id), v: sum(inside.filter((r) => r.categoryId === id)) })).sort((a, b) => b.v - a.v);
  const s = sheet(() => [h('div', { class: 'muted' }, repTitle(p)), h('div', { class: 'big' }, M.short(sum(inside))),
    h('div', { class: 'bars month-bars' }, months.map((x) => h('div', { class: 'col' }, h('span', { class: 'pair' }, h('i', { style: { height: `${x.v ? Math.max(2, (x.v / max) * 100) : 0}%`, background: g?.color } })), h('span', { class: 'tick' }, fmtDay(x.w.start, { month: 'short' }).replace('.', '').slice(0, 4))))),
    subs.length > 0 && card(h('h2', null, t('rep3_subs')), subs.map((x) => row({ lead: h('span', { class: 'lead-ic', style: { color: g?.color } }, icon(x.c?.icon || 'ellipsis', 22)), title: x.c?.key === 'general' ? t('cat_no_sub') : M.catName(x.c), right: M.short(x.v), onclick: () => recordsSheet(M.catName(x.c), inside.filter((r) => r.categoryId === x.c?.id)) }))),
    button(t('rep3_all_records'), () => recordsSheet(c ? M.catName(c) : M.groupName(g), inside), { kind: 'plain', ic: 'list' }), g?.kind === 'EXPENSE' && button(t('rep3_put_limit'), () => { s.close(); S.groupLimitSheet(g); }, { kind: 'plain', ic: 'target' })], { title: c ? M.catName(c) : M.groupName(g), full: true });
}

// ---------- «Ещё» ----------
function moreScreen() {
  const tile = (ic, key, color, path) => h('button', { type: 'button', class: 'more-tile', onclick: () => go('more/' + path) }, badge(ic, color, 40), h('span', null, t(key)));
  const line = (ic, title, sub, path) => row({ lead: badge(ic, '#5E5CE6', 36), title, sub, chevron: true, onclick: () => go('more/' + path) });
  return { title: t('tab_more'), body: [h('div', { class: 'more-grid' }, tile('wallet', 'tile_accounts', '#5E5CE6', 'accounts'), tile('target', 'tile_limits', '#E8833A', 'limits'), tile('layers', 'tile_categories', '#D94F70', 'categories'), tile('piggy-bank', 'tile_savings', '#2F9E55', 'savings'), tile('handshake', 'tile_debts', '#2E86AB', 'debts'), tile('repeat', 'tile_recurring', '#3A9FA0', 'recurring'), tile('calculator', 'tile_whatif', '#5E5CE6', 'whatif')),
    card(line('download', t('more_backup'), db.settings.lastBackup ? t('w_backup_last', new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long' }).format(db.settings.lastBackup)) : t('w_backup_never'), 'data'), line('settings', t('settings_title'), null, 'settings'), line('coins', t('currencies_title'), M.base(), 'currencies'), line('info', t('about_title'), null, 'about'), isIos && !standalone && row({ lead: badge('smartphone', '#5E5CE6', 36), title: t('w_install_row'), chevron: true, onclick: installSheet })),
    h('p', { class: 'foot' }, t('w_footer', VERSION))] };
}
function settingsScreen() {
  const s = db.settings, set = (x) => commit([], x).then(() => { applyTheme(); render(); });
  const income = () => { const i = moneyInput(s.monthlyIncome, M.base()); const sh = sheet(() => [h('p', { class: 'muted' }, t('onb_income_hint')), field(`${t('set_income')}, ${L.cur(M.base()).symbol}`, i.el), button(t('save'), async () => { await set({ monthlyIncome: i.value() || 0 }); sh.close(); })], { title: t('set_income') }); };
  const themes = { system: t('theme_system'), light: t('theme_light'), dark: t('theme_dark') };
  return { title: t('settings_title'), body: [card(row({ title: t('set_income'), right: s.monthlyIncome ? M.money(s.monthlyIncome) : t('not_set'), chevron: true, onclick: income }), toggle(t('set_show_daily'), null, s.showDaily !== false, (v) => set({ showDaily: v })), toggle(t('set_hide_amounts'), t('set_hide_amounts_hint'), !!s.hideAmounts, (v) => { hiddenOverride = null; set({ hideAmounts: v }); })),
    card(row({ title: t('set_theme'), right: themes[s.theme || 'system'], chevron: true, onclick: () => pickSheet(t('set_theme'), Object.entries(themes), s.theme || 'system', (v) => set({ theme: v })) }), row({ title: t('w_language'), right: s.lang ? LANGS[s.lang] : t('w_lang_auto'), chevron: true, onclick: () => pickSheet(t('w_language'), [[null, t('w_lang_auto')], ...Object.entries(LANGS)], s.lang || null, async (v) => { await setLang(v); await set({ lang: v }); }) }))] };
}
function dataScreen() {
  return { title: t('more_backup'), body: [h('p', { class: 'muted' }, t('w_backup_hint')), card(h('div', { class: 'muted' }, db.settings.lastBackup ? t('w_backup_last', new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeStyle: 'short' }).format(db.settings.lastBackup)) : t('w_backup_never'))), button(t('backup_save'), saveBackup, { ic: 'download' }), button(t('backup_restore'), restore, { kind: 'plain', ic: 'upload' }),
    card(row({ lead: badge('file-spreadsheet', '#2F9E55', 36), title: t('ex_csv'), sub: t('ex_csv_hint'), chevron: true, onclick: saveCsv })),
    button(t('w_erase'), () => confirmSheet(t('w_erase'), t('w_erase_text'), t('w_erase'), async () => { await replaceAll({}); location.hash = ''; location.reload(); }), { kind: 'plain', ic: 'trash-2' })] };
}
function aboutScreen() {
  return { title: null, body: [h('div', { class: 'about' }, h('img', { src: 'icons/apple-touch-icon.png', alt: '', width: 84, height: 84 }), h('h1', null, 'Arvo'), h('p', { class: 'muted' }, t('about_tagline')), h('p', { class: 'muted' }, t('about_version', VERSION))), card(h('b', null, t('about_promise_title')), h('p', null, t('w_privacy')), h('p', null, t('about_promise_3'))),
    card(row({ title: t('about_privacy'), chevron: true, onclick: () => go('more/privacy') }), h('a', { class: 'row', href: `mailto:${SUPPORT}?subject=Arvo%20web%20${VERSION}` }, h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, t('about_support')), h('span', { class: 'row-sub' }, SUPPORT)))),
    card(h('p', { class: 'muted' }, t('w_android_only'))), card(h('b', null, t('about_licenses')), h('p', { class: 'muted pre' }, t('w_licenses')))] };
}
function privacyScreen() { return { title: t('about_privacy'), body: [card(t('w_policy').split('\n').map((p) => h('p', null, p)))] }; }

// ---------- файлы ----------
async function shareFile(name, type, text) {
  const file = new File([text], name, { type });
  // На iPhone — меню «Поделиться» («Сохранить в Файлы»): скачивание из значка на экране «Домой» ненадёжно.
  if (isIos && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = h('a', { href: URL.createObjectURL(file), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
async function saveBackup() {
  const now = Date.now();
  if (!await shareFile(`Arvo-${L.isoDay(M.today())}.json`, 'application/json', backup(now))) return;
  await commit([], { lastBackup: now }); render(); toast(t('backup_saved'));
}
const csvCell = (v) => { const s = v == null ? '' : String(v); return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** Те же колонки, что в выгрузке Android: файл потом загружается в приложение. */
async function saveCsv() {
  const types = { EXPENSE: t('ex_expense'), INCOME: t('ex_income'), TRANSFER: t('ex_transfer') };
  const head = [t('debt_date'), t('ex_type'), t('debt_amount'), t('ex_currency'), `${t('ex_amount_base')} (${M.base()})`, t('history_group'), t('ex_category'), t('qa_account'), t('qa_note')];
  const rows = M.richAll().reverse().map((r) => [L.isoDay(r.day), types[r.type], L.toDecimal(r.amount, r.currency), r.currency, L.toDecimal(r.amountBase, M.base()), r.type === 'TRANSFER' ? M.describe(r).title : r.group && M.groupName(r.group), r.type === 'TRANSFER' || r.categoryKey === 'general' ? '' : M.catName(r.cat), M.byId('accounts', r.accountId)?.name, r.note]);
  await shareFile(`Arvo-${L.isoDay(M.today())}.csv`, 'text/csv', '\ufeff' + [head, ...rows].map((l) => l.map(csvCell).join(',')).join('\r\n'));
}
function restore() {
  const i = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = i.files[0]; i.remove();
    if (!f) return;
    let data;
    try { data = parseBackup(await f.text()); } catch (e) { toast(t({ newer: 'backup_newer', broken: 'backup_broken' }[e.message] || 'backup_not_arvo')); return; }
    const run = async () => { try { await replaceAll(data); } catch (e) { console.error(e); toast(t('backup_broken')); return; } await setLang(db.settings.lang); applyTheme(); closeSheets(); go('today'); render(); toast(t('w_restored')); M.refreshRates().then((ok) => ok && render()); };
    if (db.settings.ready) confirmSheet(t('backup_restore'), t('w_restore_confirm'), t('backup_restore_go'), run); else await run();
  } });
  document.body.append(i); i.click();
}

// ---------- тема ----------
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const th = db.settings.theme || 'system', dark = th === 'dark' || (th === 'system' && darkMq.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = dark ? '#000000' : '#F5F5F7';
}
darkMq.addEventListener('change', applyTheme);

// ---------- первый запуск ----------
const installSteps = () => h('ol', { class: 'steps' }, h('li', null, h('span', null, t('w_install_1')), icon('ios-share', 28)), h('li', null, h('span', null, t('w_install_2')), icon('ios-add', 28)), h('li', null, h('span', null, t('w_install_3'))));
const installSheet = () => sheet(() => [h('p', null, t('w_install_text')), installSteps(), h('p', { class: 'muted' }, t('w_install_safari')), db.tx.length > 0 && h('p', { class: 'muted' }, t('w_install_move'))], { title: t('w_install_row') });
function welcome() {
  const page = (...k) => root.replaceChildren(h('main', { class: 'page onb' }, ...k));
  const logo = () => h('img', { src: 'icons/apple-touch-icon.png', alt: '', width: 84, height: 84, class: 'logo' });
  let code = L.defaultCurrency(navigator.language), accs = [{ type: 'CARD', name: t('account_card'), v: 0 }, { type: 'CASH', name: t('account_cash'), v: 0 }];
  const install = () => page(logo(), h('h1', null, t('w_install_title')), h('p', null, t('w_install_text')), installSteps(), h('p', { class: 'muted' }, t('w_install_safari')), h('p', { class: 'muted' }, t('w_install_first')), button(t('w_install_skip'), start, { kind: 'plain' }));
  const start = () => page(logo(), h('h1', null, 'Arvo'), h('p', { class: 'lead' }, t('onb_tagline')), h('p', { class: 'muted' }, t('w_privacy')), button(t('onb_start'), currency), button(t('backup_restore'), restore, { kind: 'plain' }));
  const currency = () => page(h('h1', null, t('onb_currency_title')), h('p', { class: 'muted' }, t('onb_currency_hint')), card(row({ lead: h('span', { class: 'cur-sym' }, L.cur(code).symbol), title: code, sub: new Intl.DisplayNames([lang], { type: 'currency' }).of(code), chevron: true, onclick: () => currencySheet(code, (c) => { code = c; currency(); }) })), button(t('next'), wallets), button(t('back'), start, { kind: 'plain' }));
  const wallets = () => { const f = accs.map((a) => [a, moneyInput(a.v, code, { allowNegative: true, oninput: (v) => { a.v = v || 0; } })]); page(h('h1', null, t('onb_accounts_title')), h('p', { class: 'muted' }, t('onb_accounts_hint')), f.map(([a, i]) => field(`${a.name}, ${L.cur(code).symbol}`, i.el)), button(t('next'), income), button(t('back'), currency, { kind: 'plain' })); };
  const income = () => {
    const i = moneyInput(0, code);
    const finish = async (v) => {
      const list = accs.map((a, k) => ({ id: newId(), name: a.name, currency: code, initialBalance: a.v, type: a.type, sortOrder: k, archived: false }));
      try { await commit([...M.defaultCatalog(), ...list.map((a) => put('accounts', a))], { ready: true, baseCurrency: code, monthlyIncome: v, defaultAccountId: list[0].id, theme: 'system', lang: null, hideAmounts: false, showDaily: true, lastBackup: 0, lastRates: 0, latest: null }); } catch (e) { console.error(e); toast(t('w_save_failed')); return; }
      navigator.storage?.persist?.().catch(() => {});
      go('today'); render(); M.refreshRates(true);
    };
    page(h('h1', null, t('onb_income_title')), h('p', { class: 'muted' }, t('onb_income_hint')), field(`${t('w_income_opt')}, ${L.cur(code).symbol}`, i.el), button(t('done'), () => finish(i.value() || 0)), button(t('skip'), () => finish(0), { kind: 'plain' }));
  };
  if (isIos && !standalone) install(); else start();
}

// ---------- запуск ----------
async function boot() {
  await Promise.all([loadIcons(), setLang(null)]);
  try { await load(); } catch (e) { console.error(e); root.replaceChildren(h('main', { class: 'page onb' }, h('p', { class: 'lead' }, t('w_storage_off')))); return; }
  if (db.settings.lang) await setLang(db.settings.lang);
  applyTheme();
  listen(() => { applyTheme(); render(); }, () => root.replaceChildren(h('main', { class: 'page onb' }, h('p', { class: 'lead' }, t('w_other_tab')))));
  if (db.settings.ready) { render(); M.refreshRates().then((ok) => ok && !document.querySelector('.sheet') && render()); } else welcome();
  // Приложение долго было свёрнуто: наступил новый день — пересчитать.
  let day = M.today();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenOverride = null; return; } if (db.settings.ready && M.today() !== day) { day = M.today(); rep = null; if (!document.querySelector('.sheet')) render(); } });
  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.register('./sw.js').catch(() => null);
    // Значок на экране «Домой» может жить свёрнутым неделями: за новой версией заглядываем раз в час при возврате.
    let checked = Date.now();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && reg && Date.now() - checked > 3600e3) { checked = Date.now(); reg.update().catch(() => {}); } });
  }
}
boot();
