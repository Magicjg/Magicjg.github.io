// Run with Node and @electric-sql/pglite in an isolated test environment.
const { PGlite } = require('@electric-sql/pglite');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

test('Verified owner controls access, data stays private and suspension stops scheduled reads', async () => {
  const db = new PGlite();
  try {
    await db.exec("create role authenticated; create role anon; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key,email text,created_at timestamptz default now(), email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$; grant usage on schema auth to authenticated;");
    for (const file of fs.readdirSync(__dirname+'/migrations').sort()) {
      await db.exec(fs.readFileSync(__dirname+'/migrations/'+file,'utf8').replace('create extension if not exists pgcrypto;',''));
    }
    const owner = crypto.randomUUID(), user = crypto.randomUUID();
    const one = async sql => Object.values((await db.query(sql)).rows[0])[0];
    const login = id => db.exec("reset role; set test.uid='"+id+"'; set role authenticated;");
    await db.exec("insert into radar_private.owner(email_hash) values(sha256(convert_to('owner@example.org','UTF8')));");
    await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'owner@example.org',null),($2,'user@example.org',now())",[owner,user]);
    await login(owner);
    assert.equal(await one('select public.radar_access()'),'pending');
    await db.exec("reset role; update auth.users set email_confirmed_at=now() where email_confirmed_at is null; insert into products(user_id,platform,external_id,title,product_url,current_price) select id,'mercadolibre','MLM123456','Mouse','https://example.org',150 from auth.users;");
    await login(user);
    const decide = status => db.query("select public.radar_decide($1,$2)",[user,status]);
    const count = table => one('select count(*)::int from '+table);
    await assert.rejects(decide('approved'));
    await assert.rejects(count('public.radar_accounts()'));
    assert.equal(await count('products'),0);
    await login(owner);
    assert.equal(await one('select public.radar_access()'),'admin');
    assert.equal(await count('public.radar_accounts()'),1);
    await decide('denied');
    await decide('approved');
    await login(user);
    assert.equal(await count('products'),1);
    assert.equal(await count('price_snapshots'),1);
    await assert.rejects(count('mercadolibre_connections'));
    await login(owner);
    await assert.rejects(count('radar_devices'));
    await assert.rejects(count('radar_alerts'));
    await db.exec("reset role; set role service_role");
    const subscribe = id => db.query("select radar_subscribe($1,'https://web.push.apple.com/example','test','secret')",[id]);
    await subscribe(user);
    await subscribe(user);
    await assert.rejects(subscribe(owner));
    const price = (amount,currency='MXN') => db.query('update products set current_price=$1,currency_code=$2,target_price=100 where user_id=$3',[amount,currency,user]);
    await price(160);
    await price(160);
    await price(90,'USD');
    await price(140);
    await db.query('update products set current_price=99 where user_id=$1',[owner]);
    assert.equal(await count('radar_alerts'),0);
    await price(130);
    await price(100);
    await price(100);
    await price(99);
    const jobs = (await db.query('select * from radar_claim_alerts() order by price desc')).rows;
    assert.deepEqual(jobs.map(j=>j.goal),[false,true,false]);
    assert.equal(await count('radar_claim_alerts()'),0);
    await db.exec("update radar_alerts set due=now()-interval '1 minute'");
    assert.equal(await count('radar_claim_alerts()'),3);
    await login(owner);
    await decide('suspended');
    await db.exec("reset role; set role service_role");
    assert.equal(await count('radar_devices'),0);
    assert.equal(await count('radar_alerts'),0);
    await assert.rejects(subscribe(user));
    await login(user);
    assert.equal(await count('price_snapshots'),0);
    await db.exec('reset role; set role service_role');
    assert.equal(await count('radar_scheduled_products'),1);
    await db.exec('reset role; set role anon');
    await assert.rejects(count('products'));
    await assert.rejects(one('select public.radar_access()'));
  } finally { await db.close(); }
});
