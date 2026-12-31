// Расчёты Arvo без экрана и без базы: те же правила, что в Android (core/money, feature/*Math).
// Суммы — целые числа в минимальных единицах валюты. Дробные расчёты — на BigInt с фиксированной точкой,
// округление HALF_EVEN только в конце. Дни — «эпоха-день» (как LocalDate.toEpochDay).

// ---------- точные дроби ----------
const SCALE_DIGITS = 30;
const ONE = 10n ** BigInt(SCALE_DIGITS);

/** «12.345» → BigInt с 30 знаками после точки; null, если это не число. */
export function dec(s) {
  const m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(String(s).trim());
  if (!m || (!m[2] && !m[3])) return null;
  const frac = ((m[3] || '') + '0'.repeat(SCALE_DIGITS)).slice(0, SCALE_DIGITS);
  const v = BigInt(m[2] || '0') * ONE + BigInt(frac);
  return m[1] ? -v : v;
}
/** Обратно в строку, не больше [digits] знаков, без хвоста нулей. */
export function decStr(v, digits = 18) {
  const neg = v < 0n;
  const cut = divHalfEven(neg ? -v : v, 10n ** BigInt(SCALE_DIGITS - digits));
  const s = cut.toString().padStart(digits + 1, '0');
  const frac = s.slice(-digits).replace(/0+$/, '');
  return (neg ? '-' : '') + s.slice(0, -digits) + (frac ? '.' + frac : '');
}
export function divHalfEven(n, d) {
  if (d < 0n) { n = -n; d = -d; }
  const neg = n < 0n;
  if (neg) n = -n;
  let q = n / d;
  const twice = (n % d) * 2n;
  if (twice > d || (twice === d && q % 2n === 1n)) q += 1n;
  return neg ? -q : q;
}
const mul = (a, b) => divHalfEven(a * b, ONE);
const div = (a, b) => divHalfEven(a * ONE, b);
const int = (n) => BigInt(n) * ONE;
const toInt = (v) => num(divHalfEven(v, ONE));
function num(b) {
  const n = Number(b);
  if (!Number.isSafeInteger(n)) throw new RangeError('amount too large');
  return n;
}
/** a / b для целых, HALF_EVEN. */
export const avg = (sum, n) => (n <= 0 ? 0 : num(divHalfEven(BigInt(sum), BigInt(n))));

// ---------- валюты ----------
const C = (code, digits, symbol, before = false, crypto = false) => ({ code, digits, symbol, before, crypto });
export const FIAT = [
  C('USD', 2, '$', true), C('EUR', 2, '€'), C('RUB', 2, '₽'), C('VND', 0, '₫'), C('UAH', 2, '₴'), C('KZT', 2, '₸'), C('BYN', 2, 'Br'),
  C('UZS', 2, 'сўм'), C('KGS', 2, 'сом'), C('TJS', 2, 'SM'), C('AMD', 2, '֏'), C('GEL', 2, '₾'), C('AZN', 2, '₼'), C('MDL', 2, 'L'),
  C('GBP', 2, '£', true), C('CHF', 2, 'CHF'), C('PLN', 2, 'zł'), C('CZK', 2, 'Kč'), C('HUF', 2, 'Ft'), C('RSD', 2, 'дин'), C('SEK', 2, 'kr'),
  C('NOK', 2, 'kr'), C('DKK', 2, 'kr'), C('TRY', 2, '₺'), C('ILS', 2, '₪'), C('AED', 2, 'AED'), C('CNY', 2, '¥', true), C('JPY', 0, '¥', true),
  C('KRW', 0, '₩', true), C('THB', 2, '฿'), C('IDR', 2, 'Rp', true), C('MYR', 2, 'RM', true), C('PHP', 2, '₱', true), C('SGD', 2, 'S$', true),
  C('HKD', 2, 'HK$', true), C('TWD', 2, 'NT$', true), C('KHR', 2, '៛'), C('LAK', 2, '₭'), C('MNT', 2, '₮'), C('INR', 2, '₹', true),
  C('CAD', 2, 'C$', true), C('AUD', 2, 'A$', true), C('BRL', 2, 'R$', true), C('MXN', 2, 'MX$', true), C('CLP', 0, 'CLP'), C('ISK', 0, 'kr'),
  C('EGP', 2, 'E£'), C('ZAR', 2, 'R', true), C('KWD', 3, 'KD'), C('BHD', 3, 'BD'),
];
export const CRYPTO = [C('USDT', 2, 'USDT', false, true), C('USDC', 2, 'USDC', false, true), C('BTC', 8, '₿', false, true), C('ETH', 6, 'ETH', false, true), C('TON', 4, 'TON', false, true)];
const BY_CODE = new Map([...FIAT, ...CRYPTO].map((c) => [c.code, c]));
export const cur = (code) => BY_CODE.get(code) || C(code, 2, code);
export const isKnownCurrency = (code) => BY_CODE.has(code);
export const isCrypto = (code) => cur(code).crypto;
export const curLabel = (code) => (cur(code).symbol === code ? code : `${cur(code).symbol} ${code}`);

