import { formatDateGB, todayDhakaISO, startOfWeekSundayISO, endOfWeekISO, startOfMonthISO, endOfMonthISO, formatPeriodLabel, kpiScore, overallKpiScore, taskStatsForPeriod, escapeHtml } from './format.js';

export function render(panel, api, profile, utils) {
  const toast = utils.toast;
  const isManager = profile.role === 'manager' || profile.role === 'admin';
  const today = todayDhakaISO();
  const weekStart = startOfWeekSundayISO(today);
  const monthStart = startOfMonthISO(today);

  panel.innerHTML = `
    <div class="card">
      <div class="filter-controls">
        ${isManager ? `
          <label style="font-size:0.8125rem;color:var(--color-muted-foreground);">Employee</label>
          <select id="perf-employee"></select>
        ` : ''}
        <label style="font-size:0.8125rem;color:var(--color-muted-foreground);">Period</label>
        <select id="perf-period-type"><option value="week">Week</option><option value="month">Month</option></select>
        <label style="font-size:0.8125rem;color:var(--color-muted-foreground);">Start date</label>
        <input type="date" id="perf-period-start" value="${weekStart}">
      </div>
      ${isManager ? `
      <div class="form-grid">
        <div class="field">
          <label>KPI title</label>
          <input type="text" id="perf-kpi-title" placeholder="KPI title">
        </div>
        <div class="field">
          <label>Target</label>
          <input type="number" id="perf-kpi-target" placeholder="0" min="0" step="0.01">
        </div>
        <div class="field">
          <label>Actual</label>
          <input type="number" id="perf-kpi-actual" placeholder="0" min="0" step="0.01">
        </div>
        <div class="field actions">
          <button type="button" class="button button-primary" id="perf-kpi-save">Save KPI</button>
        </div>
      </div>
      <div id="perf-kpi-message" class="message message-error" hidden></div>
      ` : ''}
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="label">Tasks due</div><div class="value" id="perf-due">0</div></div>
      <div class="kpi-card"><div class="label">Completed</div><div class="value" id="perf-completed">0</div></div>
      <div class="kpi-card"><div class="label">Completion %</div><div class="value" id="perf-completion">&#8212;</div></div>
      <div class="kpi-card"><div class="label">On-time %</div><div class="value" id="perf-ontime">&#8212;</div></div>
      <div class="kpi-card"><div class="label">Overall KPI score</div><div class="value" id="perf-overall">&#8212;</div></div>
    </div>

    <div class="card">
      <h2 style="margin-bottom:0.5rem;">KPI scores</h2>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Title</th><th>Period</th><th>Target</th><th>Actual</th><th>Score</th><th>Actions</th></tr>
          </thead>
          <tbody id="perf-kpi-rows"></tbody>
        </table>
      </div>
      <div id="perf-kpi-empty" class="empty-state hidden"><div class="emoji">&#128200;</div><p>No KPIs for this period.</p></div>
    </div>
  `;

  const employeeSelect = panel.querySelector('#perf-employee');
  const periodType = panel.querySelector('#perf-period-type');
  const periodStart = panel.querySelector('#perf-period-start');
  const kpiTitle = panel.querySelector('#perf-kpi-title');
  const kpiTarget = panel.querySelector('#perf-kpi-target');
  const kpiActual = panel.querySelector('#perf-kpi-actual');
  const kpiSave = panel.querySelector('#perf-kpi-save');
  const kpiMessage = panel.querySelector('#perf-kpi-message');
  const rowsEl = panel.querySelector('#perf-kpi-rows');
  const emptyEl = panel.querySelector('#perf-kpi-empty');
  const els = {
    due: panel.querySelector('#perf-due'),
    completed: panel.querySelector('#perf-completed'),
    completion: panel.querySelector('#perf-completion'),
    ontime: panel.querySelector('#perf-ontime'),
    overall: panel.querySelector('#perf-overall'),
  };

  let tasks = [];
  let kpis = [];
  let profiles = [];

  async function load() {
    try {
      const [taskList, kpiList, profileList] = await Promise.all([api.listTasks(), api.listKpis(), api.listProfiles()]);
      tasks = taskList;
      kpis = kpiList;
      profiles = profileList;
      if (isManager) {
        employeeSelect.innerHTML = '';
        for (const p of profiles.filter((p) => p.approved)) {
          const option = document.createElement('option');
          option.value = p.id;
          option.textContent = `${p.full_name} (${p.role})`;
          if (p.id === profile.id) option.selected = true;
          employeeSelect.appendChild(option);
        }
      }
      periodStart.value = periodType.value === 'week' ? weekStart : monthStart;
      render();
    } catch (err) {
      kpiMessage.textContent = err.message || 'Failed to load performance data';
      kpiMessage.hidden = false;
    }
  }

  function currentEmployeeId() {
    return isManager ? employeeSelect.value : profile.id;
  }

  function periodBounds() {
    const start = periodStart.value;
    if (!start) return { start: weekStart, end: endOfWeekISO(weekStart) };
    if (periodType.value === 'week') return { start, end: endOfWeekISO(start) };
    return { start, end: endOfMonthISO(start) };
  }

  function render() {
    const employeeId = currentEmployeeId();
    const { start, end } = periodBounds();
    const employeeTasks = tasks.filter((t) => t.assigned_to === employeeId);
    const stats = taskStatsForPeriod(employeeTasks, start, end);
    const periodKpis = kpis.filter((k) => k.employee_id === employeeId && k.period_type === periodType.value && k.period_start === start);
    const scores = periodKpis.map((k) => kpiScore(k.actual, k.target));
    const overall = overallKpiScore(scores);

    els.due.textContent = stats.due;
    els.completed.textContent = stats.completed;
    els.completion.textContent = stats.completion == null ? '&#8212;' : stats.completion.toFixed(0) + '%';
    els.ontime.textContent = stats.onTime == null ? '&#8212;' : stats.onTime.toFixed(0) + '%';
    els.overall.textContent = overall == null ? '&#8212;' : overall.toFixed(0) + '%';
    els.overall.classList.toggle('neutral', overall == null);

    const label = periodType.value === 'week' ? formatPeriodLabel('week', start, end) : formatPeriodLabel('month', start, end);
    panel.querySelector('.card h2')?.textContent ? null : null;

    rowsEl.innerHTML = '';
    if (periodKpis.length === 0) {
      emptyEl.hidden = false;
    } else {
      emptyEl.hidden = true;
      for (const k of periodKpis) {
        const score = kpiScore(k.actual, k.target);
        const tr = document.createElement('tr');
        const canDelete = isManager;
        tr.innerHTML = `
          <td>${escapeHtml(k.title)}</td>
          <td>${label}</td>
          <td>${Number(k.target || 0).toFixed(2)}</td>
          <td>${Number(k.actual || 0).toFixed(2)}</td>
          <td>${score.toFixed(0)}%</td>
          <td>${canDelete ? `<button class="button button-sm button-danger mg-delete-kpi" data-id="${k.id}">Delete</button>` : ''}</td>
        `;
        rowsEl.appendChild(tr);
      }
    }
  }

  periodType.addEventListener('change', () => {
    periodStart.value = periodType.value === 'week' ? weekStart : monthStart;
    render();
  });
  periodStart.addEventListener('change', render);
  if (employeeSelect) employeeSelect.addEventListener('change', render);

  kpiSave.addEventListener('click', async () => {
    kpiMessage.hidden = true;
    const employeeId = currentEmployeeId();
    const title = kpiTitle.value.trim();
    const target = parseFloat(kpiTarget.value);
    const actual = parseFloat(kpiActual.value) || 0;
    const { start } = periodBounds();
    if (!title || !kpiTarget.value || target <= 0) {
      kpiMessage.textContent = 'Enter title and a target greater than zero';
      kpiMessage.hidden = false;
      return;
    }
    if (periodType.value === 'week' && startOfWeekSundayISO(start) !== start) {
      kpiMessage.textContent = 'A weekly period must start on a Sunday';
      kpiMessage.hidden = false;
      return;
    }
    if (periodType.value === 'month' && start !== startOfMonthISO(start)) {
      kpiMessage.textContent = 'A monthly period must start on the first day of a month';
      kpiMessage.hidden = false;
      return;
    }
    try {
      kpiSave.disabled = true;
      kpiSave.textContent = 'Saving...';
      await api.upsertKpi(employeeId, title, periodType.value, start, target, actual);
      kpiTitle.value = '';
      kpiTarget.value = '';
      kpiActual.value = '';
      toast('KPI saved');
      load();
    } catch (err) {
      kpiMessage.textContent = err.message || 'Failed to save KPI';
      kpiMessage.hidden = false;
    } finally {
      kpiSave.disabled = false;
      kpiSave.textContent = 'Save KPI';
    }
  });

  rowsEl.addEventListener('click', async (e) => {
    const del = e.target.closest('.mg-delete-kpi');
    if (!del) return;
    if (!confirm('Delete this KPI?')) return;
    try {
      await api.deleteKpi(del.dataset.id);
      toast('KPI deleted');
      load();
    } catch (err) {
      toast(err.message || 'Failed to delete KPI');
    }
  });

  load();
}
