-- Run daily maintenance inside Postgres instead of calling the public HTTP
-- endpoint with the publishable key. The endpoint remains fail-closed behind
-- CRON_SECRET for manual/operator use, while pg_cron no longer depends on a
-- hosting secret or service-role key to perform database maintenance.
--
-- This migration intentionally does not touch auth.users or any password.

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'desabafo-daily-maintenance',
      '0 3 * * *',
      'select public.run_daily_maintenance();'
    );
  end if;
end
$$;
