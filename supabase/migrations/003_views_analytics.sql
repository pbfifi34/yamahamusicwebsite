-- ACI Motors / Yamaha Music dashboard: analytics views.

-- A minimal directory. It deliberately exposes no email or private fields.
create or replace view public.public_directory
with (security_invoker = false)
as
select p.id, p.full_name, p.designation, p.role
from public.profiles p
where p.approved;

grant select on public.public_directory to authenticated;

-- Tasks with the names needed by the interface. RLS still applies to the
-- underlying tables because this view is security-invoker.
create or replace view public.task_overview
with (security_invoker = true)
as
select
  t.id,
  t.assigned_to,
  assignee.full_name as assignee_name,
  assignee.designation as assignee_designation,
  t.description,
  t.priority,
  t.deadline,
  t.status,
  t.created_by,
  creator.full_name as created_by_name,
  t.created_by_role,
  t.created_at,
  t.updated_at,
  t.completed_at
from public.tasks t
left join public.profiles assignee on assignee.id = t.assigned_to
left join public.profiles creator on creator.id = t.created_by;

grant select on public.task_overview to authenticated;

-- KPIs with the employee name.
create or replace view public.kpi_overview
with (security_invoker = true)
as
select
  k.id,
  k.employee_id,
  employee.full_name as employee_name,
  k.title,
  k.period_type,
  k.period_start,
  k.period_end,
  k.target,
  k.actual,
  k.created_by,
  k.created_at,
  k.updated_at
from public.kpis k
left join public.profiles employee on employee.id = k.employee_id;

grant select on public.kpi_overview to authenticated;

-- Current stock, all-time movement and the two movement components.
create or replace view public.product_stock
with (security_invoker = true)
as
select
  p.code,
  p.name,
  p.category,
  p.opening_stock,
  p.opening_date,
  p.mrp,
  coalesce (purchases.units, 0) as purchased_units,
  coalesce (sales.units, 0) as sold_units,
  p.opening_stock + coalesce (purchases.units, 0) - coalesce (sales.units, 0)
    as current_stock
from public.products p
left join (
  select t.product_code, sum (t.units) as units
  from public.transactions t
  where t.type = 'purchase'
  group by t.product_code
) purchases on purchases.product_code = p.code
left join (
  select t.product_code, sum (t.units) as units
  from public.transactions t
  where t.type = 'sale'
  group by t.product_code
) sales on sales.product_code = p.code;

grant select on public.product_stock to authenticated;

-- Transactions with product and recorder names.
create or replace view public.transaction_details
with (security_invoker = true)
as
select
  t.id,
  t.product_code,
  p.name as product_name,
  p.category,
  t.type,
  t.units,
  t.amount,
  t.transaction_date,
  t.recorded_by,
  recorder.full_name as recorded_by_name,
  t.created_at
from public.transactions t
left join public.products p on p.code = t.product_code
left join public.profiles recorder on recorder.id = t.recorded_by;

grant select on public.transaction_details to authenticated;