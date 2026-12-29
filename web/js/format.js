export const OPENING_DATE = '2026-12-28';
export const TIME_ZONE = 'Asia/Dhaka';
export const FAST_THRESHOLD_DEFAULT = 10;
export const LOW_STOCK_THRESHOLD_DEFAULT = 3;
export const WINDOW_DEFAULT = 90;
export const WINDOW_OPTIONS = [30, 90, 365];

export function escapeHtml(text) {
  if (text == null) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function formatMoney(value) {
  if (value == null) return '৳0.00';
  const n = Number(value);
  if (!Number.isFinite(n)) return '৳0.00';
  return '৳' + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatUnits(value) {
  if (value == null) return '0';
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 3 });
}

export function parseMoneyInput(text) {
  if (text == null) return '';
  return String(text).replace(/[^0-9.]/g, '');
}

export function parseMoney(text) {
  if (text == null || text === '') return null;
  const cleaned = String(text).replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function parseUnits(text) {
  if (text == null || text === '') return null;
  const cleaned = String(text).replace(/[^0-9.]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function formatDateGB(input) {
  if (!input) return '';
  let d;
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const parts = input.split('-').map(Number);
    d = new Date(parts[0], parts[1] - 1, parts[2]);
  } else {
    d = new Date(input);
  }
  if (!Number.isFinite(d.getTime())) return String(input);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTimeGB(input) {
  if (!input) return '';
  const d = new Date(input);
  if (!Number.isFinite(d.getTime())) return String(input);
  return d.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function todayDhakaISO() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function dateInDhaka(input) {
  if (!input) return '';
  const d = new Date(input);
  if (!Number.isFinite(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(date, days) {
  const d = new Date(date.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export function isoDateOnly(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function startOfWeekSundayISO(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const day = date.getUTCDay();
  const offset = day === 0 ? 0 : day;
  return isoDateOnly(addDays(date, -offset));
}

export function startOfMonthISO(isoDate) {
  const [y, m] = isoDate.split('-').map(Number);
  return `${y}-${String(m).padStart(2, '0')}-01`;
}

export function endOfWeekISO(startISO) {
  return addDaysISO(startISO, 6);
}

export function endOfMonthISO(startISO) {
  const [y, m] = startISO.split('-').map(Number);
  const next = new Date(Date.UTC(y, m, 1));
  next.setUTCMonth(next.getUTCMonth() + 1);
  next.setUTCDate(0);
  return isoDateOnly(next);
}

export function addDaysISO(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  return isoDateOnly(date);
}

export function isDateOnOrBefore(dateISO, boundISO) {
  return dateISO <= boundISO;
}

export function isDateInWindow(dateISO, todayISO, windowDays) {
  const start = addDaysISO(todayISO, -(windowDays - 1));
  return dateISO >= start && dateISO <= todayISO;
}

export function formatPeriodLabel(periodType, startISO, endISO) {
  if (periodType === 'week') {
    return `${formatDateGB(startISO)} &ndash; ${formatDateGB(endISO)}`;
  }
  const d = new Date(startISO.replace(/-/g, '/'));
  return d.toLocaleString('en-GB', { month: 'long', year: 'numeric' });
}

export function formatPercent(value) {
  if (value == null) return '&mdash;';
  return Number(value).toFixed(0) + '%';
}

export function formatThreshold(value, decimals = 0) {
  if (value == null) return '0';
  return Number(value).toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function codeLabel(code) {
  return escapeHtml(code);
}
