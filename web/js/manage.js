import { formatDateGB, todayDhakaISO, escapeHtml } from './format.js';

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

export function render(panel, api, profile, utils) {
  const toast = utils.toast;
  panel.innerHTML = `
    <div class="card">
      <h2 style="margin-bottom:0.75rem;">Assign task</h2>
      <div class="form-grid">
        <div class="field">
          <label>Assignee</label>
          <select id="mg-task-assignee" required></select>
        </div>
        <div class="field">
          <label>Description</label>
          <input type="text" id="mg-task-description" placeholder="Task description" maxlength="500">
        </div>
        <div class="field">
          <label>Priority</label>
          <select id="mg-task-priority">
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="low">Low</option>
          </select>
        </div>
        <div class="field">
          <label>Deadline</label>
          <input type="date" id="mg-task-deadline">
        </div>
        <div class="field actions">
          <button type="button" class="button button-primary" id="mg-task-add">Assign task</button>
        </div>
      </div>
      <div id="mg-task-message" class="message message-error" hidden></div>
    </div>

    <div class="card">
      <h2 style="margin-bottom:0.5rem;">All tasks</h2>
      <div class="filter-controls">
        <label style="font-size:0.8125rem;color:var(--color-muted-foreground);">Employee</label>
        <select id="mg-filter-employee"><option value="">All employees</option></select>
        <label style="font-size:0.8125rem;color:var(--color-muted-foreground);">Status</label>
        <select id="mg-filter-status"><option value="">All statuses</option><option value="assigned">Assigned</option><option value="pending">Pending</option><option value="completed">Completed</option></select>
        <input type="text" id="mg-filter-search" placeholder="Search description">
      </div>
      <div class="summary-grid">
        <div class="summary-card"><div class="value" id="mg-count-assigned">0</div><div class="label">Assigned</div></div>
        <div class="summary-card"><div class="value" id="mg-count-pending">0</div><div class="label">Pending</div></div>
        <div class="summary-card"><div class="value" id="mg-count-completed">0</div><div class="label">Completed</div></div>
        <div class="summary-card"><div class="value" id="mg-count-overdue">0</div><div class="label">Overdue</div></div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Description</th>
              <th>Assignee</th>
              <th>Priority</th>
              <th>Deadline</th>
              <th>Status</th>
              <th>Created by</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="mg-task-rows"></tbody>
        </table>
      </div>
      <div id="mg-empty" class="empty-state hidden"><div class="emoji">&#128680;</div><p>No tasks found.</p></div>
    </div>

    <div class="card">
      <h2 style="margin-bottom:0.5rem;">Team and approvals</h2>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Designation</th>
              <th>Role</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="mg-team-rows"></tbody>
        </table>
      </div>
      <div id="mg-team-empty" class="empty-state hidden"><div class="emoji">&#128100;</div><p>No team members found.</p></div>
    </div>
  `;

  const assigneeSelect = panel.querySelector('#mg-task-assignee');
  const filterEmployee = panel.querySelector('#mg-filter-employee');
  const filterStatus = panel.querySelector('#mg-filter-status');
  const filterSearch = panel.querySelector('#mg-filter-search');
  const counts = {
    assigned: panel.querySelector('#mg-count-assigned'),
    pending: panel.querySelector('#mg-count-pending'),
    completed: panel.querySelector('#mg-count-completed'),
    overdue: panel.querySelector('#mg-count-overdue'),
  };
  const rowsEl = panel.querySelector('#mg-task-rows');
  const emptyEl = panel.querySelector('#mg-empty');
  const teamRowsEl = panel.querySelector('#mg-team-rows');
  const teamEmptyEl = panel.querySelector('#mg-team-empty');
  const messageEl = panel.querySelector('#mg-task-message');

  let tasks = [];
  let profiles = [];

  async function load() {
    try {
      const [taskList, profileList] = await Promise.all([api.listTasks(), api.listProfiles()]);
      tasks = taskList;
      profiles = profileList;
      renderAssignees();
      renderFilters();
      renderTasks();
      renderTeam();
    } catch (err) {
      messageEl.textContent = err.message || 'Failed to load manage data';
      messageEl.hidden = false;
    }
  }

  function renderAssignees() {
    assigneeSelect.innerHTML = '';
    filterEmployee.innerHTML = '<option value="">All employees</option>';
    const approved = profiles.filter((p) => p.approved);
    for (const p of approved) {
      const option = document.createElement('option');
      option.value = p.id;
      option.textContent = `${p.full_name} (${p.designation || 'No designation'})`;
      assigneeSelect.appendChild(option);
      const foption = option.cloneNode(true);
      filterEmployee.appendChild(foption);
    }
  }

  function renderFilters() {
    filterStatus.innerHTML = '<option value="">All statuses</option><option value="assigned">Assigned</option><option value="pending">Pending</option><option value="completed">Completed</option>';
  }

  function filteredTasks() {
    const employee = filterEmployee.value;
    const status = filterStatus.value;
    const term = (filterSearch.value || '').toLowerCase();
    return tasks.filter((t) => {
      if (employee && t.assigned_to !== employee) return false;
      if (status && t.status !== status) return false;
      if (term && !t.description.toLowerCase().includes(term)) return false;
      return true;
    }).sort((a, b) => {
      const pa = PRIORITY_ORDER[a.priority] ?? 9;
      const pb = PRIORITY_ORDER[b.priority] ?? 9;
      if (pa !== pb) return pa - pb;
      if (a.deadline < b.deadline) return -1;
      if (a.deadline > b.deadline) return 1;
      return 0;
    });
  }

  function renderTasks() {
    const list = filteredTasks();
    const today = todayDhakaISO();
    let assigned = 0, pending = 0, completed = 0, overdue = 0;
    rowsEl.innerHTML = '';
    for (const t of list) {
      if (t.status === 'assigned') assigned++;
      else if (t.status === 'pending') pending++;
      else if (t.status === 'completed') completed++;
      if (t.status !== 'completed' && t.deadline < today) overdue++;
      const tr = document.createElement('tr');
      const overdueHtml = (t.status !== 'completed' && t.deadline < today) ? '<span class="overdue"> &middot; overdue</span>' : '';
      const canEdit = profile.role === 'manager' || profile.role === 'admin';
      const actions = canEdit
        ? `<button class="button button-sm button-secondary mg-edit" data-id="${t.id}">Edit</button>
           <button class="button button-sm button-danger mg-delete" data-id="${t.id}" data-desc="${escapeHtml(t.description)}">Delete</button>`
        : '';
      tr.innerHTML = `
        <td>${escapeHtml(t.description)}</td>
        <td>${escapeHtml(t.assignee_name || t.assigned_to)}</td>
        <td><span class="priority-${t.priority}">${escapeHtml(t.priority)}</span></td>
        <td>${formatDateGB(t.deadline)}</td>
        <td><span class="status-badge status-${t.status}">${escapeHtml(t.status)}</span>${overdueHtml}</td>
        <td>${escapeHtml(t.created_by_name || '')} (${escapeHtml(t.created_by_role || '')})</td>
        <td>${actions}</td>
      `;
      rowsEl.appendChild(tr);
    }
    counts.assigned.textContent = assigned;
    counts.pending.textContent = pending;
    counts.completed.textContent = completed;
    counts.overdue.textContent = overdue;
    counts.overdue.classList.toggle('overdue', overdue > 0);
    emptyEl.hidden = list.length > 0;
  }

  function renderTeam() {
    teamRowsEl.innerHTML = '';
    if (profiles.length === 0) {
      teamEmptyEl.hidden = false;
      return;
    }
    teamEmptyEl.hidden = true;
    const isAdmin = profile.role === 'admin';
    for (const p of profiles) {
      const tr = document.createElement('tr');
      const statusHtml = p.approved ? '<span class="status-badge status-completed">Approved</span>' : '<span class="status-badge status-pending">Awaiting approval</span>';
      let actions = '';
      if (!p.approved) {
        actions += `<button class="button button-sm button-secondary mg-approve" data-id="${p.id}" data-approved="true">Approve</button>
                    <button class="button button-sm button-danger mg-approve" data-id="${p.id}" data-approved="false">Withdraw</button>`;
      }
      if (isAdmin && p.id !== profile.id) {
        actions += ` <select class="mg-role" data-id="${p.id}">
          <option value="employee" ${p.role === 'employee' ? 'selected' : ''}>Employee</option>
          <option value="manager" ${p.role === 'manager' ? 'selected' : ''}>Manager</option>
          <option value="admin" ${p.role === 'admin' ? 'selected' : ''}>Admin</option>
        </select>`;
      } else if (!isAdmin) {
        actions += ` <span style="font-size:0.75rem;color:var(--color-muted-foreground);">role: ${escapeHtml(p.role)}</span>`;
      }
      tr.innerHTML = `
        <td>${escapeHtml(p.full_name)}</td>
        <td>${escapeHtml(p.email || '')}</td>
        <td>${escapeHtml(p.designation || '')}</td>
        <td>${escapeHtml(p.role)}</td>
        <td>${statusHtml}</td>
        <td>${actions}</td>
      `;
      teamRowsEl.appendChild(tr);
    }
  }

  panel.querySelector('#mg-task-add').addEventListener('click', async () => {
    messageEl.hidden = true;
    const assignee = assigneeSelect.value;
    const description = panel.querySelector('#mg-task-description').value.trim();
    const priority = panel.querySelector('#mg-task-priority').value;
    const deadline = panel.querySelector('#mg-task-deadline').value;
    if (!assignee || !description || !deadline) {
      messageEl.textContent = 'Fill assignee, description and deadline';
      messageEl.hidden = false;
      return;
    }
    try {
      const btn = panel.querySelector('#mg-task-add');
      btn.disabled = true;
      btn.textContent = 'Assigning...';
      await api.createTask(assignee, description, priority, deadline);
      toast('Task assigned');
      panel.querySelector('#mg-task-description').value = '';
      panel.querySelector('#mg-task-deadline').value = '';
      load();
    } catch (err) {
      messageEl.textContent = err.message || 'Failed to assign task';
      messageEl.hidden = false;
    } finally {
      const btn = panel.querySelector('#mg-task-add');
      btn.disabled = false;
      btn.textContent = 'Assign task';
    }
  });

  rowsEl.addEventListener('click', async (e) => {
    const edit = e.target.closest('.mg-edit');
    if (edit) {
      openEditTask(edit.dataset.id);
      return;
    }
    const del = e.target.closest('.mg-delete');
    if (del) {
      if (!confirm(`Delete task "${del.dataset.desc}"?`)) return;
      try {
        await api.deleteTask(del.dataset.id);
        toast('Task deleted');
        load();
      } catch (err) {
        toast(err.message || 'Failed to delete task');
      }
      return;
    }
    const approve = e.target.closest('.mg-approve');
    if (approve) {
      const approved = approve.dataset.approved === 'true';
      try {
        await api.approveEmployee(approve.dataset.id, approved);
        toast(approved ? 'Approved' : 'Withdrawn');
        load();
      } catch (err) {
        toast(err.message || 'Failed to update approval');
      }
      return;
    }
    const roleSelect = e.target.closest('.mg-role');
    if (roleSelect) {
      try {
        await api.setUserRole(roleSelect.dataset.id, roleSelect.value);
        toast('Role updated');
        load();
      } catch (err) {
        toast(err.message || 'Failed to update role');
        roleSelect.value = profiles.find((p) => p.id === roleSelect.dataset.id)?.role || roleSelect.value;
        load();
      }
    }
  });

  filterEmployee.addEventListener('change', renderTasks);
  filterStatus.addEventListener('change', renderTasks);
  filterSearch.addEventListener('input', renderTasks);

  async function openEditTask(taskId) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const overlay = document.createElement('div');
    overlay.className = 'dialog-overlay';
    overlay.innerHTML = `
      <div class="dialog">
        <h2>Edit task</h2>
        <div class="form-grid">
          <div class="field">
            <label>Description</label>
            <input type="text" id="edit-task-description" value="${escapeHtml(task.description)}" maxlength="500">
          </div>
          <div class="field">
            <label>Priority</label>
            <select id="edit-task-priority">
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div class="field">
            <label>Deadline</label>
            <input type="date" id="edit-task-deadline" value="${task.deadline || ''}">
          </div>
          <div class="field">
            <label>Assignee</label>
            <select id="edit-task-assignee"></select>
          </div>
        </div>
        <div class="dialog-actions">
          <button type="button" class="button" id="edit-task-cancel">Cancel</button>
          <button type="button" class="button button-primary" id="edit-task-save">Save</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const prioritySelect = overlay.querySelector('#edit-task-priority');
    prioritySelect.value = task.priority;
    const assigneeSelectEl = overlay.querySelector('#edit-task-assignee');
    const approved = profiles.filter((p) => p.approved);
    for (const p of approved) {
      const option = document.createElement('option');
      option.value = p.id;
      option.textContent = `${p.full_name} (${p.designation || 'No designation'})`;
      if (p.id === task.assigned_to) option.selected = true;
      assigneeSelectEl.appendChild(option);
    }
    overlay.querySelector('#edit-task-cancel').addEventListener('click', () => overlay.remove());
    overlay.querySelector('#edit-task-save').addEventListener('click', async () => {
      const description = overlay.querySelector('#edit-task-description').value.trim();
      const priority = overlay.querySelector('#edit-task-priority').value;
      const deadline = overlay.querySelector('#edit-task-deadline').value;
      const assignedTo = overlay.querySelector('#edit-task-assignee').value;
      if (!description || !deadline || !assignedTo) {
        toast('Fill all fields');
        return;
      }
      try {
        await api.updateTaskDetails(taskId, description, priority, deadline, assignedTo);
        toast('Task updated');
        overlay.remove();
        load();
      } catch (err) {
        toast(err.message || 'Failed to update task');
      }
    });
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
  }

  load();
}
