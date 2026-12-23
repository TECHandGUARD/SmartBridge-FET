-- A phone clock can wake the reminder, but only server time can authorise it.
-- Never widen classroom entry or expose bookings to additional roles.
create or replace function public.can_ring_scheduled_classroom(booking_key uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.can_join_live_classroom(booking_key) and exists (
    select 1
    from public.tutor_bookings as b
    cross join lateral (
      select coalesce(b.start_time, (b.date+b.time::time) at time zone 'Africa/Johannesburg') as starts
    ) as timing
    where b.id = booking_key
      and auth.uid() in (b.tutor_id,b.student_id)
      and now() >= timing.starts
      and now() <= timing.starts + interval '90 seconds'
  )
$$;
revoke all on function public.can_ring_scheduled_classroom(uuid) from public, anon;
grant execute on function public.can_ring_scheduled_classroom(uuid) to authenticated;
