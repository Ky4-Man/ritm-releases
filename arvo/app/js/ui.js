// Мелкие детали экрана: элементы, значки, панели снизу, плашки. Текст человека вставляется только как текст (не как разметка).
import { t, lang, fmtDay } from './i18n.js';
import { cur, separators, isoDay, parseIso, FIAT, CRYPTO, exprShow, exprFrom, exprMinor, liveAmount, liveRaw } from './logic.js';

const BOOL = new Set(['disabled', 'checked', 'selected', 'readOnly', 'multiple']);
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) { if (BOOL.has(k)) e[k] = false; continue; }
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style') for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
    else if (BOOL.has(k) || k === 'value') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  add(e, kids);
  return e;
}
function add(e, kids) { for (const k of kids) { if (k === null || k === undefined || k === false) continue; if (Array.isArray(k)) add(e, k); else e.append(k instanceof Node ? k : String(k)); } }

let ICONS = {};
const EXTRA = { 'ios-share': ['M12 3v12', 'M8 6.5 12 2.5l4 4', 'M8 10H5.5v11h13V10H16'], 'ios-add': ['M7 3.5h10a3.5 3.5 0 0 1 3.5 3.5v10a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5z', 'M12 8v8', 'M8 12h8'] };
export async function loadIcons() { ICONS = await (await fetch('./js/icons.json')).json(); }
export const iconNames = () => Object.keys(ICONS);
export function icon(name, size = 24) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  for (const d of EXTRA[name] || ICONS[name] || ICONS.ellipsis || []) { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); s.append(p); }
  return s;
}
export const badge = (name, color, size = 40) => h('span', { class: 'badge', style: { background: color, width: size + 'px', height: size + 'px' } }, icon(name, Math.round(size * 0.55)));

/** Кнопка с защитой от двойного нажатия: пока действие идёт, второе не начнётся. */
export function button(label, onClick, { kind = 'primary', ic, disabled } = {}) {
  let busy = false;
  const b = h('button', { type: 'button', class: `btn ${kind}`, disabled, onclick: async () => { if (busy) return; busy = true; try { await onClick(); } finally { busy = false; } } }, ic && icon(ic, 20), h('span', null, label));
  return b;
}
export const row = ({ lead, title, sub, right, onclick, chevron, cls = '' }) => h(onclick ? 'button' : 'div', { class: `row ${cls}`, type: onclick ? 'button' : null, onclick }, lead,
  h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, title), sub && h('span', { class: 'row-sub' }, sub)), right && h('span', { class: 'row-right' }, right), chevron && h('span', { class: 'chev' }, icon('chevron-right', 18)));
export const card = (...kids) => h('div', { class: 'card' }, ...kids);
export const segmented = (items, value, onPick, cls = '') => h('div', { class: `seg ${cls}`, role: 'tablist' }, items.map(([v, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(v === value), class: v === value ? 'on' : '', onclick: () => v !== value && onPick(v) }, label)));
export const toggle = (label, sub, value, onChange) => {
  const i = h('input', { type: 'checkbox', role: 'switch', checked: value, onchange: () => onChange(i.checked) });
  return h('label', { class: 'row' }, h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, label), sub && h('span', { class: 'row-sub' }, sub)), h('span', { class: 'switch' }, i, h('i')));
};
export const field = (label, input, hint) => h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input, hint && h('span', { class: 'field-hint' }, hint));
export const textInput = (value, { placeholder = '', max = 80, oninput, mode } = {}) => h('input', { class: 'input', type: 'text', value: value || '', placeholder, maxlength: max, autocomplete: 'off', inputmode: mode, enterkeyhint: 'done', oninput, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });

