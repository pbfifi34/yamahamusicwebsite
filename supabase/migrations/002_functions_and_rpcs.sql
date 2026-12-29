-- ACI Motors / Yamaha Music dashboard: helpers and RPC functions.
-- Every write goes through one of these functions. Direct table writes are
-- revoked in 004_rls_and_grants.sql.

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_approved()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select approved from public.profiles where id = auth.uid()),
    false
  );
$$;

create or replace function public.is_manager_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select role in ('manager', 'admin')
       from public.profiles where id = auth.uid()),
    false
  );
$$;

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------

create or replace function public.create_task(
  p_assigned_to uuid,
  p_description text,
  p_priority text default 'medium',
  p_deadline date default current_date
)
returns public.tasks
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
  v_approved boolean;
  v_row public.tasks;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select role, approved into v_role, v_approved
    from public.profiles where id = auth.uid();

  if v_role is null or not v_approved then
    raise exception 'Account is awaiting approval' using errcode = '42501';
  end if;

  if p_priority not in ('high', 'medium', 'low') then
    raise exception 'Invalid priority' using errcode = '22023';
  end if;

  if v_role = 'employee' then
    if p_assigned_to is distinct from auth.uid() then
      raise exception 'Employees can only create tasks for themselves'
        using errcode = '42501';
    end if;
  else
    if not exists (
      select 1 from public.profiles
      where id = p_assigned_to and approved
    ) then
      raise exception 'Assignee must be an approved employee' using errcode = '22023';
    end if;
  end if;

  insert into public.tasks (
    assigned_to, description, priority, deadline, status,
    created_by, created_by_role
  ) values (
    p_assigned_to,
    btrim (p_description),
    p_priority,
    p_deadline,
    'assigned',
    auth.uid(),
    v_role
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.update_task_status(
  p_task_id uuid,
  p_status text
)
returns public.tasks
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
  v_task public.tasks;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select role into v_role from public.profiles where id = auth.uid();

  if v_role is null or not exists (
    select 1 from public.profiles where id = auth.uid() and approved
  ) then
    raise exception 'Account is awaiting approval' using errcode = '42501';
  end if;

  if p_status not in ('assigned', 'pending', 'completed') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;

  select * into v_task from public.tasks where id = p_task_id for update;

  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;

  if v_role = 'employee' and v_task.assigned_to is distinct from auth.uid() then
    raise exception 'You can only update your own tasks' using errcode = '42501';
  end if;

  update public.tasks
     set status = p_status,
         completed_at = case
           when p_status = 'completed' then coalesce (completed_at, now())
           else null
         end,
         updated_at = now()
   where id = p_task_id
  returning * into v_task;

  return v_task;
end;
$$;

create or replace function public.update_task_details(
  p_task_id uuid,
  p_description text,
  p_priority text,
  p_deadline date,
  p_assigned_to uuid
)
returns public.tasks
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
  v_task public.tasks;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select role into v_role from public.profiles where id = auth.uid();

  if v_role is null or not public.is_manager_or_admin() then
    raise exception 'Only managers or admins can edit task details' using errcode = '42501';
  end if;

  if p_priority not in ('high', 'medium', 'low') then
    raise exception 'Invalid priority' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_assigned_to and approved
  ) then
    raise exception 'Assignee must be an approved employee' using errcode = '22023';
  end if;

  update public.tasks
     set description = btrim (p_description),
         priority = p_priority,
         deadline = p_deadline,
         assigned_to = p_assigned_to,
         updated_at = now()
   where id = p_task_id
  returning * into v_task;

  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;

  return v_task;
end;
$$;

