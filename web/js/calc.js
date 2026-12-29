export function currentStock(openingStock, purchasedUnits, soldUnits) {
  return Number(openingStock || 0) + Number(purchasedUnits || 0) - Number(soldUnits || 0);
}

export function movementCategory(soldUnits, fastThreshold) {
  const sold = Number(soldUnits || 0);
  const threshold = Number(fastThreshold || 10);
  if (sold <= 0) return 'non-moving';
  if (sold >= threshold) return 'fast-moving';
  return 'slow-moving';
}

export function lowStock(currentStock, lowThreshold) {
  return Number(currentStock || 0) <= Number(lowThreshold || 3);
}

export function kpiScore(actual, target) {
  const t = Number(target || 0);
  if (t <= 0) return 0;
  const a = Number(actual || 0);
  return Math.min(a / t, 1) * 100;
}

export function overallKpiScore(scores) {
  const valid = scores.filter((s) => s != null && Number.isFinite(s));
  if (valid.length === 0) return null;
  return valid.reduce((sum, s) => sum + s, 0) / valid.length;
}

export function dateInDhaka(input) {
  if (!input) return '';
  const d = new Date(input);
  if (!Number.isFinite(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function taskStatsForPeriod(tasks, periodStart, periodEnd) {
  const due = tasks.filter((t) => t.deadline >= periodStart && t.deadline <= periodEnd);
  const completed = due.filter((t) => t.status === 'completed');
  const completion = due.length ? (completed.length / due.length) * 100 : null;
    const onTime = completed.filter((t) => {
    const completedDate = t.completed_at ? dateInDhaka(t.completed_at) : null;
    return completedDate != null && completedDate <= t.deadline;
  });
  const onTimePercent = completed.length ? (onTime.length / completed.length) * 100 : null;
  return { due: due.length, completed: completed.length, completion, onTime: onTimePercent };
}

export function annotateProduct(product, transactions, todayISO, windowDays, fastThreshold, lowThreshold) {
  const start = windowDays ? addDaysISO(todayISO, -(windowDays - 1)) : null;
  const salesInWindow = transactions.filter(
    (t) => t.product_code === product.code && t.type === 'sale' && (!start || t.transaction_date >= start)
  );
  const purchasedInWindow = transactions.filter(
    (t) => t.product_code === product.code && t.type === 'purchase' && (!start || t.transaction_date >= start)
  );
  const soldUnits = salesInWindow.reduce((sum, t) => sum + Number(t.units || 0), 0);
  const purchasedUnits = purchasedInWindow.reduce((sum, t) => sum + Number(t.units || 0), 0);
  const saleValue = salesInWindow.reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const purchaseValue = purchasedInWindow.reduce((sum, t) => sum + Number(t.amount || 0), 0);
  return {
    ...product,
    soldUnits,
    purchasedUnits,
    saleValue,
    purchaseValue,
    movement: movementCategory(soldUnits, fastThreshold),
    isLow: lowStock(product.current_stock, lowThreshold || 3),
  };
}

export function popularProductsByCategory(products, transactions, todayISO, windowDays) {
  const start = addDaysISO(todayISO, -(windowDays - 1));
  const sales = transactions.filter((t) => t.type === 'sale' && t.transaction_date >= start);
  const byCategory = {};
  for (const t of sales) {
    const product = products.find((p) => p.code === t.product_code);
    if (!product) continue;
    const category = product.category || 'Uncategorised';
    if (!byCategory[category]) byCategory[category] = [];
    const entry = byCategory[category].find((e) => e.code === t.product_code);
    if (entry) entry.units += Number(t.units || 0);
    else byCategory[category].push({ code: t.product_code, name: product.name, units: Number(t.units || 0) });
  }
  const result = {};
  for (const category of Object.keys(byCategory).sort()) {
    const list = byCategory[category].sort((a, b) => b.units - a.units || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
    result[category] = list[0] || null;
  }
  return result;
}

export function filterProducts(products, { search, category, movement, lowStock: lowFilter, fastThreshold, lowThreshold, windowDays, todayISO }) {
  const term = (search || '').toLowerCase();
  return products.filter((p) => {
    if (term && !(`${p.code} ${p.name}`).toLowerCase().includes(term)) return false;
    if (category && p.category !== category) return false;
    if (lowFilter && p.isLow !== true) return false;
    if (movement && p.movement !== movement) return false;
    return true;
  });
}

function addDaysISO(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  const Y = date.getUTCFullYear();
  const M = String(date.getUTCMonth() + 1).padStart(2, '0');
  const D = String(date.getUTCDate()).padStart(2, '0');
  return `${Y}-${M}-${D}`;
}