/** Поле суммы: пробелы между разрядами ставятся сами. value() — минимальные единицы или null. */
export function moneyInput(minor, currency, { oninput, allowNegative } = {}) {
  let code = currency;
  const show = (m) => (m ? (m < 0 ? '-' : '') + exprShow(exprFrom(Math.abs(m), code), lang) : '');
  const i = textInput(show(minor), { placeholder: '0', max: 24, mode: allowNegative ? 'text' : 'decimal', oninput: () => { format(); if (oninput) oninput(value()); } });
  i.classList.add('money');
  function format() {
    const before = i.value, caret = i.selectionStart ?? before.length;
    const out = (allowNegative && /^\s*[-−]/.test(before) ? '-' : '') + liveAmount(before, lang, cur(code).digits);
    if (out === before) return;
    // Курсор остаётся за той же цифрой, что и до расстановки пробелов.
    let n = before.slice(0, caret).replace(/\D/g, '').length, at = 0;
    if (caret >= before.length) at = out.length;
    else while (at < out.length && n > 0) { if (/\d/.test(out[at])) n--; at++; }
    i.value = out;
    if (document.activeElement === i) i.setSelectionRange(at, at);
  }
  const value = () => (i.value.trim() ? parseShown(i.value) : null);
  function parseShown(s) {
    const neg = /^\s*[-−]/.test(s), m = exprMinor(liveRaw(s, lang), code);
    return neg ? -m : m;
  }
  return { el: i, value, set: (m) => { i.value = show(m); }, setCurrency: (c) => { code = c; format(); } };
}
/** Дробное число (ставка, курс): возвращает строку «12.5» или null. */
export const decimalInput = (value, o = {}) => { const i = textInput(value ? String(value).replace('.', separators(lang)[1]) : '', { ...o, mode: 'decimal', max: 20 }); return { el: i, value: () => { const s = i.value.replace(/[\s\u00a0]/g, '').replace(',', '.'); return /^(\d+\.?\d*|\.\d+)$/.test(s) ? s.replace(/\.$/, '') : null; } }; };
export function dateInput(day, onChange, { optional, max } = {}) {
  const i = h('input', { class: 'input date', type: 'date', value: day == null ? '' : isoDay(day), max: max == null ? null : isoDay(max), onchange: () => { const d = parseIso(i.value); if (d == null && !optional) { i.value = isoDay(day); return; } day = d; if (onChange) onChange(d); } });
  return { el: i, value: () => parseIso(i.value) };
}
export function choice(items, value, onPick) {
  const box = h('div', { class: 'chips wrap' });
  const draw = () => { box.replaceChildren(...items.map(([v, label, ic]) => h('button', { type: 'button', class: `chip ${v === value ? 'on' : ''}`, 'aria-pressed': String(v === value), onclick: () => { value = v; draw(); if (onPick) onPick(v); } }, ic && icon(ic, 18), label))); };
  draw();
  return { el: box, value: () => value };
}