const REGION_CURRENCY = {
  RU: 'RUB', US: 'USD', VN: 'VND', UA: 'UAH', KZ: 'KZT', BY: 'BYN', UZ: 'UZS', KG: 'KGS', TJ: 'TJS', AM: 'AMD', GE: 'GEL', AZ: 'AZN', MD: 'MDL',
  GB: 'GBP', CH: 'CHF', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RS: 'RSD', SE: 'SEK', NO: 'NOK', DK: 'DKK', TR: 'TRY', IL: 'ILS', AE: 'AED', CN: 'CNY',
  JP: 'JPY', KR: 'KRW', TH: 'THB', ID: 'IDR', MY: 'MYR', PH: 'PHP', SG: 'SGD', HK: 'HKD', TW: 'TWD', KH: 'KHR', LA: 'LAK', MN: 'MNT', IN: 'INR',
  CA: 'CAD', AU: 'AUD', BR: 'BRL', MX: 'MXN', CL: 'CLP', IS: 'ISK', EG: 'EGP', ZA: 'ZAR', KW: 'KWD', BH: 'BHD',
};
'AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK ME'.split(' ').forEach((r) => { REGION_CURRENCY[r] = 'EUR'; });
/** Валюта по стране из языка телефона («ru-VN» → донг), иначе по языку. */
export function defaultCurrency(tag) {
  const parts = String(tag || '').split(/[-_]/);
  const region = parts.slice(1).find((p) => /^[A-Za-z]{2}$/.test(p));
  if (region) return REGION_CURRENCY[region.toUpperCase()] || 'USD';
  return { ru: 'RUB', uk: 'UAH', vi: 'VND', ja: 'JPY', pt: 'BRL', de: 'EUR', fr: 'EUR' }[(parts[0] || '').toLowerCase()] || 'USD';
}

// ---------- деньги ----------
const pow10 = (n) => 10n ** BigInt(n);
/** Десятичная строка → минимальные единицы. */
export function toMinor(text, currency) {
  const v = dec(text);
  return v === null ? null : num(divHalfEven(v * pow10(cur(currency).digits), ONE));
}
/** Минимальные единицы → «123.45». */
export function toDecimal(minor, currency) {
  const d = cur(currency).digits;
  const neg = minor < 0;
  const s = String(Math.abs(minor)).padStart(d + 1, '0');
  return (neg ? '-' : '') + (d ? s.slice(0, -d) + '.' + s.slice(-d) : s);
}
export const proportion = (minor, part, whole) => (whole === 0 ? 0 : num(divHalfEven(BigInt(minor) * BigInt(part), BigInt(whole))));

