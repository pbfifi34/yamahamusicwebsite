import { getClient } from './supabase.js';

class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function call(promise) {
  const response = await promise;
  if (response.error) {
    throw new ApiError(response.error.message || 'Database error', response.error.status, response.error);
  }
  return response.data;
}

function client() {
  return getClient();
}

export async function getSession() {
  const { data } = await client().auth.getSession();
  return data.session;
}

export async function getUser() {
  const { data } = await client().auth.getUser();
  return data.user;
}

export async function onAuthStateChange(callback) {
  const { data } = client().auth.onAuthStateChange(callback);
  return data.subscription;
}

export async function signIn(email, password) {
  const { data, error } = await client().auth.signInWithPassword({ email, password });
  if (error) throw new ApiError(error.message, error.status);
  return { user: data.user, session: data.session };
}

export async function signUp(email, password, fullName, designation) {
  const { data, error } = await client().auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName || '',
        designation: designation || '',
      },
    },
  });
  if (error) throw new ApiError(error.message, error.status);
  return { user: data.user, session: data.session };
}

export async function signOut() {
  const { error } = await client().auth.signOut();
  if (error) throw new ApiError(error.message, error.status);
}

export async function getProfile() {
  const user = await getUser();
  if (!user) return null;
  const data = await call(client().from('profiles').select('id,full_name,designation,email,role,approved,created_at,updated_at').eq('id', user.id).single());
  return data;
}

export async function listProfiles() {
  return call(client().from('profiles').select('id,full_name,designation,email,role,approved,created_at,updated_at').order('full_name', { ascending: true }));
}

export async function listDirectory() {
  return call(client().from('public_directory').select('id,full_name,designation,role').order('full_name', { ascending: true }));
}

export async function listTasks() {
  return call(client().from('task_overview').select('*').order('created_at', { ascending: false }));
}

export async function createTask(assignedTo, description, priority, deadline) {
  return call(client().rpc('create_task', { p_assigned_to: assignedTo, p_description: description, p_priority: priority, p_deadline: deadline }));
}

export async function updateTaskStatus(taskId, status) {
  return call(client().rpc('update_task_status', { p_task_id: taskId, p_status: status }));
}

export async function updateTaskDetails(taskId, description, priority, deadline, assignedTo) {
  return call(client().rpc('update_task_details', { p_task_id: taskId, p_description: description, p_priority: priority, p_deadline: deadline, p_assigned_to: assignedTo }));
}

export async function deleteTask(taskId) {
  return call(client().rpc('delete_task', { p_task_id: taskId }));
}

export async function approveEmployee(userId, approved) {
  return call(client().rpc('approve_employee', { p_user_id: userId, p_approved: approved }));
}

export async function setUserRole(userId, role) {
  return call(client().rpc('set_user_role', { p_user_id: userId, p_role: role }));
}

export async function listKpis() {
  return call(client().from('kpi_overview').select('*').order('period_start', { ascending: true }).order('title', { ascending: true }));
}

export async function upsertKpi(employeeId, title, periodType, periodStart, target, actual) {
  return call(client().rpc('upsert_kpi', { p_employee_id: employeeId, p_title: title, p_period_type: periodType, p_period_start: periodStart, p_target: target, p_actual: actual }));
}

export async function deleteKpi(kpiId) {
  return call(client().rpc('delete_kpi', { p_kpi_id: kpiId }));
}

export async function listProducts() {
  return call(client().from('product_stock').select('*').order('code', { ascending: true }));
}

export async function recordTransaction(productCode, type, units, amount, transactionDate) {
  return call(client().rpc('record_transaction', { p_product_code: productCode, p_type: type, p_units: units, p_amount: amount, p_transaction_date: transactionDate }));
}

export async function deleteTransaction(transactionId) {
  return call(client().rpc('delete_transaction', { p_transaction_id: transactionId }));
}

export async function listTransactions() {
  return call(client().from('transaction_details').select('*').order('transaction_date', { ascending: false }).order('created_at', { ascending: false }));
}

export async function importProducts(products) {
  return call(client().rpc('import_products', { p_products: products }));
}

export { ApiError };