// ---------- панель снизу ----------
const stack = [];
export function sheet(build, { title, full, onclose } = {}) {
  const prev = document.activeElement;
  const body = h('div', { class: 'sheet-body' });
  const box = h('div', { class: `sheet ${full ? 'full' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title || null, tabindex: '-1' });
  const wrap = h('div', { class: 'sheet-wrap' }, h('div', { class: 'scrim', onclick: () => close() }), box);
  let closed = false;
  const api = { close, body, redraw };
  function close() {
    if (closed) return;
    closed = true;
    stack.splice(stack.indexOf(api), 1);
    wrap.classList.add('closing');
    setTimeout(() => wrap.remove(), 220);
    if (!stack.length) { document.getElementById('app').inert = false; document.body.classList.remove('locked'); }
    else stack[stack.length - 1].wrap.inert = false;
    if (prev && prev.isConnected) prev.focus({ preventScroll: true });
    if (onclose) onclose();
  }
  function redraw() { const top = body.scrollTop; body.replaceChildren(); const c = build(api); add(body, [c]); body.scrollTop = top; }
  api.wrap = wrap;
  const grab = h('div', { class: 'grab' }, h('i'));
  box.append(grab, title ? h('div', { class: 'sheet-head' }, h('h2', null, title), h('button', { class: 'x', type: 'button', 'aria-label': t('close'), onclick: close }, icon('x'))) : '', body);
  // Панель закрывается движением вниз за верхний край.
  let y0 = null;
  const head = [grab, box.querySelector('.sheet-head')].filter(Boolean);
  head.forEach((g) => {
    g.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; y0 = e.clientY; g.setPointerCapture(e.pointerId); box.style.transition = 'none'; });
    g.addEventListener('pointermove', (e) => { if (y0 !== null) box.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; });
    const end = (e) => { if (y0 === null) return; const far = e.clientY - y0 > 90; y0 = null; box.style.transition = ''; if (far) close(); else box.style.transform = ''; };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  });
  if (stack.length) stack[stack.length - 1].wrap.inert = true;
  stack.push(api);
  document.getElementById('app').inert = true;
  document.body.classList.add('locked');
  document.getElementById('sheets').append(wrap);
  redraw();
  box.focus({ preventScroll: true });
  return api;
}
export const closeSheets = () => { while (stack.length) stack[stack.length - 1].close(); };
export const sheetOpen = () => stack.length > 0;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close(); });
// Клавиатура iPhone закрывает низ страницы: поднимаем панель над ней.
if (window.visualViewport) {
  const fit = () => { const v = visualViewport, gap = Math.max(0, window.innerHeight - v.height - v.offsetTop); document.documentElement.style.setProperty('--kb', (gap > 60 ? gap : 0) + 'px'); };
  visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit);
}

export function confirmSheet(title, text, yes, onYes) {
  const s = sheet(() => [h('p', { class: 'muted' }, text), button(yes, async () => { s.close(); await onYes(); }), button(t('cancel'), () => s.close(), { kind: 'plain' })], { title });
  return s;
}
/** Меню действий. items: [значок, название, действие, пояснение]. */
export function menuSheet(title, items, top) {
  const s = sheet(() => [top, card(items.filter(Boolean).map(([ic, label, fn, sub]) => row({ lead: h('span', { class: 'lead-ic' }, icon(ic, 22)), title: label, sub, onclick: () => { s.close(); fn(); } })))], { title });
  return s;
}
export function pickSheet(title, items, value, onPick) {
  const s = sheet(() => card(items.map(([v, label, lead, sub]) => row({ lead, title: label, sub, right: v === value ? h('span', { class: 'accent' }, icon('check', 20)) : null, onclick: () => { s.close(); onPick(v); } }))), { title });
  return s;
}
export function currencySheet(value, onPick, { crypto } = {}) {
  let q = '';
  const names = new Intl.DisplayNames([lang], { type: 'currency' });
  const nameOf = (c) => { if (c.crypto) return c.code; try { return names.of(c.code); } catch { return c.code; } };
  const all = crypto ? [...FIAT.slice(0, 6), ...CRYPTO, ...FIAT.slice(6)] : FIAT;
  const list = h('div', { class: 'card' });
  const draw = () => { const f = q.trim().toLowerCase(); list.replaceChildren(...all.filter((c) => !f || c.code.toLowerCase().includes(f) || nameOf(c).toLowerCase().includes(f)).map((c) => row({ lead: h('span', { class: 'cur-sym' }, c.symbol), title: c.code, sub: nameOf(c) === c.code ? null : nameOf(c), right: c.code === value ? h('span', { class: 'accent' }, icon('check', 20)) : null, onclick: () => { s.close(); onPick(c.code); } }))); };
  const s = sheet(() => { draw(); return [textInput('', { placeholder: t('search'), oninput: (e) => { q = e.target.value; draw(); } }), list]; }, { title: t('ex_currency'), full: true });
}

// ---------- плашка ----------
let timer = null;
export function toast(text, action, onAction) {
  const box = document.getElementById('toast');
  clearTimeout(timer);
  box.replaceChildren(h('div', { class: 'toast' }, h('span', null, text), action && h('button', { type: 'button', onclick: async () => { hide(); await onAction(); } }, action)));
  timer = setTimeout(hide, action ? 5000 : 3500);
}
const hide = () => document.getElementById('toast').replaceChildren();

/** Нажатие и удержание (0,5 с). Сдвиг пальца отменяет удержание — это прокрутка. */
export function longPress(el, onTap, onHold) {
  let tm = null, held = false, x = 0, y = 0;
  const stop = () => { clearTimeout(tm); tm = null; el.classList.remove('pressing'); };
  el.addEventListener('pointerdown', (e) => { if (e.button) return; held = false; x = e.clientX; y = e.clientY; el.classList.add('pressing'); tm = setTimeout(() => { held = true; stop(); onHold(); }, 500); });
  el.addEventListener('pointermove', (e) => { if (tm && Math.hypot(e.clientX - x, e.clientY - y) > 10) stop(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => el.addEventListener(n, stop));
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!held && e.pointerType === 'mouse') { held = true; stop(); onHold(); } });
  el.addEventListener('click', (e) => { if (held) { held = false; e.preventDefault(); return; } onTap(); });
  return el;
}
export const dayLabel = (day, today) => (day === today ? t('today') : day === today - 1 ? t('yesterday') : null) || fmtDay(day, { day: 'numeric', month: 'long', weekday: 'long' });
