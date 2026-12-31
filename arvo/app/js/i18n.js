// Тексты — те же, что в Android (собирает tools/web/build.py), плюс web/strings.json.
import { isoDay } from './logic.js';
export const LANGS = { ru: 'Русский', en: 'English', vi: 'Tiếng Việt', es: 'Español', pt: 'Português', de: 'Deutsch', fr: 'Français', ja: '日本語' };
export let lang = 'en';
let S = {}, P = {}, rules = null;
export function pickLang(wanted) {
  if (LANGS[wanted]) return wanted;
  for (const l of navigator.languages || [navigator.language || 'en']) { const c = l.slice(0, 2).toLowerCase(); if (LANGS[c]) return c; }
  return 'en';
}
export async function setLang(wanted) {
  const l = pickLang(wanted);
  const r = await fetch(`./js/lang-${l}.json`);
  const j = await r.json();
  S = j.s; P = j.p; lang = l; rules = new Intl.PluralRules(l); document.documentElement.lang = l;
}
const fill = (s, args) => s.replace(/%(?:(\d)\$)?[sd]/g, (_, n) => args[n ? n - 1 : 0]).replace(/%%/g, '%');
export const t = (key, ...args) => fill(S[key] ?? key, args);
export function plural(key, n, ...rest) { const f = P[key] || {}; return fill(f[rules.select(n)] ?? f.other ?? '%d', [n, ...rest]); }
/** Дата для показа; дни считаются в UTC, чтобы часовой пояс их не сдвигал. */
export const fmtDay = (day, opts = { day: 'numeric', month: 'long' }) => new Intl.DateTimeFormat(lang, { ...opts, timeZone: 'UTC' }).format(new Date(day * 86400000));
export const cap = (s) => s.charAt(0).toLocaleUpperCase(lang) + s.slice(1);
export { isoDay };
