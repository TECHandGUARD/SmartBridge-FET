-- Maintenance only: room authorisation, media, bookings and lesson data are unchanged.
-- RLS already hides expired signals; removing them bounds storage for an always-on classroom.
create schema if not exists smartbridge_private;

create or replace function smartbridge_private.purge_expired_classroom_signals(batch_limit integer default 1000)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  deleted_count integer;
begin
  if batch_limit is null or batch_limit < 1 or batch_limit > 2500 then
    raise exception 'Classroom cleanup batch must be between 1 and 2500' using errcode = '22023';
  end if;
  with expired as (
    select signal.id
    from public.classroom_signals as signal
    where signal.expires_at <= now()
    order by signal.expires_at
    limit batch_limit
    for update skip locked
  )
  delete from public.classroom_signals as signal
  using expired
  where signal.id = expired.id and signal.expires_at <= now();
  get diagnostics deleted_count = row_count;
  return deleted_count;
end
$$;

revoke all on function smartbridge_private.purge_expired_classroom_signals(integer) from public, anon, authenticated;
grant execute on function smartbridge_private.purge_expired_classroom_signals(integer) to service_role;

-- Use the existing scheduler where available. Do not provision an extension or paid job.
do $$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    execute $schedule$select cron.schedule(
      'smartbridge-live-expired-signals',
      '*/5 * * * *',
      'select smartbridge_private.purge_expired_classroom_signals(1000)'
    )$schedule$;
  else
    raise notice 'pg_cron unavailable: schedule classroom signal cleanup separately before rollout';
  end if;
end
$$;
