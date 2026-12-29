import { formatMoney, formatUnits, formatDateGB, todayDhakaISO, escapeHtml } from './format.js';
import { annotateProduct, filterProducts, popularProductsByCategory, currentStock, movementCategory, lowStock } from './calc.js';
import * as importModule from './import.js';

export function render(panel, api, profile, utils) {
  const toast = utils.toast;
  const isManager = profile.role === 'manager' || profile.role === 'admin';

  const prefs = {
    fastThreshold: Number(localStorage.getItem('aciyamaha-fastThreshold') || 10),
    lowThreshold: Number(localStorage.getItem('aciyamaha-lowThreshold') || 3),
    window: Number(localStorage.getItem('aciyamaha-window') || 90),
  };
  if (![30, 90, 365].includes(prefs.window)) prefs.window = 90;

  panel.innerHTML = `
    <div class="card">
      <h2 style="margin-bottom:0.5rem;">Stock and movement</h2>
      <div class="filter-controls">
        <input type="text" id="pr-search" placeholder="Search code or name">
        <select id="pr-category"><option value="">All categories</option></select>
        <select id="pr-movement"><option value="">All movement</option><option value="fast-moving">Fast-moving</option><option value="slow-moving">Slow-moving</option><option value="non-moving">Non-moving</option></select>
        <label style="display:flex;align-items:center;gap:0.25rem;font-size:0.8125rem;color:var(--color-muted-foreground);"><input type="checkbox" id="pr-low"> Low stock (&le; threshold)</label>
      </div>
      <div class="import-grid">
        <div class="field">
          <label>Fast-moving threshold (units sold)</label>
          <input type="number" id="pr-fast-threshold" value="${prefs.fastThreshold}" min="0" step="1">
        </div>
        <div class="field">
          <label>Low-stock threshold (current stock)</label>
          <input type="number" id="pr-low-threshold" value="${prefs.lowThreshold}" min="0" step="1">
        </div>
        <div class="field">
          <label>Movement window (days)</label>
          <select id="pr-window"><option value="30">30 days</option><option value="90">90 days</option><option value="365">365 days</option></select>
        </div>
        <div class="field actions">
          <button type="button" class="button button-secondary" id="pr-save-prefs">Save preferences</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Category</th>
              <th>MRP</th>
              <th>Opening stock</th>
              <th>Purchased</th>
              <th>Sold</th>
              <th>Current stock</th>
              <th>Movement</th>
              <th>Low stock</th>
            </tr>
          </thead>
          <tbody id="pr-rows"></tbody>
        </table>
      </div>
      <div id="pr-empty" class="empty-state hidden"><div class="emoji">&#128204;</div><p>No products found.</p></div>
    </div>

    <div class="card">
      <h2 style="margin-bottom:0.5rem;">Most popular by category (selected window)</h2>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Category</th><th>Product</th><th>Units sold</th></tr>
          </thead>
          <tbody id="pr-popular-rows"></tbody>
        </table>
      </div>
      <div id="pr-popular-empty" class="empty-state hidden"><div class="emoji">&#128200;</div><p>No sales in the selected window.</p></div>
    </div>

    <div id="pr-import-container"></div>
  `;

  const searchInput = panel.querySelector('#pr-search');
  const categorySelect = panel.querySelector('#pr-category');
  const movementSelect = panel.querySelector('#pr-movement');
  const lowCheckbox = panel.querySelector('#pr-low');
  const fastInput = panel.querySelector('#pr-fast-threshold');
  const lowInput = panel.querySelector('#pr-low-threshold');
  const windowSelect = panel.querySelector('#pr-window');
  const savePrefs = panel.querySelector('#pr-save-prefs');
  const rowsEl = panel.querySelector('#pr-rows');
  const emptyEl = panel.querySelector('#pr-empty');
  const popularRows = panel.querySelector('#pr-popular-rows');
  const popularEmpty = panel.querySelector('#pr-popular-empty');
  const importContainer = panel.querySelector('#pr-import-container');

  windowSelect.value = String(prefs.window);

  let products = [];
  let transactions = [];

  async function load() {
    try {
      const [productList, txnList] = await Promise.all([api.listProducts(), api.listTransactions()]);
      products = productList;
      transactions = txnList;
      categorySelect.innerHTML = '<option value="">All categories</option>';
      const categories = [...new Set(products.map((p) => p.category || 'Uncategorised'))].sort();
      for (const c of categories) {
        const option = document.createElement('option');
        option.value = c;
        option.textContent = c;
        categorySelect.appendChild(option);
      }
      renderTable();
      renderPopular();
    } catch (err) {
      toast(err.message || 'Failed to load products');
    }
  }

  function annotated() {
    const today = todayDhakaISO();
    return products.map((p) => annotateProduct(p, transactions, today, prefs.window, prefs.fastThreshold, prefs.lowThreshold));
  }

  function renderTable() {
    const list = filterProducts(annotated(), {
      search: searchInput.value,
      category: categorySelect.value,
      movement: movementSelect.value,
      lowStock: lowCheckbox.checked,
      fastThreshold: prefs.fastThreshold,
      lowThreshold: prefs.lowThreshold,
      windowDays: prefs.window,
      todayISO: todayDhakaISO(),
    });
    rowsEl.innerHTML = '';
    if (list.length === 0) {
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;
    for (const p of list) {
      const tr = document.createElement('tr');
      const movementClass = p.movement === 'fast-moving' ? 'row-ok' : p.movement === 'slow-moving' ? 'row-warn' : 'row-invalid';
      const lowClass = p.isLow ? 'row-invalid' : '';
      tr.innerHTML = `
        <td>${escapeHtml(p.code)}</td>
        <td>${escapeHtml(p.name)}</td>
        <td>${escapeHtml(p.category || 'Uncategorised')}</td>
        <td>${formatMoney(p.mrp)}</td>
        <td>${formatUnits(p.opening_stock)}</td>
        <td>${formatUnits(p.purchasedUnits)}</td>
        <td>${formatUnits(p.soldUnits)}</td>
        <td class="${lowClass}">${formatUnits(p.current_stock)}</td>
        <td class="${movementClass}">${escapeHtml(p.movement)}</td>
        <td>${p.isLow ? 'Yes' : 'No'}</td>
      `;
      rowsEl.appendChild(tr);
    }
  }

  function renderPopular() {
    const today = todayDhakaISO();
    const popular = popularProductsByCategory(products, transactions, today, prefs.window);
    popularRows.innerHTML = '';
    const entries = [];
    for (const [category, product] of Object.entries(popular)) {
      if (product) entries.push({ category, product });
    }
    entries.sort((a, b) => a.category.localeCompare(b.category));
    if (entries.length === 0) {
      popularEmpty.hidden = false;
      return;
    }
    popularEmpty.hidden = true;
    for (const { category, product } of entries) {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(category)}</td>
        <td>${escapeHtml(product.name)} (${escapeHtml(product.code)})</td>
        <td>${formatUnits(product.units)}</td>
      `;
      popularRows.appendChild(tr);
    }
  }

  savePrefs.addEventListener('click', () => {
    prefs.fastThreshold = Number(fastInput.value) || 10;
    prefs.lowThreshold = Number(lowInput.value) || 3;
    prefs.window = Number(windowSelect.value) || 90;
    localStorage.setItem('aciyamaha-fastThreshold', String(prefs.fastThreshold));
    localStorage.setItem('aciyamaha-lowThreshold', String(prefs.lowThreshold));
    localStorage.setItem('aciyamaha-window', String(prefs.window));
    toast('Preferences saved');
    renderTable();
    renderPopular();
  });

  searchInput.addEventListener('input', renderTable);
  categorySelect.addEventListener('change', renderTable);
  movementSelect.addEventListener('change', renderTable);
  lowCheckbox.addEventListener('change', renderTable);

  if (isManager) {
    importModule.render(importContainer, api, toast);
  } else {
    importContainer.innerHTML = '';
  }

  load();
}