/** Разбор ввода: «1 234,56», «1,234.56», «1.000.000». null — не число. */
export function parseAmount(text, currency) {
  let s = String(text).trim().replace(/[\s\u00a0\u202f']/g, '').replace('−', '-');
  if (!s) return null;
  const negative = s[0] === '-';
  if (negative) s = s.slice(1);
  if (!s || /[^0-9.,]/.test(s)) return null;
  const digits = cur(currency).digits;
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
  const single = (ch, at) => {
    const tail = s.length - at - 1;
    return s.split(ch).length === 2 && tail >= 1 && tail <= Math.max(digits, 2) && !(digits === 0 && tail === 3) ? ch : null;
  };
  let sep = null;
  if (c >= 0 && d >= 0) sep = c > d ? ',' : '.';
  else if (c >= 0) sep = single(',', c);
  else if (d >= 0) sep = single('.', d);
  let n;
  if (!sep) n = s.replace(/[.,]/g, '');
  else {
    const at = s.lastIndexOf(sep);
    n = s.slice(0, at).replace(/[.,]/g, '') + '.' + s.slice(at + 1).replace(/[.,]/g, '');
  }
  if (!n || n === '.') return null;
  let minor;
  try { minor = toMinor(n, currency); } catch { return null; }
  return negative ? -minor : minor;
}

const NB = '\u00a0';
const SEPS = { ru: [NB, ','], fr: [NB, ','], en: [',', '.'], ja: [',', '.'], vi: ['.', ','], es: ['.', ','], pt: ['.', ','], de: ['.', ','] };
export const separators = (lang) => SEPS[lang] || SEPS.en;
export const groupInt = (s, sep) => s.replace(/\B(?=(\d{3})+(?!\d))/g, sep);

export function formatMoney(minor, currency, lang, { symbol = true, sign = false } = {}) {
  const info = cur(currency);
  const [g, dsep] = separators(lang);
  let [i, f = ''] = toDecimal(Math.abs(minor), currency).split('.');
  if (info.crypto) f = f.replace(/0+$/, '');
  else if (/^0*$/.test(f)) f = '';
  const number = groupInt(i, g) + (f ? dsep + f : '');
  const s = minor < 0 ? '−' : sign && minor > 0 ? '+' : '';
  if (!symbol) return s + number;
  const before = info.before || (currency === 'EUR' && (lang === 'en' || lang === 'ja'));
  if (before && (lang === 'en' || lang === 'ja')) return s + info.symbol + number;
  if (before && lang === 'pt') return s + info.symbol + NB + number;
  return s + number + NB + info.symbol;
}
/** Без копеек — для подписей. Округление «от половины вверх», как в приложении. */
export function formatShort(minor, currency, lang, opts) {
  if (isCrypto(currency)) return formatMoney(minor, currency, lang, opts);
  const unit = 10 ** cur(currency).digits;
  const a = Math.abs(minor), rounded = (Math.floor(a / unit) + ((a % unit) * 2 >= unit ? 1 : 0)) * unit;
  return formatMoney(minor < 0 ? -rounded : rounded, currency, lang, opts);
}

// ---------- курсы ----------
/** Курс на дату: последний не позже неё, иначе самый ранний. rate — сколько основной валюты стоит 1 единица. */
export class RateTable {
  constructor(base, rates) {
    this.base = base;
    this.by = new Map();
    for (const r of rates) {
      const v = dec(r.rate);
      if (v === null || v <= 0n) continue;
      if (!this.by.has(r.currency)) this.by.set(r.currency, []);
      this.by.get(r.currency).push({ day: r.day, rate: v });
    }
    for (const l of this.by.values()) l.sort((a, b) => a.day - b.day);
  }
  rateFor(currency, day) {
    if (currency === this.base) return ONE;
    const l = this.by.get(currency);
    if (!l) return null;
    let hit = l[0];
    for (const r of l) if (r.day <= day) hit = r;
    return hit.rate;
  }
  has(currency) { return currency === this.base || this.by.has(currency); }
  convert(minor, from, to, day) {
    if (from === to) return minor;
    const a = this.rateFor(from, day), b = this.rateFor(to, day);
    if (a === null || b === null) return null;
    return num(divHalfEven(BigInt(minor) * a * pow10(cur(to).digits), b * pow10(cur(from).digits)));
  }
  toBase(minor, currency, day) { return this.convert(minor, currency, this.base, day); }
}
/** Ответ open.er-api.com («сколько X за 1 основную») → «сколько основной за 1 X». */
export function parseRates(json, base) {
  const out = {};
  if (!json || json.result !== 'success' || !json.rates) return out;
  for (const c of FIAT) {
    if (c.code === base) continue;
    const per = Number(json.rates[c.code]);
    const v = per > 0 && Number.isFinite(per) ? dec(plain(per)) : null;
    if (v) out[c.code] = decStr(div(ONE, v), 14);
  }
  return out;
}
/** Число без экспоненты: 1e-7 → «0.0000001». */
export const plain = (n) => (/e/i.test(String(n)) ? n.toFixed(20).replace(/0+$/, '').replace(/\.$/, '') : String(n));
export const COINS = { USDT: 'tether', USDC: 'usd-coin', BTC: 'bitcoin', ETH: 'ethereum', TON: 'the-open-network' };
export function parseCoins(json, usdInBase) {
  const out = {};
  for (const [code, id] of Object.entries(COINS)) {
    const p = Number(json && json[id] && json[id].usd);
    const v = p > 0 && Number.isFinite(p) ? dec(plain(p)) : null;
    if (v) out[code] = decStr(mul(v, dec(usdInBase)), 14);
  }
  return out;
}
/** Те же курсы, но к новой основной валюте. null — нет курса для неё. */
export function rebaseRates(rates, oldBase, newBase) {
  const table = new RateTable(oldBase, rates);
  if (!table.has(newBase)) return null;
  const out = [];
  const codes = [oldBase, ...table.by.keys()].filter((c) => c !== newBase);
  for (const day of [...new Set(rates.map((r) => r.day))]) {
    const b = table.rateFor(newBase, day);
    for (const c of codes) {
      if (c !== oldBase && !rates.some((r) => r.currency === c && r.day === day)) continue;
      out.push({ currency: c, day, rate: decStr(div(table.rateFor(c, day), b), 18) });
    }
  }
  return out;
}

// ---------- даты ----------
const DAY = 86400000;
export const dayNum = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / DAY);
export function ymd(day) { const x = new Date(day * DAY); return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() }; }
/** Местный день момента времени. */
export function dayOf(ms) { const x = new Date(ms); return dayNum(x.getFullYear(), x.getMonth() + 1, x.getDate()); }
export const monthLen = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const isoDay = (day) => new Date(day * DAY).toISOString().slice(0, 10);
export function parseIso(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return null;
  const day = dayNum(+m[1], +m[2], +m[3]);
  return isoDay(day) === s ? day : null;
}
/** Пн = 0 … Вс = 6. */
export const weekday = (day) => (((day + 3) % 7) + 7) % 7;
/** Начало недели; first: 0 — понедельник, 6 — воскресенье. */
export const weekStart = (day, first = 0) => day - ((weekday(day) - first + 7) % 7);
export const monthKey = (day) => { const { y, m } = ymd(day); return y * 100 + m; };
export function addMonths(day, n) {
  const { y, m, d } = ymd(day);
  const t = y * 12 + (m - 1) + n, ny = Math.floor(t / 12), nm = t - ny * 12 + 1;
  return dayNum(ny, nm, Math.min(d, monthLen(ny, nm)));
}
export const monthStart = (day) => { const { y, m } = ymd(day); return dayNum(y, m, 1); };
/** Момент записи: сегодня — сейчас, другой день — полдень по местному времени. */
export function momentFor(day, now = Date.now()) {
  if (dayOf(now) === day) return now;
  const { y, m, d } = ymd(day);
  return new Date(y, m - 1, d, 12).getTime();
}
export function daysLeftInMonth(day) { const { y, m, d } = ymd(day); return monthLen(y, m) - d + 1; }