create or replace function public.delete_task(p_task_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_manager_or_admin() then
    raise exception 'Only managers or admins can delete tasks' using errcode = '42501';
  end if;

  delete from public.tasks where id = p_task_id;

  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Team approvals and roles
-- ---------------------------------------------------------------------------

create or replace function public.approve_employee(
  p_user_id uuid,
  p_approved boolean default true
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.profiles;
begin
  if auth.uid() is null or not public.is_manager_or_admin() then
    raise exception 'Only managers or admins can approve accounts' using errcode = '42501';
  end if;

  if p_user_id = auth.uid() and p_approved = false then
    raise exception 'You cannot withdraw your own approval' using errcode = '42501';
  end if;

  update public.profiles
     set approved = p_approved,
         updated_at = now()
   where id = p_user_id
  returning * into v_row;

  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;

  return v_row;
end;
$$;

create or replace function public.set_user_role(
  p_user_id uuid,
  p_role text
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.profiles;
  v_admin_count integer;
begin
  if auth.uid() is null or not public.is_manager_or_admin() then
    raise exception 'Only admins can change roles' using errcode = '42501';
  end if;

  if (select role from public.profiles where id = auth.uid()) <> 'admin' then
    raise exception 'Only admins can change roles' using errcode = '42501';
  end if;

  if p_role not in ('employee', 'manager', 'admin') then
    raise exception 'Invalid role' using errcode = '22023';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Admins cannot change their own role' using errcode = '42501';
  end if;

  if p_role <> 'admin'
     and exists (select 1 from public.profiles where id = p_user_id and role = 'admin')
     and (select count(*) from public.profiles where role = 'admin') <= 1
  then
    raise exception 'Cannot remove the last administrator' using errcode = '23514';
  end if;

  update public.profiles
     set role = p_role,
         updated_at = now()
   where id = p_user_id
  returning * into v_row;

  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- KPIs
-- ---------------------------------------------------------------------------

create or replace function public.upsert_kpi(
  p_employee_id uuid,
  p_title text,
  p_period_type text,
  p_period_start date,
  p_target numeric,
  p_actual numeric default 0
)
returns public.kpis
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_period_end date;
  v_row public.kpis;
begin
  if auth.uid() is null or not public.is_manager_or_admin() then
    raise exception 'Only managers or admins can manage KPIs' using errcode = '42501';
  end if;

  if p_period_type not in ('week', 'month') then
    raise exception 'Invalid period type' using errcode = '22023';
  end if;

  if p_period_type = 'week' and extract (dow from p_period_start) <> 0 then
    raise exception 'A weekly period must start on a Sunday' using errcode = '22023';
  end if;

  if p_period_type = 'month' and extract (day from p_period_start) <> 1 then
    raise exception 'A monthly period must start on the first day of a month'
      using errcode = '22023';
  end if;

  v_period_end := case
    when p_period_type = 'week' then p_period_start + 6
    else (date_trunc ('month', p_period_start) + interval '1 month - 1 day')::date
  end;

  if p_target is null or p_target <= 0 then
    raise exception 'Target must be greater than zero' using errcode = '22023';
  end if;

  if p_actual is null or p_actual < 0 then
    raise exception 'Actual cannot be negative' using errcode = '22023';
  end if;

  insert into public.kpis (
    employee_id, title, period_type, period_start, period_end,
    target, actual, created_by
  ) values (
    p_employee_id,
    btrim (p_title),
    p_period_type,
    p_period_start,
    v_period_end,
    p_target,
    p_actual,
    auth.uid()
  )
  on conflict (employee_id, title, period_type, period_start)
  do update set
    actual = excluded.actual,
    period_end = excluded.period_end,
    updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.delete_kpi(p_kpi_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_manager_or_admin() then
    raise exception 'Only managers or admins can delete KPIs' using errcode = '42501';
  end if;

  delete from public.kpis where id = p_kpi_id;

  if not found then
    raise exception 'KPI not found' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Transactions and stock
-- ---------------------------------------------------------------------------

create or replace function public.record_transaction(
  p_product_code text,
  p_type text,
  p_units numeric,
  p_amount numeric,
  p_transaction_date date default (now() at time zone 'Asia/Dhaka')::date
)
returns public.transactions
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
  v_product public.products;
  v_stock numeric;
  v_row public.transactions;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select role into v_role from public.profiles where id = auth.uid();

  if v_role is null or not exists (
    select 1 from public.profiles where id = auth.uid() and approved
  ) then
    raise exception 'Account is awaiting approval' using errcode = '42501';
  end if;

  if p_type not in ('sale', 'purchase') then
    raise exception 'Invalid transaction type' using errcode = '22023';
  end if;

  if p_units is null or p_units <= 0 then
    raise exception 'Units must be greater than zero' using errcode = '22023';
  end if;

  if p_amount is null or p_amount < 0 then
    raise exception 'Amount cannot be negative' using errcode = '22023';
  end if;

  if p_transaction_date is null or p_transaction_date < '2026-12-28' then
    raise exception 'Transactions cannot be dated before 28 Dec 2026'
      using errcode = '22023';
  end if;

  select * into v_product
    from public.products
   where code = upper (btrim (p_product_code))
   for update;

  if not found then
    raise exception 'Unknown product %', p_product_code using errcode = 'P0002';
  end if;

  select coalesce(sum (
           case t.type when 'purchase' then t.units else -t.units end
         ), 0)
    into v_stock
    from public.transactions t
   where t.product_code = v_product.code;

  v_stock := v_product.opening_stock + v_stock;

  if p_type = 'sale' and v_stock < p_units then
    raise exception 'Insufficient stock for %: available %, requested %',
      v_product.code, v_stock, p_units using errcode = 'P0001';
  end if;

  insert into public.transactions (
    product_code, type, units, amount, transaction_date, recorded_by
  ) values (
    v_product.code,
    p_type,
    p_units,
    p_amount,
    p_transaction_date,
    auth.uid()
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.delete_transaction(p_transaction_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_txn public.transactions;
  v_stock numeric;
begin
  if auth.uid() is null or not public.is_manager_or_admin() then
    raise exception 'Only managers or admins can delete transactions'
      using errcode = '42501';
  end if;

  select * into v_txn
    from public.transactions
   where id = p_transaction_id
   for update;

  if not found then
    raise exception 'Transaction not found' using errcode = 'P0002';
  end if;

  select p.opening_stock + coalesce(sum (
           case t.type when 'purchase' then t.units else -t.units end
         ), 0)
    into v_stock
    from public.products p
    left join public.transactions t on t.product_code = p.code
   where p.code = v_txn.product_code
   group by p.opening_stock;

  if v_txn.type = 'purchase' and v_stock - v_txn.units < 0 then
    raise exception 'Cannot delete purchase: it would make stock negative'
      using errcode = '23514';
  end if;

  delete from public.transactions where id = p_transaction_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Product import
-- ---------------------------------------------------------------------------

create or replace function public.import_products(p_products jsonb)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_code text;
  v_name text;
  v_category text;
  v_stock numeric;
  v_mrp numeric;
  v_count integer := 0;
  v_exists boolean;
  v_has_transactions boolean;
  v_current_stock numeric;
begin
  if p_products is null or jsonb_typeof (p_products) <> 'array' then
    raise exception 'Expected a JSON array of products' using errcode = '22023';
  end if;

  if jsonb_array_length (p_products) = 0 then
    raise exception 'No products to import' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements (p_products) loop
    v_code := upper (btrim (coalesce (v_item ->> 'code', '')));
    v_name := btrim (coalesce (v_item ->> 'name', ''));
    v_category := coalesce (nullif (btrim (v_item ->> 'category'), ''),
                            'Uncategorised');
    v_stock := coalesce ((v_item ->> 'opening_stock')::numeric, 0);
    v_mrp := coalesce ((v_item ->> 'mrp')::numeric, 0);

    if v_code = '' then
      raise exception 'Product row is missing a code' using errcode = '22023';
    end if;

    if v_name = '' then
      raise exception 'Product % is missing a name', v_code using errcode = '22023';
    end if;

    if v_stock < 0 then
      raise exception 'Product % has negative opening stock', v_code
        using errcode = '22023';
    end if;

    if v_mrp < 0 then
      raise exception 'Product % has negative MRP', v_code using errcode = '22023';
    end if;

    select exists (
      select 1 from public.products where code = v_code
    ) into v_exists;

    if v_exists then
      select exists (
        select 1 from public.transactions where product_code = v_code
      ) into v_has_transactions;

      if v_has_transactions then
        select opening_stock into v_current_stock
          from public.products where code = v_code;

        if v_stock <> v_current_stock then
          raise exception 'Cannot change opening stock for % after transactions; record a purchase instead', v_code
            using errcode = '23514';
        end if;
      end if;
    end if;

    insert into public.products (
      code, name, category, opening_stock, mrp
    ) values (
      v_code, v_name, v_category, v_stock, v_mrp
    )
    on conflict (code) do update set
      name = excluded.name,
      category = excluded.category,
      opening_stock = excluded.opening_stock,
      mrp = excluded.mrp,
      updated_at = now();

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;