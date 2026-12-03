-- Use the approved tutor and learner created by the core-flow fixtures.
savepoint tutor_listing_test;
reset role;
select set_config('request.jwt.claims','{}',true);
select set_config('test.listing_id',id::text,true) from public.tutor_profiles
where user_id='00000000-0000-4000-8000-000000000102';

do $$
declare
  fixture record;
  tutor_id uuid := current_setting('test.listing_id')::uuid;
  visible boolean;
begin
  for fixture in select * from (values
    ('complete', 'https://example.invalid/photo.jpg', 'Maths tutor', 150, array['Maths'], true, true),
    ('missing photo', '', 'Maths tutor', 150, array['Maths'], true, false),
    ('blank bio', 'https://example.invalid/photo.jpg', E' \t', 150, array['Maths'], true, false),
    ('missing price', 'https://example.invalid/photo.jpg', 'Maths tutor', null, array['Maths'], true, false),
    ('blank subjects', 'https://example.invalid/photo.jpg', 'Maths tutor', 150, array[null,' '], true, false),
    ('unapproved', 'https://example.invalid/photo.jpg', 'Maths tutor', 150, array['Maths'], false, false),
    ('free', 'https://example.invalid/photo.jpg', 'Maths tutor', 0, array['Maths'], true, true)
  ) cases(label,photo,bio,rate,subjects,approved,expected) loop
    update public.tutor_profiles set avatar_url=fixture.photo, bio=fixture.bio, hourly_rate=fixture.rate,
      subjects=fixture.subjects, subject_rates='{}', is_verified=fixture.approved where id=tutor_id;
    set local role anon;
    if exists(select from public.public_tutors() where id=tutor_id) <> fixture.expected
      or exists(select from public.public_tutors(tutor_id)) <> fixture.expected then
      raise exception 'Public listing failed for %', fixture.label;
    end if;
    reset role;
    perform set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated"}',true);
    set local role authenticated;
    select exists(select from public.tutor_directory where id=tutor_id) into visible;
    if visible <> fixture.expected then raise exception 'Member listing failed for %', fixture.label; end if;
    reset role;
    perform set_config('request.jwt.claims','{}',true);
  end loop;
end $$;
rollback to tutor_listing_test;
release savepoint tutor_listing_test;