// ---------- итоги месяца и «Можно потратить» ----------
/** rows: { type, amountBase, day, groupId, categoryId, categoryKey, savingsGoalId, transferKind }. */
export function monthStats(rows, today) {
  const s = { income: 0, extra: 0, spentSpendable: 0, spent: 0, spentToday: 0, byGroup: {}, byCategory: {}, incomeByGroup: {}, savingsNet: 0, lent: 0, returned: 0, repaid: 0 };
  const add = (o, k, v) => { if (k != null) o[k] = (o[k] || 0) + v; };
  for (const r of rows) {
    const v = r.amountBase;
    if (r.type === 'INCOME') {
      if (r.savingsGoalId == null) { if (r.categoryKey === 'loan_interest') s.extra += v; else s.income += v; }
      add(s.incomeByGroup, r.groupId, v);
    } else if (r.type === 'EXPENSE') {
      s.spent += v;
      add(s.byGroup, r.groupId, v);
      add(s.byCategory, r.categoryId, v);
      if (r.categoryKey !== 'debt_write_off' && r.savingsGoalId == null) { s.spentSpendable += v; if (r.day === today) s.spentToday += v; }
    } else switch (r.transferKind) {
      case 'SAVINGS_DEPOSIT': s.savingsNet += v; break;
      case 'SAVINGS_WITHDRAW': s.savingsNet -= v; break;
      case 'DEBT_LEND': s.lent += v; break;
      case 'DEBT_RETURNED': s.returned += v; break;
      case 'DEBT_REPAY': s.repaid += v; break;
    }
  }
  return s;
}
export function spendable(i) {
  const g = (k) => i[k] || 0;
  const income = Math.max(g('incomeEstimate'), g('incomeActual')) + g('incomeExtra');
  const savings = g('savingsNet') >= 0 ? Math.max(g('savingsPlan'), g('savingsNet')) : g('savingsPlan') + g('savingsNet');
  const debts = -g('lent') + g('returned') - g('repaid') + (i.countExpected ? g('expected') : 0);
  const budget = income - g('mandatory') - savings + debts;
  const free = budget - g('spentMonth');
  const perDay = avg(free + g('spentToday'), Math.max(1, i.days));
  return { today: perDay - g('spentToday'), free, budget };
}
export function spendSummary(rows, today, firstDow = 0) {
  const week = weekStart(today, firstDow), month = monthStart(today), prev = addMonths(month, -1);
  const prevEnd = Math.min(prev + (today - month), month - 1);
  const s = { today: 0, week: 0, month: 0, prevToDate: 0 };
  for (const r of rows) {
    if (r.type !== 'EXPENSE' || r.day > today) continue;
    const v = r.amountBase;
    if (r.day === today) s.today += v;
    if (r.day >= week) s.week += v;
    if (r.day >= month) s.month += v;
    if (r.day >= prev && r.day <= prevEnd) s.prevToDate += v;
  }
  return s;
}

// ---------- счета ----------
const INTO = new Set(['DEBT_RETURNED', 'DEBT_BORROW', 'SAVINGS_WITHDRAW']);
/** Остатки: начальный + доходы − траты ± переводы. until — записи с этого дня ещё не наступили. */
export function balances(accounts, txs, until = Infinity) {
  const out = {};
  accounts.forEach((a) => { out[a.id] = a.initialBalance; });
  const add = (id, v) => { if (id in out) out[id] += v; };
  for (const t of txs) {
    if (dayOf(t.occurredAt) >= until) continue;
    const v = t.accountAmount ?? t.amount;
    if (t.type === 'INCOME') { if (t.accountId != null) add(t.accountId, v); }
    else if (t.type === 'EXPENSE') { if (t.accountId != null && t.savingsGoalId == null) add(t.accountId, -v); }
    else {
      if (t.accountId != null) add(t.accountId, INTO.has(t.transferKind) ? v : -v);
      if (t.transferKind === 'BETWEEN_ACCOUNTS' && t.toAccountId != null) add(t.toAccountId, t.toAmount ?? t.amount);
    }
  }
  return out;
}

