import { formatMoney, formatUnits, formatDateGB, todayDhakaISO, parseUnits, parseMoney, escapeHtml } from './format.js';

export function render(panel, api, profile, utils) {
  const toast = utils.toast;
  const isManager = profile.role === 'manager' || profile.role === 'admin';

  panel.innerHTML = `
    <div class="card">
      <div class="form-grid">
        <div class="field">
          <label>Product</label>
          <select id="sl-product" required></select>
        </div>
        <div class="field">
          <label>Type</label>
          <select id="sl-type">
            <option value="sale">Sale</option>
            <option value="purchase">Purchase</option>
          </select>
        </div>
        <div class="field">
          <label>Units</label>
          <input type="number" id="sl-units" placeholder="0" min="0" step="0.001">
        </div>
        <div class="field">
          <label>Amount (BDT)</label>
          <input type="text" id="sl-amount" placeholder="0.00">
        </div>
        <div class="field">
          <label>Date</label>
          <input type="date" id="sl-date" value="${todayDhakaISO()}" min="2026-12-28">
        </div>
        <div class="field actions">
          <button type="button" class="button button-primary" id="sl-record">Record transaction</button>
        </div>
      </div>
      <div class="field">
        <label id="sl-mrp-label">MRP: &#8212;</label>
      </div>
      <div id="sl-message" class="message message-error" hidden></div>
    </div>

    <div class="card">
      <div class="summary-grid">
        <div class="summary-card"><div class="value" id="sl-sales-amount">৳0.00</div><div class="label">Sales amount</div></div>
        <div class="summary-card"><div class="value" id="sl-units-sold">0</div><div class="label">Units sold</div></div>
        <div class="summary-card"><div class="value" id="sl-units-purchased">0</div><div class="label">Units purchased</div></div>
        <div class="summary-card"><div class="value" id="sl-purchase-value">৳0.00</div><div class="label">Purchase value</div></div>
      </div>
    </div>

    <div class="card">
      <div class="filter-controls">
        <input type="text" id="sl-search" placeholder="Search transactions">
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Type</th>
              <th>Units</th>
              <th>Amount</th>
              <th>Date</th>
              <th>Recorded by</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="sl-rows"></tbody>
        </table>
      </div>
      <div id="sl-empty" class="empty-state hidden"><div class="emoji">&#128203;</div><p>No transactions yet.</p></div>
    </div>
  `;

  const productSelect = panel.querySelector('#sl-product');
  const typeSelect = panel.querySelector('#sl-type');
  const unitsInput = panel.querySelector('#sl-units');
  const amountInput = panel.querySelector('#sl-amount');
  const dateInput = panel.querySelector('#sl-date');
  const recordBtn = panel.querySelector('#sl-record');
  const mrpLabel = panel.querySelector('#sl-mrp-label');
  const messageEl = panel.querySelector('#sl-message');
  const rowsEl = panel.querySelector('#sl-rows');
  const emptyEl = panel.querySelector('#sl-empty');
  const totals = {
    salesAmount: panel.querySelector('#sl-sales-amount'),
    unitsSold: panel.querySelector('#sl-units-sold'),
    unitsPurchased: panel.querySelector('#sl-units-purchased'),
    purchaseValue: panel.querySelector('#sl-purchase-value'),
  };

  let products = [];
  let transactions = [];
  let selectedMrp = 0;

  async function load() {
    try {
      const [productList, txnList] = await Promise.all([api.listProducts(), api.listTransactions()]);
      products = productList;
      transactions = txnList;
      productSelect.innerHTML = '';
      for (const p of products) {
        const option = document.createElement('option');
        option.value = p.code;
        option.textContent = `${p.code} &mdash; ${p.name}`;
        option.dataset.mrp = Number(p.mrp || 0);
        productSelect.appendChild(option);
      }
      selectedMrp = Number(productSelect.options[productSelect.selectedIndex]?.dataset.mrp || 0);
      mrpLabel.textContent = `MRP: ${formatMoney(selectedMrp)}`;
      renderTable();
      renderTotals();
    } catch (err) {
      messageEl.textContent = err.message || 'Failed to load sales data';
      messageEl.hidden = false;
    }
  }

  function updateAmountDefault() {
    if (typeSelect.value === 'sale') {
      const units = parseUnits(unitsInput.value) || 0;
      const defaultAmount = selectedMrp * units;
      if (amountInput.value === '') amountInput.value = defaultAmount.toFixed(2);
    }
  }

  productSelect.addEventListener('change', () => {
    selectedMrp = Number(productSelect.options[productSelect.selectedIndex].dataset.mrp || 0);
    mrpLabel.textContent = `MRP: ${formatMoney(selectedMrp)}`;
    if (typeSelect.value === 'sale') updateAmountDefault();
  });
  typeSelect.addEventListener('change', updateAmountDefault);
  unitsInput.addEventListener('input', updateAmountDefault);

  recordBtn.addEventListener('click', async () => {
    messageEl.hidden = true;
    const productCode = productSelect.value;
    const type = typeSelect.value;
    const units = parseUnits(unitsInput.value);
    const amount = parseMoney(amountInput.value);
    const date = dateInput.value;
    if (!productCode) { messageEl.textContent = 'Select a product'; messageEl.hidden = false; return; }
    if (units == null || units <= 0) { messageEl.textContent = 'Units must be greater than zero'; messageEl.hidden = false; return; }
    if (amount == null || amount < 0) { messageEl.textContent = 'Enter a valid amount'; messageEl.hidden = false; return; }
    if (!date) { messageEl.textContent = 'Enter a date'; messageEl.hidden = false; return; }
    try {
      recordBtn.disabled = true;
      recordBtn.textContent = 'Recording...';
      await api.recordTransaction(productCode, type, units, amount, date);
      toast(type === 'sale' ? 'Sale recorded' : 'Purchase recorded');
      unitsInput.value = '';
      amountInput.value = '';
      dateInput.value = todayDhakaISO();
      load();
    } catch (err) {
      messageEl.textContent = err.message || 'Failed to record transaction';
      messageEl.hidden = false;
    } finally {
      recordBtn.disabled = false;
      recordBtn.textContent = 'Record transaction';
    }
  });

  function renderTable() {
    const term = (panel.querySelector('#sl-search').value || '').toLowerCase();
    const list = transactions.filter((t) => {
      if (!term) return true;
      return `${t.product_code} ${t.product_name || ''} ${t.type} ${t.amount}`.toLowerCase().includes(term);
    });
    rowsEl.innerHTML = '';
    if (list.length === 0) {
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;
    for (const t of list) {
      const tr = document.createElement('tr');
      const actions = isManager
        ? `<button class="button button-sm button-danger sl-delete" data-id="${t.id}" data-desc="${escapeHtml(t.product_name || t.product_code)}">Delete</button>`
        : '';
      tr.innerHTML = `
        <td>${escapeHtml(t.product_name || t.product_code)}</td>
        <td>${escapeHtml(t.type)}</td>
        <td>${formatUnits(t.units)}</td>
        <td>${formatMoney(t.amount)}</td>
        <td>${formatDateGB(t.transaction_date)}</td>
        <td>${escapeHtml(t.recorded_by_name || '')}</td>
        <td>${actions}</td>
      `;
      rowsEl.appendChild(tr);
    }
  }

  function renderTotals() {
    let salesAmount = 0, unitsSold = 0, unitsPurchased = 0, purchaseValue = 0;
    for (const t of transactions) {
      if (t.type === 'sale') {
        salesAmount += Number(t.amount || 0);
        unitsSold += Number(t.units || 0);
      } else {
        unitsPurchased += Number(t.units || 0);
        purchaseValue += Number(t.amount || 0);
      }
    }
    totals.salesAmount.textContent = formatMoney(salesAmount);
    totals.unitsSold.textContent = formatUnits(unitsSold);
    totals.unitsPurchased.textContent = formatUnits(unitsPurchased);
    totals.purchaseValue.textContent = formatMoney(purchaseValue);
  }

  panel.querySelector('#sl-search').addEventListener('input', renderTable);

  rowsEl.addEventListener('click', async (e) => {
    const del = e.target.closest('.sl-delete');
    if (!del) return;
    if (!confirm(`Delete transaction for ${del.dataset.desc}?`)) return;
    try {
      await api.deleteTransaction(del.dataset.id);
      toast('Transaction deleted');
      load();
    } catch (err) {
      toast(err.message || 'Failed to delete transaction');
    }
  });

  load();
}
