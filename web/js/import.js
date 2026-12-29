import { formatMoney, formatUnits, escapeHtml } from './format.js';

const CODE_REGEX = /^[A-Za-z0-9_-]{1,32}$/;

export function render(container, api, toast, onImported) {
  container.innerHTML = `
    <div class="import-panel">
      <div class="import-grid">
        <div class="field">
          <label>Stock file</label>
          <input type="file" id="im-stock" accept=".xlsx,.xls,.csv">
        </div>
        <div class="field">
          <label>Product list</label>
          <input type="file" id="im-list" accept=".xlsx,.xls,.csv">
        </div>
        <div class="field actions">
          <button type="button" class="button button-primary" id="im-parse">Preview import</button>
        </div>
      </div>
      <div id="im-message" class="message message-error" hidden></div>
      <div id="im-stats" class="import-hint"></div>
      <div class="import-preview">
        <table class="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Category</th>
              <th>Opening stock</th>
              <th>MRP</th>
              <th>Source</th>
              <th>Status</th>
              <th>Message</th>
            </tr>
          </thead>
          <tbody id="im-rows"></tbody>
        </table>
      </div>
      <div class="field actions">
        <button type="button" class="button button-primary" id="im-import" disabled>Import approved rows</button>
      </div>
    </div>
  `;

  const stockInput = container.querySelector('#im-stock');
  const listInput = container.querySelector('#im-list');
  const parseBtn = container.querySelector('#im-parse');
  const importBtn = container.querySelector('#im-import');
  const messageEl = container.querySelector('#im-message');
  const statsEl = container.querySelector('#im-stats');
  const rowsEl = container.querySelector('#im-rows');

  let entries = [];

  function showMessage(text) {
    messageEl.textContent = text;
    messageEl.hidden = false;
  }
  function hideMessage() {
    messageEl.hidden = true;
  }

  async function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
      if (file.name.toLowerCase().endsWith('.csv')) {
        reader.readAsText(file);
      } else {
        reader.readAsArrayBuffer(file);
      }
    });
  }

  function normalizeHeader(cell) {
    return String(cell == null ? '' : cell).trim().toLowerCase();
  }

  function findHeaderRow(rows) {
    for (let i = 0; i < rows.length; i++) {
      const cells = rows[i].map(normalizeHeader);
      const hasCode = cells.some((c) => c === 'code');
      const hasName = cells.some((c) => c === 'name' || c.includes('name'));
      if (hasCode && hasName) return i;
    }
    return -1;
  }

  function columnIndex(headers, names) {
    for (const name of names) {
      const idx = headers.findIndex((h) => h === name || h.includes(name));
      if (idx !== -1) return idx;
    }
    return -1;
  }

  function parseNumber(cell) {
    if (cell == null || cell === '') return null;
    const n = Number(String(cell).replace(/,/g, '').trim());
    return Number.isFinite(n) ? n : null;
  }

  function isBlankRow(row) {
    return row.every((cell) => cell == null || String(cell).trim() === '');
  }

  function parseFile(rows, isProductList) {
    const headerIndex = findHeaderRow(rows);
    if (headerIndex === -1) throw new Error('Could not find header row with Code and Name');
    const headers = rows[headerIndex].map(normalizeHeader);
    const codeIdx = columnIndex(headers, ['code']);
    const nameIdx = columnIndex(headers, ['name']);
    const stockIdx = columnIndex(headers, ['stock']);
    const mrpIdx = columnIndex(headers, ['mrp']);
    const rowsOut = [];
    const seen = {};
    for (let i = headerIndex + 1; i < rows.length; i++) {
      const row = rows[i];
      if (isBlankRow(row)) continue;
      const codeCell = row[codeIdx];
      const nameCell = row[nameIdx];
      const code = String(codeCell == null ? '' : codeCell).trim().toUpperCase();
      const name = String(nameCell == null ? '' : nameCell).trim();
      const stock = stockIdx !== -1 ? parseNumber(row[stockIdx]) : null;
      const mrp = mrpIdx !== -1 ? parseNumber(row[mrpIdx]) : null;
      const entry = {
        code,
        name,
        stock,
        mrp,
        category: 'Uncategorised',
        source: isProductList ? 'list' : 'stock',
        warnings: [],
        invalid: false,
        reason: '',
      };
      if (!CODE_REGEX.test(code)) {
        entry.invalid = true;
        entry.reason = 'Invalid code';
      }
      if (isProductList) {
        if (mrp == null) { entry.mrp = 0; entry.warnings.push('MRP blank; treated as ৳0'); }
        else if (mrp < 0) { entry.invalid = true; entry.reason = 'Negative MRP'; }
      } else {
        if (stock == null) { entry.stock = 0; entry.warnings.push('Stock blank; treated as 0'); }
        else if (stock < 0) { entry.invalid = true; entry.reason = 'Negative opening stock'; }
      }
      if (seen[code]) {
        entry.invalid = true;
        entry.reason = 'Duplicate code in file';
        seen[code].invalid = true;
        seen[code].reason = 'Duplicate code in file';
      } else {
        seen[code] = entry;
      }
      rowsOut.push(entry);
    }
    return rowsOut;
  }

  async function parseSpreadsheet(file, isProductList) {
    const raw = await readFile(file);
    const isCSV = file.name.toLowerCase().endsWith('.csv');
    const workbook = XLSX.read(raw, { type: isCSV ? 'string' : 'array' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
    return parseFile(rows, isProductList);
  }

  function mergeEntries(stockEntries, listEntries) {
    const byCode = {};
    const add = (entry, source) => {
      if (!byCode[entry.code]) byCode[entry.code] = { ...entry, source, warnings: [...entry.warnings] };
      else {
        const existing = byCode[entry.code];
        if (source === 'stock') {
          if (existing.stock == null && entry.stock != null) existing.stock = entry.stock;
          existing.warnings.push(...entry.warnings);
        } else {
          if (existing.mrp == null && entry.mrp != null) existing.mrp = entry.mrp;
          existing.warnings.push(...entry.warnings);
        }
        existing.source = existing.source === 'stock' && source === 'list' ? 'stock+list' : existing.source;
      }
    };
    for (const e of stockEntries) add(e, 'stock');
    for (const e of listEntries) add(e, 'list');
    return Object.values(byCode).map((entry) => {
      const stock = entry.stock == null ? 0 : entry.stock;
      const mrp = entry.mrp == null ? 0 : entry.mrp;
      const name = entry.name || '';
      const merged = {
        code: entry.code,
        name,
        category: entry.category || 'Uncategorised',
        opening_stock: stock,
        mrp,
        source: entry.source || 'stock',
        warnings: [...entry.warnings],
        invalid: entry.invalid,
        reason: entry.reason || '',
      };
      if (!CODE_REGEX.test(merged.code)) { merged.invalid = true; merged.reason = 'Invalid code'; }
      if (merged.name === '') { merged.invalid = true; merged.reason = 'Missing name'; }
      if (stock < 0) { merged.invalid = true; merged.reason = 'Negative opening stock'; }
      if (mrp < 0) { merged.invalid = true; merged.reason = 'Negative MRP'; }
      if (entry.source === 'stock' && !listEntries.some((l) => l.code === entry.code)) {
        merged.warnings.push('No matching product list row; MRP imported as ৳0');
      }
      if (entry.source === 'list' && !stockEntries.some((s) => s.code === entry.code)) {
        merged.warnings.push('No matching stock row; opening stock imported as 0');
      }
      return merged;
    });
  }

  function renderPreview() {
    rowsEl.innerHTML = '';
    let valid = 0, invalid = 0, warn = 0;
    for (const e of entries) {
      if (e.invalid) invalid++;
      else if (e.warnings.length) warn++;
      else valid++;
      const tr = document.createElement('tr');
      const statusClass = e.invalid ? 'row-invalid' : e.warnings.length ? 'row-warn' : 'row-ok';
      tr.innerHTML = `
        <td>${escapeHtml(e.code)}</td>
        <td>${escapeHtml(e.name)}</td>
        <td>${escapeHtml(e.category)}</td>
        <td>${formatUnits(e.opening_stock)}</td>
        <td>${formatMoney(e.mrp)}</td>
        <td>${escapeHtml(e.source)}</td>
        <td class="${statusClass}">${e.invalid ? 'Invalid' : e.warnings.length ? 'Warning' : 'OK'}</td>
        <td>${escapeHtml(e.reason || e.warnings.join('; '))}</td>
      `;
      rowsEl.appendChild(tr);
    }
    statsEl.textContent = `${valid} valid, ${warn} warning, ${invalid} invalid`;
    importBtn.disabled = invalid > 0 || entries.length === 0;
  }

  parseBtn.addEventListener('click', async () => {
    hideMessage();
    const stockFile = stockInput.files[0];
    const listFile = listInput.files[0];
    if (!stockFile || !listFile) {
      showMessage('Select both the stock file and product list.');
      return;
    }
    try {
      parseBtn.disabled = true;
      parseBtn.textContent = 'Parsing...';
      const [stockEntries, listEntries] = await Promise.all([
        parseSpreadsheet(stockFile, false),
        parseSpreadsheet(listFile, true),
      ]);
      entries = mergeEntries(stockEntries, listEntries);
      renderPreview();
    } catch (err) {
      showMessage(err.message || 'Failed to parse files');
    } finally {
      parseBtn.disabled = false;
      parseBtn.textContent = 'Preview import';
    }
  });

  importBtn.addEventListener('click', async () => {
    hideMessage();
    const payload = entries.filter((e) => !e.invalid).map((e) => ({
      code: e.code,
      name: e.name,
      category: e.category,
      opening_stock: e.opening_stock,
      mrp: e.mrp,
    }));
    if (payload.length === 0) {
      showMessage('No valid rows to import.');
      return;
    }
    try {
      importBtn.disabled = true;
      importBtn.textContent = 'Importing...';
      const count = await api.importProducts(payload);
      toast(`Imported ${count} product${count === 1 ? '' : 's'}`);
      stockInput.value = '';
      listInput.value = '';
      entries = [];
      renderPreview();
      if (onImported) onImported();
    } catch (err) {
      showMessage(err.message || 'Import failed');
    } finally {
      importBtn.disabled = false;
      importBtn.textContent = 'Import approved rows';
    }
  });
}