// ---------- разделение ----------
export function split(tx, move, toCategoryId, newId, now = Date.now()) {
  if (!(move > 0 && move <= tx.amount)) throw new RangeError('bad split');
  if (move === tx.amount) return { original: { ...tx, categoryId: toCategoryId }, part: null };
  const base = proportion(tx.amountBase, move, tx.amount);
  const charged = tx.accountAmount == null ? null : proportion(tx.accountAmount, move, tx.amount);
  return {
    original: { ...tx, amount: tx.amount - move, amountBase: tx.amountBase - base, accountAmount: charged == null ? null : tx.accountAmount - charged },
    part: { ...tx, id: newId, amount: move, amountBase: base, accountAmount: charged, categoryId: toCategoryId, parentId: tx.parentId ?? tx.id, createdAt: now },
  };
}
export function splitShare(share, total) { return share === 'quarter' ? avg(total, 4) : share === 'half' ? avg(total, 2) : total; }
export function deletionSet(id, all) {
  const tx = all.find((t) => t.id === id);
  if (!tx) return [];
  return tx.parentId == null ? [tx, ...all.filter((t) => t.parentId === id)] : [tx];
}

// ---------- накопления ----------
const HUNDRED = int(100), YEAR_DAYS = int(365), TWELVE = int(12);
function power(v, n) { let r = ONE, b = v; while (n > 0) { if (n & 1) r = mul(r, b); b = mul(b, b); n >>= 1; } return r; }
function factors(rate, months, method) {
  const n = int(months), r = div(rate, HUNDRED);
  if (r === 0n || months === 0) return [ONE, n];
  if (method === 'END_OF_TERM') {
    const gP = ONE + div(mul(r, n), TWELVE);
    return [gP, n + mul(div(r, TWELVE), div(int(months * (months - 1)), int(2)))];
  }
  // Ежедневная капитализация: месяц растёт как (1 + r/365)^(365/12) — как в приложении.
  const i = method === 'DAILY' ? dec(plain(Number((Math.pow(1 + Number(r) / Number(ONE) / 365, 365 / 12) - 1).toFixed(18)))) : div(r, TWELVE);
  const g = power(ONE + i, months);
  return [g, div(g - ONE, i)];
}
const pct = (s) => dec(s || '0') || 0n;
const keep = (tax) => ONE - div(pct(tax), HUNDRED);
export function futureValue(current, contribution, rate, months, method, tax) {
  const [gP, fD] = factors(pct(rate), months, method);
  const p = int(current), d = int(contribution), n = int(months);
  const interest = mul(mul(p, gP - ONE) + mul(d, fD - n), keep(tax));
  return { contribution, futureValue: toInt(p + mul(d, n) + interest), interest: toInt(interest) };
}
export function requiredContribution(current, target, rate, months, method, tax) {
  if (months <= 0) { const d = Math.max(0, target - current); return { contribution: d, futureValue: current + d, interest: 0 }; }
  const [gP, fD] = factors(pct(rate), months, method);
  const k = keep(tax), n = int(months), p = int(current);
  const numerator = int(target) - p - mul(k, mul(p, gP - ONE));
  const d = Math.max(0, num(divHalfEven(numerator, n + mul(k, fD - n))));
  return futureValue(current, d, rate, months, method, tax);
}
export function monthsToTarget(current, target, contribution, rate, method, tax) {
  if (current >= target) return 0;
  for (let m = 1; m <= 600; m++) if (futureValue(current, contribution, rate, m, method, tax).futureValue >= target) return m;
  return null;
}
export function monthsUntil(today, deadline) {
  if (deadline <= today) return 0;
  const a = ymd(today), b = ymd(deadline);
  return Math.max(1, (b.y - a.y) * 12 + b.m - a.m - (b.d < a.d ? 1 : 0));
}
/** rates: [{ fromDay, percent }]. */
export function rateOn(rates, day) {
  if (!rates.length) return '0';
  const l = [...rates].sort((a, b) => a.fromDay - b.fromDay);
  let hit = l[0];
  for (const r of l) if (r.fromDay <= day) hit = r;
  return hit.percent;
}
/** Проценты по дням (оценка для сверки с банком), до налога. */
export function accrue(movements, rates, method, fromDay, toDay) {
  const by = new Map();
  let principal = 0n;
  for (const m of movements) {
    if (m.day < fromDay) principal += int(m.amount);
    else if (m.day < toDay) by.set(m.day, (by.get(m.day) || 0) + m.amount);
  }
  let cap = 0n, pend = 0n;
  const start = ymd(fromDay).d;
  for (let day = fromDay; day < toDay; day++) {
    if (by.has(day)) principal += int(by.get(day));
    const r = div(pct(rateOn(rates, day)), HUNDRED);
    pend += div(mul(method === 'END_OF_TERM' ? principal : principal + cap, r), YEAR_DAYS);
    if (method === 'DAILY') { cap += pend; pend = 0n; }
    else if (method === 'MONTHLY') {
      const x = ymd(day + 1);
      if (x.d === Math.min(start, monthLen(x.y, x.m))) { cap += pend; pend = 0n; }
    }
  }
  const interest = cap + pend;
  return { balance: toInt(principal + interest), interest: toInt(interest) };
}
export function goalBalance(goal, txs) {
  return txs.reduce((s, t) => s + (t.transferKind === 'SAVINGS_DEPOSIT' || t.type === 'INCOME' ? t.amount : t.transferKind === 'SAVINGS_WITHDRAW' || t.type === 'EXPENSE' ? -t.amount : 0), goal.initialBalance || 0);
}

