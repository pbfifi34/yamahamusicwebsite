import { formatDateGB, todayDhakaISO, escapeHtml } from './format.js';

export function render(panel, api, profile, utils) {
  const toast = utils.toast;
  panel.innerHTML = `
    <div class="card">
      <div class="form-grid">
        <div class="field">
          <label>Description</label>
          <input type="text" id="emp-task-description" placeholder="Task description" maxlength="500">
        </div>
        <div class="field">
          <label>Priority</label>
          <select id="emp-task-priority">
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="low">Low</option>
          </select>
        </div>
        <div class="field">
          <label>Deadline</label>
          <input type="date" id="emp-task-deadline" min="${todayDhakaISO()}">
        </div>
        <div class="field actions">
          <button type="button" class="button button-primary" id="emp-task-add">Add task</button>
        </div>
      </div>
      <div id="emp-task-message" class="message message-error" hidden></div>
    </div>
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Description</th>
            <th>Priority</th>
            <th>Deadline</th>
            <th>Status</th>
            <th>Added by</th>
            <th>Updated</th>
          </tr>
        </thead>
        <tbody id="emp-task-rows"></tbody>
      </table>
    </div>
    <div id="emp-empty" class="empty-state hidden"><div class="emoji">&#128680;</div><p>No tasks yet. Add your first task above.</p></div>
  `;

  const descriptionEl = panel.querySelector('#emp-task-description');
  const priorityEl = panel.querySelector('#emp-task-priority');
  const deadlineEl = panel.querySelector('#emp-task-deadline');
  const addBtn = panel.querySelector('#emp-task-add');
  const messageEl = panel.querySelector('#emp-task-message');
  const rowsEl = panel.querySelector('#emp-task-rows');
  const emptyEl = panel.querySelector('#emp-empty');

  async function load() {
    try {
      const tasks = await api.listTasks();
      const own = tasks.filter((t) => t.assigned_to === profile.id);
      rowsEl.innerHTML = '';
      if (own.length === 0) {
        emptyEl.hidden = false;
        return;
      }
      emptyEl.hidden = true;
      const today = todayDhakaISO();
      for (const t of own) {
        const tr = document.createElement('tr');
        const addedBy = t.created_by_role === 'employee' ? 'Self' : t.created_by_role.charAt(0).toUpperCase() + t.created_by_role.slice(1);
        const overdue = t.status !== 'completed' && t.deadline < today;
        tr.innerHTML = `
          <td>${escapeHtml(t.description)}</td>
          <td><span class="priority-${t.priority}">${escapeHtml(t.priority)}</span></td>
          <td>${formatDateGB(t.deadline)}</td>
          <td>
            <select class="status-select" data-id="${escapeHtml(t.id)}" ${t.status === 'completed' ? 'disabled' : ''}>
              <option value="assigned" ${t.status === 'assigned' ? 'selected' : ''}>Assigned</option>
              <option value="pending" ${t.status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="completed" ${t.status === 'completed' ? 'selected' : ''}>Completed</option>
            </select>
            ${overdue ? '<span class="overdue"> &middot; overdue</span>' : ''}
          </td>
          <td>${escapeHtml(addedBy)}</td>
          <td>${formatDateGB(t.updated_at || t.created_at)}</td>
        `;
        rowsEl.appendChild(tr);
      }
      rowsEl.querySelectorAll('.status-select').forEach((select) => {
        select.addEventListener('change', async (e) => {
          const id = e.currentTarget.dataset.id;
          const status = e.currentTarget.value;
          try {
            e.currentTarget.disabled = true;
            await api.updateTaskStatus(id, status);
            toast('Task updated');
            load();
          } catch (err) {
            toast(err.message || 'Update failed');
            e.currentTarget.disabled = false;
          }
        });
      });
    } catch (err) {
      messageEl.textContent = err.message || 'Failed to load tasks';
      messageEl.hidden = false;
    }
  }

  addBtn.addEventListener('click', async () => {
    messageEl.hidden = true;
    const description = descriptionEl.value.trim();
    const priority = priorityEl.value;
    const deadline = deadlineEl.value;
    if (!description) { messageEl.textContent = 'Enter a description'; messageEl.hidden = false; return; }
    if (!deadline) { messageEl.textContent = 'Enter a deadline'; messageEl.hidden = false; return; }
    try {
      addBtn.disabled = true;
      addBtn.textContent = 'Adding...';
      await api.createTask(profile.id, description, priority, deadline);
      descriptionEl.value = '';
      deadlineEl.value = todayDhakaISO();
      toast('Task added');
      load();
    } catch (err) {
      messageEl.textContent = err.message || 'Failed to add task';
      messageEl.hidden = false;
    } finally {
      addBtn.disabled = false;
      addBtn.textContent = 'Add task';
    }
  });

  load();
}
