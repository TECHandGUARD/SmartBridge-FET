import test from 'node:test';
import assert from 'node:assert/strict';
import {bookingClassroomState,bookingDateInSouthAfrica} from '../src/lib/booking-session.js';
const booking = {id:'intro',status:'confirmed',amount:0,date:'2027-01-15',time:'12:00:00',duration_hours:0.5};
const utc = (time) => Date.parse('2027-01-15T'+time+'Z');
test('learner booking guidance mirrors the classroom window in South African time', () => {
  assert.deepEqual(bookingClassroomState(booking,utc('09:39:59')), {kind:'early',opensLabel:'15 Jan, 11:40 SAST'});
  assert.deepEqual(bookingClassroomState(booking,utc('09:40:00')), {kind:'ready',link:'/live-classroom/intro'});
  assert.equal(bookingClassroomState(booking,utc('11:00:00')).kind,'ready');
  assert.equal(bookingClassroomState(booking,utc('11:00:00.001')).kind,'closed');
  assert.equal(bookingClassroomState({...booking,start_time:'2027-01-15T13:30:00Z',end_time:'2027-01-15T14:00:00Z'},utc('10:00:00')).kind,'early');
  assert.equal(bookingDateInSouthAfrica(utc('23:45:00')),'2027-01-16');
});
test('pending, unpaid, cancelled and unclear times do not display a classroom action', () => {
  for(const [changes,kind] of [
    [{status:'pending'},'pending'],[{status:'cancelled'},'unavailable'],[{amount:100,payment_status:'pending'},'payment'],
    [{amount:100,payment_status:'refunded'},'payment'],[{time:'invalid'},'unknown'],[{amount:null},'payment'],
  ]) assert.deepEqual(bookingClassroomState({...booking,...changes},utc('10:00:00')),{kind});
  for(const status of ['test_paid','paid','sponsored']) assert.equal(bookingClassroomState({...booking,amount:100,payment_status:status},utc('10:00:00')).kind,'ready');
});

test('the client display agrees with the real booking-window SQL for synthetic participants', async () => {
  const {PGlite}=await import('@electric-sql/pglite');
  const {readFileSync}=await import('node:fs');
  const db=new PGlite();
  const tutorId='00000000-0000-4000-8000-000000000061';
  const learnerId='00000000-0000-4000-8000-000000000062';
  const rowId='00000000-0000-4000-8000-000000000063';
  try {
    await db.exec(`
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select current_setting('fixture.actor',true)::uuid $$;
      create table public.users(id uuid primary key,is_active boolean);
      create table public.tutor_bookings(id uuid primary key,tutor_id uuid,student_id uuid,status text,amount numeric,
        payment_status text,start_time timestamptz,end_time timestamptz,date date,time time,duration_hours numeric);
      create role anon; create role authenticated;
      begin;
    `);
    const migration=readFileSync(new URL('../supabase/migrations/20261019210000_smartbridge_live_signaling.sql',import.meta.url),'utf8');
    const rule=migration.match(/create or replace function public\.can_join_live_classroom\(booking_key uuid\)[\s\S]*?\$\$;/i)?.[0];
    assert.ok(rule,'read the unchanged classroom SQL rule');
    await db.exec(rule);
    await db.exec(readFileSync(new URL('../supabase/migrations/20261222145100_scheduled_classroom_ring.sql',import.meta.url),'utf8'));
    const perms=(await db.query(`select
      has_function_privilege('anon','public.can_ring_scheduled_classroom(uuid)','execute') as anonymous,
      has_function_privilege('authenticated','public.can_ring_scheduled_classroom(uuid)','execute') as signed_in`)).rows[0];
    assert.deepEqual(perms,{anonymous:false,signed_in:true});
    await db.query('insert into public.users values ($1,true),($2,true)',[tutorId,learnerId]);
    const clock=(await db.query('select now() as ts')).rows[0].ts.getTime();
    const rows=[
      [21,51,'confirmed',0,null,false],
      [20,50,'confirmed',0,null,true],
      [-10,20,'confirmed',60,'pending',false],
      [-10,20,'confirmed',60,'paid',true],
      [-59,-29,'confirmed',0,null,true],
      [-61,-31,'confirmed',0,null,false],
      [0,30,'pending',0,null,false]
    ];
    await db.query("select set_config('fixture.actor',$1,true)",[learnerId]);
    for(const [start,end,status,amount,payment_status,expected] of rows){
      const start_time=new Date(clock+start*60000).toISOString(),end_time=new Date(clock+end*60000).toISOString();
      await db.query('delete from public.tutor_bookings');
      await db.query('insert into public.tutor_bookings(id,tutor_id,student_id,status,amount,payment_status,start_time,end_time) values ($1,$2,$3,$4,$5,$6,$7,$8)',
        [rowId,tutorId,learnerId,status,amount,payment_status,start_time,end_time]);
      const decision=(await db.query('select public.can_join_live_classroom($1) as allowed',[rowId])).rows[0].allowed;
      assert.equal(decision,expected);
      assert.equal(bookingClassroomState({id:rowId,status,amount,payment_status,start_time,end_time},clock).kind==='ready',expected);
    }
    const canRing=async()=> (await db.query('select public.can_ring_scheduled_classroom($1) as due',[rowId])).rows[0].due;
    for(const [seconds,expected] of [[10,false],[-5,true],[-100,false]]){
      const start = new Date(clock+seconds*1000).toISOString();
      const end = new Date(clock+1800000).toISOString();
      await db.query("update public.tutor_bookings set status='confirmed',start_time=$1,end_time=$2",[start,end]);
      assert.equal(await canRing(),expected);
    }
    await db.query("update public.tutor_bookings set start_time=$1",[new Date(clock-10000).toISOString()]);
    await db.query("select set_config('fixture.actor',$1,true)",[tutorId]);
    assert.equal(await canRing(),true);
    await db.query("select set_config('fixture.actor',$1,true)",['00000000-0000-4000-8000-000000000064']);
    assert.equal(await canRing(),false);
  } finally { await db.close(); }
});