// ---------- долги ----------
export function debtInterest(debt, returns, today) {
  if (debt.interestType === 'NONE') return 0;
  if (debt.interestType === 'FIXED') return debt.fixedInterest || 0;
  const r = div(pct(debt.ratePercent), HUNDRED);
  if (r === 0n) return 0;
  const monthly = debt.interestType === 'MONTHLY';
  let principal = int(debt.amount), cap = 0n, pend = 0n;
  const start = ymd(debt.startDay).d;
  for (let day = debt.startDay; day < today; day++) {
    for (const x of returns) if (x.day === day) { principal -= int(x.amount); if (principal < 0n) principal = 0n; }
    pend += div(mul(monthly ? principal + cap : principal, r), YEAR_DAYS);
    if (monthly) { const x = ymd(day + 1); if (x.d === Math.min(start, monthLen(x.y, x.m))) { cap += pend; pend = 0n; } }
  }
  return toInt(cap + pend);
}
/** writeOffIds — подкатегории «Списанные долги». */
export function debtStatus(debt, txs, writeOffId, today) {
  const sum = (l) => l.reduce((s, t) => s + t.amount, 0);
  const returns = txs.filter((t) => t.transferKind === 'DEBT_RETURNED' || t.transferKind === 'DEBT_REPAY');
  const off = txs.filter((t) => t.type === 'EXPENSE' && t.categoryId === writeOffId);
  const paid = txs.filter((t) => t.type === 'INCOME' || (t.type === 'EXPENSE' && t.categoryId !== writeOffId));
  const returned = sum(returns), writtenOff = sum(off), interestPaid = sum(paid);
  const accrued = debtInterest(debt, returns.map((t) => ({ day: dayOf(t.occurredAt), amount: t.amount })), today);
  const principalLeft = Math.max(0, debt.amount - returned - writtenOff);
  const interestDue = writtenOff > 0 ? 0 : Math.max(0, accrued - interestPaid);
  return { principalLeft, accrued, interestPaid, returned, writtenOff, interestDue, totalLeft: principalLeft + interestDue, closed: principalLeft <= 0 && interestDue <= 0 };
}
export function allocate(amount, st) {
  const interest = Math.min(amount, st.interestDue);
  return { interest, principal: Math.min(amount - interest, st.principalLeft) };
}
/** Таблица долгов из концепта: событие → тип операции. */
export const DEBT_RULES = {
  LENT: { type: 'TRANSFER', transferKind: 'DEBT_LEND', key: null },
  RETURNED_TO_ME: { type: 'TRANSFER', transferKind: 'DEBT_RETURNED', key: null },
  INTEREST_RECEIVED: { type: 'INCOME', transferKind: null, key: 'loan_interest' },
  WRITTEN_OFF: { type: 'EXPENSE', transferKind: null, key: 'debt_write_off' },
  BORROWED: { type: 'TRANSFER', transferKind: 'DEBT_BORROW', key: null },
  REPAID_MINE: { type: 'TRANSFER', transferKind: 'DEBT_REPAY', key: null },
  INTEREST_PAID: { type: 'EXPENSE', transferKind: null, key: 'credit_interest' },
};

// ---------- регулярные ----------
export function recurringDue(r, today) { const { y, m } = ymd(today); return dayNum(y, m, Math.min(r.dayOfMonth, monthLen(y, m))); }
export const recurringPending = (r, today) => !!r.active && today >= recurringDue(r, today) && r.lastRecordedMonth !== monthKey(today);

