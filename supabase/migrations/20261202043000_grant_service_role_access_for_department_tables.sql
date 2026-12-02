-- The department tables are accessed only by the authenticated admin API using
-- the Supabase service-role key. RLS remains enabled; public/anon/authenticated
-- users receive no direct table permissions.
grant usage on schema public to service_role;
grant select,insert,update,delete on table
  public.staff_department_assignments,
  public.staff_department_callsigns,
  public.staff_department_call_settings,
  public.staff_department_city_ranks,
  public.staff_admin_role_assignments
to service_role;
