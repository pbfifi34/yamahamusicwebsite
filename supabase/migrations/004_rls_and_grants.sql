-- ACI Motors / Yamaha Music dashboard: Row Level Security and grants.
-- The default is deny. Reads use RLS; writes are available only through the
-- SECURITY DEFINER RPCs in 002_functions_and_rpcs.sql.

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.kpis enable row level security;
alter table public.products enable row level security;
alter table public.transactions enable row level security;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self
  on public.profiles for select to authenticated
  using (id = auth.uid());

drop policy if exists profiles_select_approved_colleagues on public.profiles;
create policy profiles_select_approved_colleagues
  on public.profiles for select to authenticated
  using (public.is_approved() and approved);

drop policy if exists profiles_select_staff on public.profiles;
create policy profiles_select_staff
  on public.profiles for select to authenticated
  using (public.is_approved() and public.current_app_role() in ('manager', 'admin'));

drop policy if exists profiles_select_all_staff on public.profiles;
create policy profiles_select_all_staff
  on public.profiles for select to authenticated
  using (public.current_app_role() in ('manager', 'admin'));

drop policy if exists profiles_update_manager on public.profiles;
create policy profiles_update_manager
  on public.profiles for update to authenticated
  using (public.is_approved() and public.is_manager_or_admin())
  with check (public.is_approved() and public.is_manager_or_admin());

drop policy if exists profiles_delete_admin on public.profiles;
create policy profiles_delete_admin
  on public.profiles for delete to authenticated
  using (public.current_app_role() = 'admin');

-- ---------------------------------------------------------------------------
-- tasks
-- ---------------------------------------------------------------------------

drop policy if exists tasks_select on public.tasks;
create policy tasks_select
  on public.tasks for select to authenticated
  using (
    public.is_approved()
    and (
      assigned_to = auth.uid()
      or public.current_app_role() in ('manager', 'admin')
    )
  );

drop policy if exists tasks_insert_staff on public.tasks;
create policy tasks_insert_staff
  on public.tasks for insert to authenticated
  with check (
    public.is_approved()
    and (
      (assigned_to = auth.uid() and public.current_app_role() = 'employee')
      or public.current_app_role() in ('manager', 'admin')
    )
  );

drop policy if exists tasks_update_status_own on public.tasks;
create policy tasks_update_status_own
  on public.tasks for update to authenticated
  using (
    public.is_approved()
    and assigned_to = auth.uid()
    and public.current_app_role() = 'employee'
  )
  with check (
    assigned_to = auth.uid()
    and status in ('assigned', 'pending', 'completed')
  );

drop policy if exists tasks_update_staff on public.tasks;
create policy tasks_update_staff
  on public.tasks for update to authenticated
  using (public.current_app_role() in ('manager', 'admin'))
  with check (public.current_app_role() in ('manager', 'admin'));

drop policy if exists tasks_delete_staff on public.tasks;
create policy tasks_delete_staff
  on public.tasks for delete to authenticated
  using (public.current_app_role() in ('manager', 'admin'));

-- ---------------------------------------------------------------------------
-- kpis
-- ---------------------------------------------------------------------------

drop policy if exists kpis_select on public.kpis;
create policy kpis_select
  on public.kpis for select to authenticated
  using (
    public.is_approved()
    and (
      employee_id = auth.uid()
      or public.current_app_role() in ('manager', 'admin')
    )
  );

drop policy if exists kpis_insert_staff on public.kpis;
create policy kpis_insert_staff
  on public.kpis for insert to authenticated
  with check (
    public.is_approved()
    and public.current_app_role() in ('manager', 'admin')
  );

drop policy if exists kpis_update_staff on public.kpis;
create policy kpis_update_staff
  on public.kpis for update to authenticated
  using (public.current_app_role() in ('manager', 'admin'))
  with check (public.current_app_role() in ('manager', 'admin'));

drop policy if exists kpis_delete_staff on public.kpis;
create policy kpis_delete_staff
  on public.kpis for delete to authenticated
  using (public.current_app_role() in ('manager', 'admin'));

-- ---------------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------------

drop policy if exists products_select on public.products;
create policy products_select
  on public.products for select to authenticated
  using (public.is_approved());

-- ---------------------------------------------------------------------------
-- transactions
-- ---------------------------------------------------------------------------

drop policy if exists transactions_select on public.transactions;
create policy transactions_select
  on public.transactions for select to authenticated
  using (public.is_approved());

-- ---------------------------------------------------------------------------
-- No direct writes. RPC functions are SECURITY DEFINER and perform their own
-- role, approval, validation and stock checks.
-- ---------------------------------------------------------------------------

revoke all on table
  public.profiles, public.tasks, public.kpis, public.products, public.transactions
from anon, authenticated;

grant select on table
  public.profiles, public.tasks, public.kpis, public.products, public.transactions
to authenticated;

revoke all on table
  public.public_directory, public.task_overview, public.kpi_overview,
  public.product_stock, public.transaction_details
from anon, authenticated;

grant select on table
  public.public_directory, public.task_overview, public.kpi_overview,
  public.product_stock, public.transaction_details
to authenticated;

-- Helpers are needed by policies. They expose no data by themselves.
revoke all on function
  public.current_app_role(),
  public.is_approved(),
  public.is_manager_or_admin()
from public, anon;

grant execute on function
  public.current_app_role(),
  public.is_approved(),
  public.is_manager_or_admin()
to authenticated;

-- Trigger functions are invoked by the database, not by clients.
revoke all on function
  public.handle_new_user(),
  public.set_updated_at()
from public, anon, authenticated;

-- The public write API.
grant execute on function
  public.create_task(uuid, text, text, date),
  public.update_task_status(uuid, text),
  public.update_task_details(uuid, text, text, date, uuid),
  public.delete_task(uuid),
  public.approve_employee(uuid, boolean),
  public.set_user_role(uuid, text),
  public.upsert_kpi(uuid, text, text, date, numeric, numeric),
  public.delete_kpi(uuid),
  public.record_transaction(text, text, numeric, numeric, date),
  public.delete_transaction(uuid),
  public.import_products(jsonb)
to authenticated;

revoke all on function
  public.create_task(uuid, text, text, date),
  public.update_task_status(uuid, text),
  public.update_task_details(uuid, text, text, date, uuid),
  public.delete_task(uuid),
  public.approve_employee(uuid, boolean),
  public.set_user_role(uuid, text),
  public.upsert_kpi(uuid, text, text, date, numeric, numeric),
  public.delete_kpi(uuid),
  public.record_transaction(text, text, numeric, numeric, date),
  public.delete_transaction(uuid),
  public.import_products(jsonb)
from public, anon;