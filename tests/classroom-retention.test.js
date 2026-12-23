import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('classroom maintenance removes only expired signals in bounded, idempotent batches', async () => {
  const db=new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table public.classroom_signals(id int primary key, expires_at timestamptz not null);
      create index classroom_signals_expiry on public.classroom_signals(expires_at);
      insert into public.classroom_signals values
        (1,now()-interval '2 minutes'),(2,now()-interval '1 minute'),(3,now()+interval '1 minute');
    `);
    await db.exec(readFileSync(new URL('../supabase/migrations/20261222144500_classroom_signal_retention.sql',import.meta.url),'utf8'));
    const run=async limit => (await db.query('select smartbridge_private.purge_expired_classroom_signals($1) as n',[limit])).rows[0].n;
    await assert.rejects(run(2501), /between 1 and 2500/);
    const perms=await db.query(`select
      has_function_privilege('authenticated','smartbridge_private.purge_expired_classroom_signals(integer)','execute') as learner,
      has_function_privilege('anon','smartbridge_private.purge_expired_classroom_signals(integer)','execute') as guest,
      has_function_privilege('service_role','smartbridge_private.purge_expired_classroom_signals(integer)','execute') as service`);
    assert.deepEqual(perms.rows[0],{learner:false,guest:false,service:true});
    assert.equal(await run(1),1);
    assert.deepEqual((await db.query('select id from public.classroom_signals order by id')).rows.map(x=>x.id),[2,3]);
    assert.equal(await run(1000),1);
    assert.equal(await run(1000),0);
    assert.deepEqual((await db.query('select id from public.classroom_signals')).rows,[{id:3}]);
  } finally {await db.close();}
});
