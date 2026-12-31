// «Что если купить?» — как покупка изменит остаток к концу месяца. Расчёт — logic.js (тот же, что в Android: feature/whatif). Ничего не записывает.
import * as L from './logic.js';
import * as M from './model.js';
import { db, commit } from './store.js';
import { t, plural } from './i18n.js';
import { h, button, card, field, moneyInput, segmented } from './ui.js';

const MONTHS = [1, 3, 6, 12], TONE = { easy: '#2F9E55', tight: '#E8833A', no: '#D94F4F' };
let price = 0, part = 0;

export function whatIfScreen(render) {
  const o = M.overview(), title = t('wi_title');
  if (!o.can) {
    const i = moneyInput(0, M.base());
    return { title, body: [card(h('p', null, t('wi_no_income')), field(`${t('set_income')}, ${L.cur(M.base()).symbol}`, i.el), button(t('save'), async () => { if (i.value() > 0) { await commit([], { monthlyIncome: i.value() }); render(); } }))] };
  }
  const now = o.now, rows = o.rows.filter((r) => r.type === 'EXPENSE' && r.day >= now - 60), days = L.daysLeftInMonth(now);
  const daily = []; if (rows.length) for (let d = Math.min(...rows.map((r) => r.day)); d < now; d++) daily.push(rows.reduce((s, r) => s + (r.day === d ? r.amountBase : 0), 0));
  const pace = L.pace(daily), spare = o.can.budget - pace * L.daysLeftInMonth(L.monthStart(now)), out = h('div', null);
  const signed = (v) => (v < 0 ? '−' : '') + M.money(Math.abs(v));
  const line = (k, v, c) => h('div', { class: 'wi-line' }, h('span', null, k), h('b', c ? { style: { color: c } } : null, v));
  const bar = (k, v, top, c) => h('div', { class: 'wi-bar' }, h('div', null, h('span', null, k), h('b', null, signed(v))), h('i', null, h('u', { style: { width: Math.max(0, Math.min(100, Math.abs(v) / top * 100)) + '%', background: c } })));
  const draw = () => {
    const r = L.whatIf({ free: o.can.free, days, pace, spare, price, months: MONTHS[part] }), tone = TONE[r.verdict], top = Math.max(1, Math.abs(r.endBefore), Math.abs(r.endAfter));
    out.replaceChildren(...[price > 0 && card(h('div', { class: 'wi-verdict', style: { color: tone } }, { easy: t('wi_easy'), tight: t('wi_tight'), no: t('wi_no') }[r.verdict])),
      card(h('div', { class: 'muted' }, t('wi_end')), bar(t('wi_without'), r.endBefore, top, r.endBefore < 0 ? TONE.no : 'var(--accent)'), price > 0 && bar(t('wi_with'), r.endAfter, top, tone)),
      card(line(t('wi_pace'), M.money(pace)), line(t('wi_day_before'), signed(r.perDayBefore)), price > 0 && line(t('wi_day_after'), signed(r.perDayAfter), r.perDayAfter < pace ? tone : null), price > 0 && MONTHS[part] > 1 && line(t('wi_part'), M.money(r.payNow))),
      price > 0 && r.verdict !== 'easy' && card(h('p', null, r.wait != null ? plural('wi_wait', r.wait, M.money(spare)) : t('wi_no_spare')))].filter(Boolean));
  };
  const seg = h('div', null), i = moneyInput(price, M.base(), { oninput: (v) => { price = v > 0 ? v : 0; draw(); } });
  const drawSeg = () => seg.replaceChildren(segmented([[0, t('wi_once')], ...MONTHS.slice(1).map((n, k) => [k + 1, t('wi_months', n)])], part, (v) => { part = v; drawSeg(); draw(); }));
  drawSeg(); draw();
  return { title, body: [h('p', { class: 'muted' }, t('wi_intro')), field(t('wi_price', L.cur(M.base()).symbol), i.el), seg, out, h('p', { class: 'foot' }, t('wi_note'))] };
}