// ---------- лимиты ----------
/** Лимиты месяца; если не заданы — последние заданные раньше. */
export function budgetsFor(all, month) {
  let list = all.filter((b) => b.month === month);
  if (!list.length) {
    const last = Math.max(0, ...all.filter((b) => b.month < month).map((b) => b.month));
    list = all.filter((b) => b.month === last);
  }
  const out = { byGroup: {}, byCategory: {}, total: null, list };
  for (const b of list) {
    if (!(b.limit > 0)) continue;
    if (b.categoryId != null) out.byCategory[b.categoryId] = b.limit;
    else if (b.groupId != null) out.byGroup[b.groupId] = b.limit;
    else out.total = b.limit;
  }
  const sum = Object.values(out.byGroup).reduce((a, b) => a + b, 0);
  out.monthLimit = out.total ?? (sum > 0 ? sum : null);
  return out;
}

// ---------- подсказки ----------
export function frequent(txs, now, limit = 4) {
  const from = now - 60 * DAY, by = new Map();
  for (const t of txs) {
    if (t.type !== 'EXPENSE' || t.categoryId == null || t.parentId != null || t.savingsGoalId != null || t.debtId != null || t.occurredAt < from || t.occurredAt > now) continue;
    const k = `${t.categoryId}|${t.amount}|${t.currency}`;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(t);
  }
  return [...by.values()].filter((l) => {
    const at = l.map((t) => t.occurredAt).sort((a, b) => a - b);
    return at.some((x, i) => i > 0 && x - at[i - 1] < 20 * DAY);
  }).map((l) => ({ categoryId: l[0].categoryId, amount: l[0].amount, currency: l[0].currency, count: l.length, last: Math.max(...l.map((t) => t.occurredAt)) }))
    .sort((a, b) => b.count - a.count || b.last - a.last).slice(0, limit);
}

// ---------- ввод суммы ----------
const isOp = (c) => c === '+' || c === '−';
const lastTerm = (s) => s.slice(Math.max(s.lastIndexOf('+'), s.lastIndexOf('−')) + 1);
export function press(current, key, currency) {
  const digits = cur(currency).digits;
  if (key === '⌫') return current.slice(0, -1);
  if (isOp(key)) {
    if (!current) return current;
    const c = current[current.length - 1];
    return isOp(c) || c === '.' ? current.slice(0, -1) + key : current + key;
  }
  const term = lastTerm(current);
  if (key === '.') return digits === 0 || term.includes('.') ? current : current + (term ? '.' : '0.');
  let next = current;
  for (const ch of key) {
    const t = lastTerm(next), sep = t.indexOf('.');
    if (sep >= 0) { if (t.length - sep - 1 >= digits) break; }
    else {
      if (t === '0') next = next.slice(0, -1);
      if (lastTerm(next).length >= 12) break;
      if (!lastTerm(next) && ch === '0' && key.length > 1) break;
    }
    next += ch;
  }
  return next;
}
export function exprMinor(text, currency) {
  let total = 0n;
  for (const m of text.matchAll(/([+−]?)([\d.]+)/g)) { const v = dec(m[2].replace(/\.$/, '')); if (v !== null) total += m[1] === '−' ? -v : v; }
  return Math.max(0, num(divHalfEven(total * pow10(cur(currency).digits), ONE)));
}
export const exprFrom = (minor, currency) => (minor === 0 ? '' : toDecimal(minor, currency).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1'));
export function exprShow(text, lang) {
  if (!text) return '0';
  const [g, d] = separators(lang);
  return text.replace(/[\d.]+/g, (n) => { const [i, f] = n.split('.'); return groupInt(i, g) + (f === undefined ? '' : d + f); }).replace(/[+−]/g, (o) => ` ${o} `);
}

// ---------- отчёты ----------
/** Период: kind week|month|year, start включительно, end не включая (дни). */
export function period(kind, day, firstDow = 0) {
  if (kind === 'week') { const s = weekStart(day, firstDow); return { kind, start: s, end: s + 7 }; }
  if (kind === 'month') { const s = monthStart(day); return { kind, start: s, end: addMonths(s, 1) }; }
  const { y } = ymd(day);
  return { kind, start: dayNum(y, 1, 1), end: dayNum(y + 1, 1, 1) };
}
export function shift(p, n) {
  if (p.kind === 'week') return { ...p, start: p.start + 7 * n, end: p.end + 7 * n };
  const k = p.kind === 'month' ? n : 12 * n;
  const s = addMonths(p.start, k);
  return { ...p, start: s, end: addMonths(s, p.kind === 'month' ? 1 : 12) };
}
const USUAL = { month: 6, week: 8, year: 3 };
/** mode: EXPENSE | INCOME | TOTAL. rows — без переводов, с полем day. */
export function report(rows, p, mode, today, firstDay) {
  const inside = (r, a, b) => r.day >= a && r.day < b;
  const sum = (l) => l.reduce((s, r) => s + r.amountBase, 0);
  const of = (type) => rows.filter((r) => r.type === type);
  const exp = of('EXPENSE'), inc = of('INCOME');
  const active = today >= p.start && today < p.end;
  const elapsed = active ? today - p.start + 1 : null;
  const past = [];
  for (let i = 1; i <= USUAL[p.kind]; i++) { const w = shift(p, -i); if (firstDay != null && firstDay <= w.start) past.push(w); }
  const cut = (w) => (elapsed == null ? w.end : Math.min(w.end, w.start + elapsed));
  const mine = mode === 'INCOME' ? inc : exp;
  const now = mine.filter((r) => inside(r, p.start, p.end));
  const spent = sum(exp.filter((r) => inside(r, p.start, p.end))), income = sum(inc.filter((r) => inside(r, p.start, p.end)));
  const usualOf = (list, full) => avg(past.reduce((s, w) => s + sum(list.filter((r) => inside(r, w.start, full ? w.end : cut(w)))), 0), past.length);
  const usual = mode === 'TOTAL' ? 0 : usualOf(mine, false), usualFull = mode === 'TOTAL' ? 0 : usualOf(mine, true);
  let forecast = null;
  const total = p.end - p.start;
  if (mode === 'EXPENSE' && active && spent > 0 && elapsed < total && elapsed >= (p.kind === 'week' ? 2 : 3)) {
    if (usualFull > 0) forecast = spent + Math.max(0, usualFull - usual);
    else {
      const big = sum(now.filter((r) => r.amountBase * 5 >= spent));
      forecast = num(divHalfEven(BigInt(spent - big) * BigInt(total), BigInt(elapsed))) + big;
    }
  }
  const bars = [];
  const push = (a, b) => bars.push({
    start: a, amount: mode === 'TOTAL' ? sum(inc.filter((r) => inside(r, a, b))) : sum(mine.filter((r) => inside(r, a, b))),
    second: mode === 'TOTAL' ? sum(exp.filter((r) => inside(r, a, b))) : 0, future: a > today, current: today >= a && today < b,
  });
  if (p.kind === 'year') for (let i = 0; i < 12; i++) push(addMonths(p.start, i), addMonths(p.start, i + 1));
  else for (let d = p.start; d < p.end; d++) push(d, d + 1);
  const key = (r) => (mode === 'INCOME' ? r.categoryId : r.groupId);
  const ids = [...new Set(mine.map(key).filter((k) => k != null))];
  const lines = mode === 'TOTAL' ? [] : ids.map((id) => {
    const l = mine.filter((r) => key(r) === id);
    return { id, amount: sum(l.filter((r) => inside(r, p.start, p.end))), usual: usualOf(l, false) };
  }).filter((x) => x.amount || x.usual).sort((a, b) => b.amount - a.amount);
  return { total: mode === 'TOTAL' ? income - spent : mode === 'INCOME' ? income : spent, usual, usualFull, forecast, active, bars, lines, income, spent, compared: past.length > 0, count: now.length };
}

// ---------- поле суммы: пробелы между разрядами по ходу ввода ----------
/** Что набрано → «1234.5» (точка — дробная часть). Знак, поставленный последним, — дробный, каким бы он ни был. */
export function liveRaw(text, lang) {
  const [, d] = separators(lang);
  const s = String(text).replace(/[^\d.,]/g, '');
  let at = s.indexOf(d);
  if (at < 0 && /[.,]$/.test(s)) at = s.length - 1;
  const int = (at < 0 ? s : s.slice(0, at)).replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);
  return at < 0 ? int : (int || '0') + '.' + s.slice(at + 1).replace(/\D/g, '');
}
export function liveAmount(text, lang, digits) {
  const [g, d] = separators(lang), raw = liveRaw(text, lang), [i, f] = raw.split('.');
  return groupInt(i, g) + (f === undefined || digits === 0 ? '' : d + f.slice(0, digits));
}

/** «Что если купить?»: то же, что WhatIf.calculate в Android. Всё в минимальных единицах основной валюты. */
const evenDiv = (a, b) => { const q = Math.floor(a / b), r = a - q * b; return r * 2 > b || (r * 2 === b && q % 2) ? q + 1 : q; };
export function pace(daily) {
  if (!daily.length) return 0;
  const kept = [...daily].sort((a, b) => a - b).slice(0, daily.length - Math.floor(daily.length / 10));
  return evenDiv(kept.reduce((a, b) => a + b, 0), kept.length);
}
export function whatIf({ free, days, pace: p, spare, price, months = 1 }) {
  const d = Math.max(1, days), payNow = Math.ceil(price / Math.max(1, months)), endBefore = free - p * d, endAfter = endBefore - payNow;
  const verdict = free - payNow < 0 ? 'no' : endAfter < 0 ? 'tight' : 'easy', need = price - Math.max(0, endBefore);
  const wait = verdict === 'easy' || spare <= 0 || need <= 0 ? null : Math.min(600, Math.ceil(need / spare));
  return { payNow, perDayBefore: evenDiv(free, d), perDayAfter: evenDiv(free - payNow, d), endBefore, endAfter, verdict, wait };
}
