import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

// Only an in-memory PostgreSQL database is opened. No network credentials are required.
const root = resolve(process.env.MAMBO_REPO_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..'));
const requireFromProject = createRequire(join(root, 'package.json'));
const { PGlite } = requireFromProject('@electric-sql/pglite');
const db = new PGlite();
const admin = randomUUID();
const alice = randomUUID();
const bob = randomUUID();
const waitingMember = randomUUID();
const rateUser = randomUUID();
const workerKey = randomUUID() + randomUUID();
const caps = { cpp17: 'GCC integration fixture', py3: 'Python integration fixture' };
const source = 'int main() { return 0; }';
const groupSlug = 'QA-GROUPS';
const samples = [{ input: '1', output: '1' }];
const privateCases = [
  { group_no: 1, input: '12', expected: '12' },
  { group_no: 2, input: '23', expected: '23' },
  { group_no: 3, input: '34', expected: '34' }
];
const weights = { 1: 40, 2: 30, 3: 30 };
const info = {
  slug: groupSlug, title: 'Grouping fixture', statement: 'Print the provided integer.',
  difficulty: 'Dễ', time_ms: 1200, memory_mb: 256, output_kb: 256, points: 100,
  samples, tags: ['Input/output']
};
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const one = async (sql, params = []) => {
  const result = await rows(sql, params);
  assert.equal(result.length, 1);
  return result[0];
};
const value = async (sql, params = []) => Object.values(await one(sql, params))[0];

async function role(name, userId = '') {
  assert.ok(['postgres', 'anon', 'authenticated', 'service_role'].includes(name));
  await db.exec('RESET ROLE');
  await value("SELECT set_config('request.jwt.claim.sub', $1, false)", [userId]);
  await db.exec('SET ROLE ' + name);
}
async function asMember(id) { await role('authenticated', id); }
async function asOwner() { await role('postgres'); }
async function rejectsPermission(fn) {
  await assert.rejects(fn, error => error.code === '42501');
}
function submitted(result) {
  if (result?.error) {
    const error = new Error(result.error);
    error.retryAfter = result.retry_after;
    error.kind = result.kind;
    throw error;
  }
  return result.id;
}
async function submit(user, slug = 'MBO001', body = source, request = randomUUID(), contest = null, lang = 'cpp17') {
  await role('service_role');
  return submitted(await value('SELECT public.mambo_submit_verified($1, $2, $3, $4, $5, $6)', [user, slug, lang, body, request, contest]));
}
async function claim(claimId = randomUUID(), capabilities = caps, memory = 256, key = workerKey) {
  await role('anon');
  return value('SELECT public.mambo_claim($1, $2::uuid, $3::jsonb, $4::int)',
    [key, claimId, JSON.stringify(capabilities), memory]);
}
async function reportProgress(id, lease, cases) {
  await role('anon');
  return value('SELECT public.mambo_report_testcase_progress($1,$2,$3,$4::jsonb)',
    [workerKey, id, lease, JSON.stringify(cases)]);
}
async function renew(id, lease) {
  await role('anon');
  return value('SELECT public.mambo_renew($1, $2::uuid, $3::uuid)', [workerKey, id, lease]);
}
async function retry(id, lease) {
  await role('anon');
  return value('SELECT public.mambo_retry($1, $2::uuid, $3::uuid)', [workerKey, id, lease]);
}
function result(verdict = 'AC', score = 100, groups = []) {
  // This fixture tests the database protocol. Verdicts here are inputs to the result RPC.
  return { verdict, score, time_ms: 17, memory_kb: 2400, groups };
}
async function finish(id, lease, outcome = result()) {
  await role('anon');
  return value('SELECT public.mambo_finish($1, $2::uuid, $3::uuid, $4::jsonb)',
    [workerKey, id, lease, JSON.stringify(outcome)]);
}
async function expiry(id) {
  await asOwner();
  await db.query("UPDATE mambo_private.jobs SET expires_at=clock_timestamp()-interval '1 minute' WHERE id=$1", [id]);
}
async function getSubmission(id) {
  await asMember(admin);
  return one('SELECT * FROM public.mambo_submissions WHERE id=$1', [id]);
}
async function saveProblem(problem, cases, groupWeights, publish) {
  return value('SELECT public.mambo_save_problem($1::jsonb,$2::jsonb,$3::jsonb,$4)',
    [JSON.stringify(problem), cases == null ? null : JSON.stringify(cases),
      groupWeights == null ? null : JSON.stringify(groupWeights), publish]);
}
async function updateRatedProblem(problem) {
  return value('SELECT public.mambo_save_rated_problem($1::jsonb,null,null,true)', [JSON.stringify(problem)]);
}
async function standings(contest) {
  await asMember(alice);
  return (await rows('SELECT * FROM public.mambo_standings($1::uuid)', [contest])).map(row => ({
    user: row.user_id, solved: Number(row.solved), points: Number(row.points),
    penalty: Number(row.penalty), rank: Number(row.place)
  }));
}
let checks = 0;
async function test(label, fn) {
  await fn();
  checks += 1;
  console.log('ok ' + checks + ' – ' + label);
}

async function setup() {
  // Reproduce the Supabase API roles, Auth UUID and typical exposed-schema grants.
  // All Mambo tables, policies, RPCs and fixtures come from the project's real SQL.
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (
      id uuid PRIMARY KEY,
      raw_user_meta_data jsonb DEFAULT '{}',
      raw_app_meta_data jsonb DEFAULT '{}',
      email text UNIQUE,
      email_confirmed_at timestamptz
    );
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    GRANT USAGE ON SCHEMA auth, public TO anon, authenticated;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
  `);
  await db.query("INSERT INTO auth.users (id, raw_user_meta_data) VALUES ($1,'{\"display_name\":\"Mambo367\"}')", [admin]);
  const existingTester = randomUUID();
  await db.query('INSERT INTO auth.users (id) VALUES ($1)', [existingTester]);
  const migrationDirectory = join(root, 'db');
  const migrations = (await readdir(migrationDirectory)).filter(name => /^\d+.*\.sql$/.test(name)).sort();
  assert.ok(migrations.length >= 4, 'Expected the four core MamboOJ migrations');
  for (const name of migrations) {
    await db.exec(await readFile(join(migrationDirectory, name), 'utf8'));
  }
  assert.equal(await value('SELECT banner_rank FROM public.mambo_profiles WHERE id=$1', [admin]), 'admin');
  assert.equal(await value('SELECT banner_rank FROM public.mambo_profiles WHERE id=$1', [existingTester]), 'tester');
  await db.query('DELETE FROM auth.users WHERE id=$1', [existingTester]);
  const afterMigration = [[alice, 'Alice'], [bob, 'Bob'], [waitingMember, 'Pending'], [rateUser, 'Rate']];
  for (const [id, name] of afterMigration) {
    await db.query('INSERT INTO auth.users (id, raw_user_meta_data) VALUES ($1,$2::jsonb)', [id, JSON.stringify({ display_name: name })]);
  }
  await db.query('UPDATE public.mambo_profiles SET is_admin=true, enabled=true WHERE id=$1', [admin]);
  await asMember(admin);
  for (const id of [alice, bob, rateUser]) {
    await db.query('SELECT public.mambo_set_member($1,true)', [id]);
  }
  await asOwner();
  // Existing protocol tests submit back-to-back on purpose. The guard has its
  // own test below with an explicit policy; keep the other fixtures permissive.
  await db.query(`UPDATE mambo_private.submission_policy
    SET min_interval_seconds=0, duplicate_window_seconds=0, strike_limit=100 WHERE singleton`);
}

async function exercise() {
  await setup();
  await test('seed, Auth trigger/backfill, RLS on all 21 Mambo tables', async () => {
    await asOwner();
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_profiles'), 5);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_problems WHERE published'), 24);
    assert.equal(await value(`SELECT count(*)::int FROM public.mambo_problems
      WHERE revision=1 AND info->>'author'='Mambo367' AND info->>'source'=''`), 24);
    assert.equal(await value('SELECT sum(jsonb_array_length(cases))::int FROM mambo_private.testsets'), 168);
    assert.equal(await value(`SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
      WHERE c.relkind='r' AND c.relrowsecurity AND ((n.nspname='public' AND c.relname LIKE 'mambo_%') OR n.nspname='mambo_private')`), 21);
    await role('anon');
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_problems'), 0);
    await rejectsPermission(() => rows('SELECT * FROM public.mambo_problem_catalogs'));
    await rejectsPermission(() => value("SELECT public.mambo_visible('MBO001')"));
    await asMember(alice);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_problems'), 24);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_problem_catalogs'), 0);
    await asMember(admin);
    assert.equal(await value("SELECT entries->0->>'slug' FROM public.mambo_problem_catalogs WHERE folder='TDDL26_Dong'"), 'TDDL26_DONG_D13LINE2');
    await role('anon');
    assert.equal((await value('SELECT public.mambo_health()')).online, false);
    await rejectsPermission(() => rows('SELECT cases FROM mambo_private.testsets LIMIT 1'));
    await rejectsPermission(() => rows('SELECT * FROM public.mambo_submissions'));
  });
  await test('only admins can see TDDL and guests cannot read the problem table', async () => {
    await asOwner();
    await rows("INSERT INTO public.mambo_problems(slug,info,published) VALUES ('TDDL_THAI_TEST','{}',true),('CSES9000001','{}',true),('CSES9000002','{}',false)");
    await role('anon');
    assert.deepEqual(await rows("SELECT slug FROM public.mambo_problems"), []);
    await asMember(alice);
    assert.equal(await value("SELECT public.mambo_visible('TDDL_THAI_TEST')"), false);
    assert.deepEqual(await rows("SELECT slug FROM public.mambo_problems WHERE slug='TDDL_THAI_TEST'"), []);
    await asMember(admin);
    assert.equal(await value("SELECT public.mambo_visible('TDDL_THAI_TEST')"), true);
    await asOwner();
    await rows("DELETE FROM public.mambo_problems WHERE slug IN ('TDDL_THAI_TEST','CSES9000001','CSES9000002')");
  });
  await test('unapproved member and ordinary members cannot elevate privileges', async () => {
    await rejectsPermission(() => submit(waitingMember));
    await asMember(alice);
    await rejectsPermission(() => value('SELECT public.mambo_submit($1,$2,$3,$4)', ['MBO001','cpp17',source,randomUUID()]));
    await rejectsPermission(() => value('SELECT public.mambo_submit_verified($1,$2,$3,$4,$5)', [alice,'MBO001','cpp17',source,randomUUID()]));
    await rejectsPermission(() => value('SELECT mambo_private.submit_as($1,$2,$3,$4,$5,NULL)', [alice,'MBO001','cpp17',source,randomUUID()]));
    await asMember(waitingMember);
    assert.equal(await value('SELECT public.mambo_member()'), false);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_profiles'), 1);
    await rejectsPermission(() => db.query('UPDATE public.mambo_profiles SET enabled=true WHERE id=$1', [waitingMember]));
    await asMember(alice);
    await rejectsPermission(() => value('SELECT public.mambo_set_member($1,true)', [waitingMember]));
    await rejectsPermission(() => rows('SELECT source FROM mambo_private.jobs'));
    await rejectsPermission(() => rows('SELECT key_hash FROM mambo_private.worker'));
    await rejectsPermission(() => saveProblem(info, privateCases, weights, true));
    await rejectsPermission(() => updateRatedProblem({ ...info, rating: 800 }));
  });

  await test('only an admin can reject a disabled member and approve them later', async () => {
    const reject = id => value('SELECT public.mambo_reject_member($1)', [id]);
    const status = () => one('SELECT enabled, rejected FROM public.mambo_profiles WHERE id=$1', [waitingMember]);
    await role('anon');
    await rejectsPermission(() => reject(waitingMember));
    await asMember(alice);
    await rejectsPermission(() => reject(waitingMember));
    await asMember(admin);
    await assert.rejects(() => reject(admin), { code: 'P0001' });
    await assert.rejects(() => reject(alice), { code: 'P0001' });
    await reject(waitingMember);
    await reject(waitingMember);
    await asMember(waitingMember);
    assert.deepEqual(await status(), { enabled: false, rejected: true });
    await rejectsPermission(() => submit(waitingMember));
    await asMember(admin);
    await value('SELECT public.mambo_set_member($1,true)', [waitingMember]);
    assert.deepEqual(await status(), { enabled: true, rejected: false });
    await value('SELECT public.mambo_set_member($1,false)', [waitingMember]);
    assert.deepEqual(await status(), { enabled: false, rejected: false });
  });

  await test('account directory supports shared verified email and private, unique usernames', async () => {
    await asOwner();
    const sharedEmail = 'tester@example.com';
    const newAccounts = [['TestOne', randomUUID()], ['TestTwo', randomUUID()]];
    await db.query("UPDATE auth.users SET email=$1, email_confirmed_at=now() WHERE id=$2", [sharedEmail, alice]);
    async function managedUser(username, id) {
      return db.query(`INSERT INTO auth.users (id, raw_app_meta_data, email, email_confirmed_at)
        VALUES ($1, $2::jsonb, $3, now())`, [
        id, JSON.stringify({ mambo_login: { username, email: sharedEmail } }),
        'a' + id.replaceAll('-', '') + '@accounts.mambo.invalid'
      ]);
    }
    for (const [username, id] of newAccounts) await managedUser(username, id);
    await assert.rejects(() => managedUser('testone', randomUUID()), error => error.code === '23505');
    await role('service_role');
    const identities = await rows('SELECT * FROM public.mambo_account_directory(NULL, $1)', [sharedEmail]);
    assert.deepEqual(identities.map(identity => identity.username), ['Alice', 'TestOne', 'TestTwo']);
    assert.equal(new Set(identities.map(identity => identity.auth_email)).size, 3);
    assert.deepEqual(await rows('SELECT * FROM public.mambo_account_directory($1, $2)', ['TestOne', 'different@example.com']), []);
    assert.equal((await one("SELECT * FROM public.mambo_account_directory('testtwo', NULL)")).contact_email, sharedEmail);
    await asMember(newAccounts[1][1]);
    assert.equal(await value('SELECT public.mambo_my_username()'), 'TestTwo');
    await rejectsPermission(() => rows('SELECT * FROM public.mambo_account_directory(NULL, $1)', [sharedEmail]));
    await rejectsPermission(() => rows('SELECT contact_email FROM mambo_private.account_logins'));
    await role('anon');
    await rejectsPermission(() => value('SELECT public.mambo_my_username()'));
    await asOwner();
    await db.query('DELETE FROM auth.users WHERE id IN ($1, $2)', newAccounts.map(([, id]) => id));
  });
  await test('verified synthetic signups can share a contact and remain pending approval', async () => {
    await asOwner();
    const id = randomUUID();
    const email = 'new-signup@example.com';
    function signup(userId, username, address, confirmed = true) {
      return db.query(`INSERT INTO auth.users (id, raw_app_meta_data, email, email_confirmed_at)
        VALUES ($1, $2::jsonb, $3, CASE WHEN $4::boolean THEN now() END)`, [
        userId, JSON.stringify({ mambo_login: { username, email: address, method: 'shared_email' } }),
        'a' + userId.replaceAll('-', '') + '@accounts.mambo.invalid', confirmed
      ]);
    }
    await assert.rejects(() => signup(randomUUID(), 'MissingAddress', undefined), /Invalid MamboOJ login metadata/);
    const other = randomUUID();
    const staged = randomUUID();
    const address = 'a' + staged.replaceAll('-', '') + '@accounts.mambo.invalid';
    await signup(id, 'EmailSignup', email);
    await signup(other, 'OtherSignup', email);
    // Supabase writes trusted app metadata after inserting its Auth row.
    await db.transaction(async tx => {
      await tx.query('INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ($1,$2,$3::jsonb)',
        [staged, address, JSON.stringify({mambo_login:{username:'ForgedName',email:'forged@example.com'}})]);
      await tx.query('UPDATE auth.users SET raw_app_meta_data=$1::jsonb WHERE id=$2',
        [JSON.stringify({mambo_login:{username:'StagedSignup',email,method:'shared_email'}}),staged]);
    });
    await role('service_role');
    assert.deepEqual((await rows('SELECT * FROM public.mambo_account_directory(NULL, $1)', [email])).map(row => row.username), ['EmailSignup','OtherSignup']);
    assert.deepEqual(await rows('SELECT * FROM public.mambo_account_directory(NULL, $1)', ['forged@example.com']), []);
    await asOwner();
    await db.query('UPDATE auth.users SET email_confirmed_at=now() WHERE id=$1', [staged]);
    await role('service_role');
    assert.deepEqual((await rows('SELECT * FROM public.mambo_account_directory(NULL,$1)',[email])).map(row=>row.username),
      ['EmailSignup','OtherSignup','StagedSignup']);
    await asMember(id);
    assert.equal(await value('SELECT public.mambo_my_username()'), 'EmailSignup');
    assert.equal(await value('SELECT public.mambo_member()'), false);
    await asOwner();
    assert.equal(await value('SELECT signup_expires_at IS NULL FROM mambo_private.account_logins WHERE user_id=$1', [id]), true);
    await db.query('DELETE FROM auth.users WHERE id IN ($1,$2,$3)', [id,other,staged]);
  });
  await test('legacy email links are account-bound, expire, and leave account identity intact', async () => {
    await asOwner();
    const legacy = randomUUID();
    const other = randomUUID();
    const publicEmail = 'first-link@example.com';
    const digest = 'c'.repeat(64);
    const newestDigest = 'd'.repeat(64);
    const otherDigest = 'e'.repeat(64);
    const link = (id, token, email = null) =>
      value('SELECT public.mambo_account_email_link($1,$2,$3)', [id, token, email]);
    for (const [id, username] of [[legacy, 'LinkLegacy'], [other, 'LinkOther']]) {
      await db.query(`INSERT INTO auth.users (id, raw_app_meta_data, email, email_confirmed_at)
        VALUES ($1,$2::jsonb,$3,now())`, [
        id, JSON.stringify({mambo_login:{username,method:'password'}}),
        'a' + id.replaceAll('-', '') + '@accounts.mambo.invalid'
      ]);
    }
    const original = await one(`SELECT u.email, a.signup_expires_at, a.username
      FROM auth.users u JOIN mambo_private.account_logins a ON a.user_id=u.id WHERE u.id=$1`, [legacy]);
    await asMember(alice);
    assert.equal(await value('SELECT public.mambo_my_email_verified()'), true);
    await asMember(legacy);
    assert.equal(await value('SELECT public.mambo_my_email_verified()'), false);
    await rejectsPermission(() => link(legacy, digest, publicEmail));
    await role('anon');
    await rejectsPermission(() => value('SELECT public.mambo_my_email_verified()'));
    await role('service_role');
    assert.equal(await link(legacy, digest, 'TESTER@example.com'), 'ok');
    assert.equal(await link(legacy, digest, ' FIRST-LINK@EXAMPLE.COM '), 'ok');
    assert.equal(await link(other, digest), 'invalid_link');
    await asMember(legacy);
    assert.equal(await value('SELECT public.mambo_my_email_verified()'), false);
    await asOwner();
    await db.query("UPDATE mambo_private.account_email_links SET expires_at=now()-interval '1 second' WHERE user_id=$1", [legacy]);
    await role('service_role');
    assert.equal(await link(legacy, digest), 'invalid_link');
    assert.equal(await link(legacy, digest, publicEmail), 'ok');
    assert.equal(await link(legacy, newestDigest, publicEmail), 'ok');
    assert.equal(await link(other, otherDigest, publicEmail), 'ok');
    assert.equal(await link(legacy, digest), 'invalid_link');
    assert.equal(await link(legacy, newestDigest), 'ok');
    assert.equal(await link(legacy, newestDigest), 'invalid_link');
    assert.equal(await link(other, otherDigest), 'ok');
    assert.equal(await link(legacy, digest, 'replacement@example.com'), 'email_already_linked');
    assert.deepEqual((await rows('SELECT * FROM public.mambo_account_directory(NULL,$1)', [publicEmail])).map(row=>row.username),
      ['LinkLegacy','LinkOther']);
    await asMember(legacy);
    assert.equal(await value('SELECT public.mambo_my_email_verified()'), true);
    assert.equal(await value('SELECT public.mambo_my_username()'), 'LinkLegacy');
    await asMember(other);
    assert.equal(await value('SELECT public.mambo_my_email_verified()'), true);
    await asOwner();
    assert.deepEqual(await one(`SELECT u.email, a.signup_expires_at, a.username
      FROM auth.users u JOIN mambo_private.account_logins a ON a.user_id=u.id WHERE u.id=$1`, [legacy]), original);
    await db.query('DELETE FROM auth.users WHERE id IN ($1,$2)', [legacy, other]);
  });
  await test('native Auth email is unique, leaves member approval pending, and preserves legacy identity', async () => {
    await asOwner();
    const native = randomUUID();
    const legacy = randomUUID();
    const email = 'native-test@example.com';
    const legacyAddress = 'a' + legacy.replaceAll('-', '') + '@accounts.mambo.invalid';
    const migratedAddress = 'migrated-test@example.com';
    const newLogin = JSON.stringify({mambo_login:{method:'native_email',username:'NativeTest'}});
    await assert.rejects(() => db.query(`INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES ($1, $2, $3::jsonb)`, [native, email, newLogin]), {code:'42501'});
    await db.transaction(async tx => {
      await tx.query('INSERT INTO auth.users (id, email) VALUES ($1,$2)', [native,email]);
      await tx.query('UPDATE auth.users SET raw_app_meta_data=$1::jsonb WHERE id=$2', [newLogin,native]);
    });
    await assert.rejects(() => db.query(`INSERT INTO auth.users (id,email,raw_app_meta_data)
      VALUES ($1,$2,'{"mambo_login":{"method":"native_email","username":"DuplicateEmail"}}')`,
      [randomUUID(),email.toUpperCase()]), {code:'23505'});
    assert.deepEqual(await one('SELECT * FROM public.mambo_account_directory(NULL,$1)', [email]),
      {username:'NativeTest',auth_email:email,contact_email:null});
    await db.query('UPDATE auth.users SET email_confirmed_at=now() WHERE id=$1', [native]);
    await asMember(native);
    assert.equal(await value('SELECT public.mambo_my_username()'), 'NativeTest');
    assert.equal(await value('SELECT public.mambo_my_email_verified()'), true);
    assert.equal(await value('SELECT public.mambo_member()'), false);
    await rejectsPermission(() => db.query('UPDATE public.mambo_profiles SET enabled=true, is_admin=true WHERE id=$1', [native]));
    await rejectsPermission(() => value('SELECT public.mambo_set_member($1,true)', [native]));
    await asMember(admin);
    await value('SELECT public.mambo_set_member($1,true)', [native]);
    await asMember(native);
    assert.equal(await value('SELECT public.mambo_member()'), true);

    await asOwner();
    await db.query(`INSERT INTO auth.users (id,email,email_confirmed_at,raw_user_meta_data)
      VALUES ($1,$2,now(),'{"display_name":"NativeMigration"}')`, [legacy,legacyAddress]);
    await db.query("UPDATE public.mambo_profiles SET enabled=true, banner_rank='orz', rating=1600 WHERE id=$1", [legacy]);
    await value('SELECT public.mambo_account_email_link($1,$2,$3)', [legacy,'5'.repeat(64),migratedAddress]);
    await value('SELECT public.mambo_account_email_link($1,$2,NULL)', [legacy,'5'.repeat(64)]);
    await db.query('UPDATE auth.users SET email=$1, email_confirmed_at=now() WHERE id=$2', [migratedAddress,legacy]);
    assert.deepEqual(await one('SELECT * FROM public.mambo_account_directory(NULL,$1)', [migratedAddress]),
      {username:'NativeMigration',auth_email:migratedAddress,contact_email:migratedAddress});
    assert.deepEqual(await one('SELECT enabled,banner_rank,rating FROM public.mambo_profiles WHERE id=$1', [legacy]),
      {enabled:true,banner_rank:'orz',rating:1600});
    await db.query('DELETE FROM auth.users WHERE id IN ($1,$2)', [native,legacy]);
  });
  await test('username profile links and avatar changes obey membership and ownership', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+gv4QAAAAASUVORK5CYII=';
    await role('anon');
    await rejectsPermission(() => rows("SELECT * FROM public.mambo_profile_by_name('alice')"));
    await asMember(bob);
    assert.equal((await one("SELECT * FROM public.mambo_profile_by_name('aLiCe')")).id, alice);
    assert.equal((await one('SELECT * FROM public.mambo_profile_by_name($1)', [alice])).username, 'Alice');
    assert.deepEqual(await rows('SELECT * FROM public.mambo_profile_by_name($1)', [waitingMember]), []);
    await asMember(waitingMember);
    await rejectsPermission(() => value("SELECT public.mambo_update_profile('Pending',true,$1)", [png]));
    await asMember(alice);
    await assert.rejects(() => value("SELECT public.mambo_update_profile('Changed',true,$1)", ['data:image/png;base64,AAAA']), /không hợp lệ/);
    assert.equal((await one("SELECT * FROM public.mambo_profile_by_name('Alice')")).handle, 'Alice');
    await value("SELECT public.mambo_update_profile('Alice',true,$1)", [png]);
    await asMember(bob);
    assert.equal(await value('SELECT public.mambo_profile_avatar($1)', [alice]), png);
    await value("SELECT public.mambo_update_profile('Bob',true,NULL)");
    assert.equal(await value('SELECT public.mambo_profile_avatar($1)', [alice]), png);
    await rejectsPermission(() => rows('SELECT image FROM mambo_private.profile_avatars'));
    await asMember(alice);
    const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    await value("SELECT public.mambo_update_profile('Alice',true,$1)", [gif]);
    assert.equal(await value('SELECT public.mambo_profile_avatar($1)', [alice]), gif);
    const gifBytes = Buffer.from(gif.split(',')[1], 'base64');
    function sizedGif(size) {
      const comment = Buffer.from([0x21, 0xfe, 1, 0x61, 0]);
      const padding = Buffer.alloc(size-gifBytes.length);
      for (let offset=0; offset+comment.length<=padding.length; offset+=comment.length) comment.copy(padding,offset);
      return 'data:image/gif;base64,'+Buffer.concat([gifBytes.subarray(0,-1),padding,gifBytes.subarray(-1)]).toString('base64');
    }
    const largeGif = sizedGif(2*1024*1024);
    await value("SELECT public.mambo_update_profile('Alice',true,$1)", [largeGif]);
    assert.ok(await value('SELECT public.mambo_profile_avatar($1)=$2', [alice,largeGif]));
    await assert.rejects(() => value("SELECT public.mambo_update_profile('Alice',true,$1)", [sizedGif(2*1024*1024+1)]), /ảnh đại diện không hợp lệ|lớn hơn 2 MiB/i);

    await value("SELECT public.mambo_update_profile('Alice',true,NULL)");
    assert.equal(await value('SELECT public.mambo_profile_avatar($1)', [alice]), null);
  });
  await test('banner ranks default to none, require admin assignment, and gate the Orz portrait', async () => {
    const setRank = (user, rank) => value('SELECT public.mambo_set_banner_rank($1,$2)', [user,rank]);
    const image = () => value('SELECT public.mambo_orz_banner_image()');
    await asMember(alice);
    assert.equal(await value('SELECT banner_rank FROM public.mambo_profiles WHERE id=$1', [alice]), null);
    await rejectsPermission(() => setRank(alice,'orz'));
    await rejectsPermission(() => db.query("UPDATE public.mambo_profiles SET banner_rank='orz' WHERE id=$1", [alice]));
    assert.equal(await image(),null);
    await asMember(admin);
    assert.match(await image(),/^data:image\/webp;base64,UklGR/);
    await assert.rejects(() => setRank(alice,'admin'), /Không thể gán/);
    await setRank(alice,'orz');
    await asMember(alice);
    assert.match(await image(),/^data:image\/webp;base64,UklGR/);
    await rejectsPermission(() => rows('SELECT image FROM mambo_private.banner_images'));
    await asMember(bob);
    assert.equal(await image(),null);
    await role('anon');
    await rejectsPermission(image);
    await asOwner();
    await db.exec(await readFile(join(root,'db','016_banner_ranks.sql'),'utf8'));
    await db.exec(await readFile(join(root,'db','018_admin_banner_switch.sql'),'utf8'));
    assert.equal(await value('SELECT banner_rank FROM public.mambo_profiles WHERE id=$1', [bob]),null);
    await asMember(admin);
    await setRank(alice,null);
    await asMember(alice);
    assert.equal(await image(),null);
  });
  await test('password signup expires only for unapproved new accounts', async () => {
    await asOwner();
    const ids = Array.from({length: 3}, () => randomUUID());
    const [expired, approved, recent] = ids;
    for (const [index, id] of ids.entries()) {
      const username = 'PassSignup' + index;
      await db.query(`INSERT INTO auth.users (id, raw_app_meta_data, email, email_confirmed_at)
        VALUES ($1, $2::jsonb, $3, now())`, [
        id, JSON.stringify({mambo_login: {username, method: 'password'}}),
        'a' + id.replaceAll('-', '') + '@accounts.mambo.invalid'
      ]);
      assert.equal((await one('SELECT * FROM public.mambo_account_directory($1, NULL)', [username])).contact_email, null);
    }
    await db.query("UPDATE mambo_private.account_logins SET signup_expires_at=now()-interval '1 second' WHERE user_id IN ($1,$2)", [expired, approved]);
    await asMember(admin);
    await value('SELECT public.mambo_set_member($1,true)', [approved]);
    await value('SELECT public.mambo_set_member($1,false)', [approved]);
    await rejectsPermission(() => value('SELECT mambo_private.purge_expired_signups()'));
    await asOwner();
    assert.equal(await value('SELECT mambo_private.purge_expired_signups()'), 1);
    assert.equal(await value('SELECT count(*)::int FROM auth.users WHERE id IN ($1,$2,$3)', ids), 2);
    assert.equal(await value('SELECT count(*)::int FROM mambo_private.account_logins WHERE user_id=$1', [expired]), 0);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_profiles WHERE id=$1', [expired]), 0);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_profiles WHERE id=$1', [waitingMember]), 1);
    await db.query('DELETE FROM auth.users WHERE id IN ($1,$2)', [approved, recent]);
  });

  await test('signup challenges expire, can only be consumed once, and have service-only access', async () => {
    const email = 'shared@example.com';
    const digest = 'a'.repeat(64);
    const expiredDigest = 'b'.repeat(64);
    await role('service_role');
    assert.deepEqual(await rows('SELECT * FROM public.mambo_signup_challenge($1, $2, $3)', [digest, 'FreshName', email]), []);
    await rows('SELECT * FROM public.mambo_signup_challenge($1, $2, $3)', [expiredDigest, 'ExpiredName', email]);
    await asOwner();
    await db.query("UPDATE mambo_private.account_signup_tokens SET expires_at=now()-interval '1 second' WHERE digest=$1", [expiredDigest]);
    await role('anon');
    await rejectsPermission(() => rows('SELECT * FROM public.mambo_signup_challenge($1, NULL, NULL)', [digest]));
    await role('service_role');
    assert.equal((await one('SELECT * FROM public.mambo_signup_challenge($1, NULL, NULL)', [digest])).username, 'FreshName');
    assert.deepEqual(await rows('SELECT * FROM public.mambo_signup_challenge($1, NULL, NULL)', [digest]), []);
    assert.deepEqual(await rows('SELECT * FROM public.mambo_signup_challenge($1, NULL, NULL)', [expiredDigest]), []);
    const attempt = () => value("SELECT public.mambo_account_throttle('test', 'shared-key', 3600, 2)");
    assert.deepEqual([await attempt(), await attempt(), await attempt()], [true, true, false]);
  });

  await test('activation stays private, binds native UIDs, and rotates and consumes challenges once', async () => {
    const email = 'activation@example.com';
    const native = randomUUID();
    const digest = digit => digit.repeat(64);
    const issue = (username, address, token, resend = false) => value(
      'SELECT public.mambo_issue_account_activation($1,$2,$3,$4)', [username,address,token,resend]);
    const consume = token => rows('SELECT * FROM public.mambo_consume_account_activation($1)', [token]);
    const available = token => value('SELECT public.mambo_activation_link_available($1)', [token]);
    await asOwner();
    await db.query(`INSERT INTO auth.users (id,email,raw_app_meta_data) VALUES
      ($1,$2,'{"mambo_login":{"username":"NativePending","method":"native_email"}}')`, [native,email]);
    await role('anon');
    await rejectsPermission(() => issue('Activation',email,digest('1')));
    await rejectsPermission(() => consume(digest('1')));
    await rejectsPermission(() => available(digest('1')));
    await asMember(native);
    await rejectsPermission(() => rows('SELECT * FROM mambo_private.account_activations'));
    await role('service_role');
    assert.equal(await issue('Activation',email,digest('1'),true), false);
    assert.equal(await issue('Activation',email,digest('1')), true);
    assert.equal(await issue('ACTIVATION',email,digest('2'),true), true);
    assert.equal(await issue('NativePending','wrong@example.com',digest('3'),true), false);
    assert.equal(await issue('NativePending',email,digest('3'),true), true);
    assert.equal(await issue('ExpiredActivation',email,digest('4')), true);
    await asOwner();
    await db.query("UPDATE mambo_private.account_activations SET expires_at=now()-interval '1 second' WHERE digest=$1",[digest('4')]);
    await role('service_role');
    assert.equal(await available(digest('1')), false);
    assert.equal(await available(digest('2')), true);
    assert.equal(await available(digest('2')), true);
    assert.equal(await available(digest('4')), false);
    assert.deepEqual(await consume(digest('1')), []);
    assert.deepEqual(await consume(digest('2')), [{username:'Activation',email,user_id:null}]);
    assert.deepEqual(await consume(digest('2')), []);
    assert.equal(await available(digest('2')), false);
    assert.deepEqual(await consume(digest('3')), [{username:'NativePending',email,user_id:native}]);
    assert.deepEqual(await consume(digest('4')), []);
    await asOwner();
    assert.equal(await value('SELECT email_confirmed_at IS NULL FROM auth.users WHERE id=$1',[native]), true);
    await db.query('DELETE FROM auth.users WHERE id=$1',[native]);
  });

  let first, second;
  await test('offline enqueue, request idempotency, capability check and private source', async () => {
    const request = randomUUID();
    // Model the service request without granting it the submitter's JWT identity.
    await role('service_role', waitingMember);
    await rejectsPermission(() => value('SELECT mambo_private.submit_as($1,$2,$3,$4,$5,NULL)', [alice,'MBO001','cpp17',source,request]));
    await rejectsPermission(() => value('SELECT public.mambo_submit_verified(NULL,$1,$2,$3,$4)', ['MBO001','cpp17',source,request]));
    first = submitted(await value('SELECT public.mambo_submit_verified($1,$2,$3,$4,$5)', [alice,'MBO001','cpp17',source,request]));
    assert.equal(await value("SELECT current_setting('request.jwt.claim.sub')"), waitingMember);
    const migrationUsesClaimSetting = await value(`SELECT EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE (n.nspname,p.proname) IN (('public','mambo_submit_verified'),('mambo_private','submit_as'))
      AND pg_get_functiondef(p.oid) LIKE '%request.jwt.claim%'
    )`);
    assert.equal(migrationUsesClaimSetting, false);
    assert.equal(await submit(alice, 'MBO001', source, request), first);
    await assert.rejects(() => submit(alice, 'MBO001', 'different source', request), /Mã yêu cầu/);
    await assert.rejects(() => submit(alice, 'MBO001', source, randomUUID(), null, 'cpp23'), /C\+\+23/);
    second = await submit(bob);
    const firstRow = await getSubmission(first);
    assert.equal(firstRow.state, 'Pending');
    assert.equal(firstRow.user_id, alice);
    await asMember(alice);
    assert.equal((await value('SELECT public.mambo_source($1)', [first])).source, source);
    await asMember(bob);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_submissions WHERE id=$1', [first]), 1);
    await rejectsPermission(() => value('SELECT public.mambo_source($1)', [first]));
    await rejectsPermission(() => db.query("UPDATE public.mambo_submissions SET verdict='AC' WHERE id=$1", [second]));
    await asMember(admin);
    assert.equal((await value('SELECT public.mambo_source($1)', [first])).source, source);
    await asOwner();
    assert.equal(await value('SELECT count(*)::int FROM mambo_private.jobs'), 2);
    await db.query("INSERT INTO mambo_private.worker(key_hash) VALUES(sha256(convert_to($1,'UTF8')))", [workerKey]);
  });
  let previousLease;
  await test('worker key, language and RAM gates, single running submission, lost claim response', async () => {
    await rejectsPermission(() => claim(randomUUID(), caps, 256, randomUUID() + randomUUID()));
    await asMember(alice);
    await rejectsPermission(() => value('SELECT public.mambo_claim($1,$2,$3::jsonb,256)',
      [workerKey, randomUUID(), JSON.stringify(caps)]));
    assert.equal(await claim(randomUUID(), { py3: 'Python fixture' }), null);
    assert.equal(await claim(randomUUID(), caps, 128), null);
    const key = randomUUID();
    const job = await claim(key);
    previousLease = job.lease;
    assert.equal(job.id, first);
    assert.equal(job.cases.length, 7);
    assert.equal(job.source, source);
    assert.deepEqual(await claim(key), job);
    assert.equal(await claim(), null);
    assert.equal(await renew(first, randomUUID()), false);
    assert.equal(await renew(first, job.lease), true);
    await asOwner();
    assert.equal(await value('SELECT attempt FROM mambo_private.jobs WHERE id=$1', [first]), 1);
    await role('anon');
    assert.equal((await value('SELECT public.mambo_health()')).online, true);
    const firstCase = {test_no: 1, verdict: 'AC', time_ms: 17, memory_kb: 2400};
    assert.equal(await reportProgress(first, randomUUID(), [firstCase]), false);
    assert.equal(await reportProgress(first, job.lease, [{...firstCase, input: 'private'}]), true);
    assert.equal(await reportProgress(first, job.lease, []), true);
    assert.deepEqual((await getSubmission(first)).test_progress, {total: 7, cases: [{...firstCase, group_no: 1}]});
    const cases = Array.from({length: 7}, (_, i) => ({...firstCase, test_no: i+1}));
    await assert.rejects(() => finish(first, job.lease, {...result('AC', 40), cases}), /Invalid judge result/);
    assert.equal((await getSubmission(first)).test_progress.cases.length, 1);
    assert.equal(await finish(first, job.lease, {...result(), cases}), true);
    assert.equal((await getSubmission(first)).test_progress.cases.length, 7);
    assert.equal(await reportProgress(first, job.lease, [firstCase]), false);
    assert.equal(await finish(first, job.lease, result('WA', 0)), true);
    const recorded = await getSubmission(first);
    assert.deepEqual([recorded.state, recorded.verdict, Number(recorded.score), recorded.time_ms,
      recorded.memory_kb, recorded.compiler], ['Finished', 'AC', 100, 17, 2400, caps.cpp17]);
    await asMember(bob);
    const activity = await value('SELECT public.mambo_profile_activity($1)', [alice]);
    assert.deepEqual(activity.problems.MBO001, {solved: true, bestScore: 100, attempts: 1});
    assert.deepEqual(activity.days, {[activity.today]: 1});
    assert.equal(activity.points, 800);
    assert.equal((await one('SELECT username FROM public.mambo_standings_with_usernames(NULL) WHERE user_id=$1', [alice])).username, 'Alice');
  });
  await test('expired leases cannot write; retries progress to JE on the third attempt', async () => {
    const job1 = await claim();
    assert.equal(job1.id, second);
    assert.equal(await reportProgress(second, job1.lease, []), true);
    await expiry(second);
    assert.equal(await reportProgress(second, job1.lease, []), false);
    assert.equal(await renew(second, job1.lease), false);
    assert.equal(await finish(second, job1.lease), false);
    const job2 = await claim();
    assert.equal(job2.id, second);
    assert.notEqual(job2.lease, job1.lease);
    assert.equal((await getSubmission(second)).test_progress, null);
    assert.equal(await retry(second, job1.lease), false);
    assert.equal(await finish(second, job1.lease), false);
    assert.equal(await retry(second, job2.lease), true);
    assert.equal((await getSubmission(second)).state, 'Pending');
    const job3 = await claim();
    assert.equal(job3.id, second);
    await expiry(second);
    assert.equal(await claim(), null);
    const ended = await getSubmission(second);
    assert.deepEqual([ended.state, ended.verdict, ended.score], ['Finished', 'JE', null]);
    assert.equal(await finish(second, job3.lease), false);
  });
  await test('revision-pinning, administrative rejudge, duplicate finish and CE diagnostics', async () => {
    await asMember(admin);
    const original = await value("SELECT info FROM public.mambo_problems WHERE slug='MBO001'");
    const attribution = { source: 'Practice archive', author: 'MamboOJ editors' };
    await assert.rejects(() => saveProblem({ ...original, source: {} }, null, null, true), /tối đa 300/);
    const { difficulty, ...unrated } = original;
    const metadata = {
      rating: 800, cses_group: 'introductory', cses_id: '1068',
      en: { title: 'English title', statement: 'English statement' }
    };
    const updated = { ...unrated, ...attribution, ...metadata, title: 'Revised title' };
    await assert.rejects(() => updateRatedProblem({ ...updated, rating: 850 }), /Rating/);
    await assert.rejects(() => updateRatedProblem({ ...updated, rating: '800' }), /Rating/);
    await assert.rejects(() => updateRatedProblem({ ...updated, cses_group: 'unknown' }), /Nhóm bài CSES/);
    await assert.rejects(() => updateRatedProblem({ ...updated, en: { title: 123 } }), /Bản tiếng Anh/);
    assert.equal(await updateRatedProblem(updated), 2);
    const revised = await value("SELECT info FROM public.mambo_problems WHERE slug='MBO001'");
    assert.deepEqual(revised, updated);
    assert.equal((await getSubmission(first)).revision, 1);
    await asMember(bob);
    await rejectsPermission(() => value('SELECT public.mambo_rejudge($1)', [first]));
    await asMember(admin);
    await value('SELECT public.mambo_rejudge($1)', [first]);
    const pending = await getSubmission(first);
    assert.deepEqual([pending.state, pending.revision, pending.verdict, pending.compiler], ['Pending', 2, null, null]);
    assert.equal(await finish(first, previousLease), false);
    const job = await claim();
    assert.equal(job.id, first);
    assert.equal(job.cases.length, 7);
    assert.equal(await finish(first, job.lease, { ...result('CE', 0), diagnostic: 'compile fixture' }), true);
    assert.equal(await finish(first, job.lease), true);
    await asMember(alice);
    assert.equal((await value('SELECT public.mambo_source($1)', [first])).diagnostic, 'compile fixture');
    await asMember(bob);
    await rejectsPermission(() => value('SELECT public.mambo_source($1)', [first]));
  });

  let icpc, ioi;
  await test('admin groups and revisions, future contest visibility and registration rules', async () => {
    await asMember(admin);
    await assert.rejects(() => saveProblem(info, privateCases, { 1: 30, 2: 30, 3: 30 }, false), /tổng điểm/);
    await assert.rejects(() => saveProblem(info, privateCases.slice(0, 2), weights, false), /tổng điểm/);
    assert.equal(await saveProblem({ ...info, tests: privateCases }, privateCases, weights, false), 1);
    const publishedInfo = await value('SELECT info FROM public.mambo_problems WHERE slug=$1', [groupSlug]);
    assert.equal(Object.hasOwn(publishedInfo, 'tests'), false);
    const createContest = (title, mode, start, end, existing = null) =>
      value('SELECT public.mambo_save_contest($1,$2,$3::timestamptz,$4::timestamptz,$5,ARRAY[$6]::text[])',
        [existing, title, start.toISOString(), end.toISOString(), mode, groupSlug]);
    const hour = 3_600_000;
    const now = Date.now();
    icpc = await createContest('ICPC fixture', 'ICPC', new Date(now + hour), new Date(now + 3 * hour));
    await asMember(alice);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_contest_problems WHERE contest_id=$1', [icpc]), 0);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_problems WHERE slug=$1', [groupSlug]), 0);
    await assert.rejects(() => submit(alice, groupSlug, source, randomUUID(), icpc), /Bài không mở/);
    await asMember(admin);
    assert.equal(await createContest('ICPC live fixture', 'ICPC', new Date(now - hour),
      new Date(now + hour), icpc), icpc);
    ioi = await createContest('IOI fixture', 'IOI', new Date(now - hour), new Date(now + hour));
    await asMember(alice);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_problems WHERE slug=$1', [groupSlug]), 1);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_contest_problems WHERE contest_id=$1', [icpc]), 1);
    await assert.rejects(() => submit(alice, groupSlug), /kỳ thi/);
    await role('anon');
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_problems WHERE slug=$1', [groupSlug]), 0);
  });
  async function contestAttempt(user, contest, minute, verdict, score) {
    const id = await submit(user, groupSlug, source, randomUUID(), contest);
    const job = await claim();
    assert.equal(job.id, id);
    assert.deepEqual(job.weights, weights);
    assert.deepEqual(job.cases, privateCases);
    const passed = score === 100 ? [1, 2, 3] : score === 70 ? [1, 2] : score === 40 ? [1] : [];
    const groups = Object.entries(weights).map(([n, points]) => ({
      group_no: Number(n), score: passed.includes(Number(n)) ? points : 0
    }));
    assert.equal(await finish(id, job.lease, result(verdict, score, groups)), true);
    assert.deepEqual((await getSubmission(id)).groups, groups);
    if (minute === null) return id;
    // Advance fixture time using the contest start, without making the test sleep.
    await asOwner();
    await db.query(`UPDATE public.mambo_submissions s SET created_at=c.starts_at+$3::int*interval '1 minute'
       FROM public.mambo_contests c WHERE s.id=$1 AND c.id=$2`, [id, contest, minute]);
  }
  await test('ICPC first AC, 20-minute wrong attempts and no CE penalty', async () => {
    await contestAttempt(alice, icpc, 3, 'CE', 0);
    await contestAttempt(alice, icpc, 7, 'WA', 0);
    await contestAttempt(alice, icpc, 18, 'AC', 100);
    await contestAttempt(alice, icpc, 20, 'WA', 0);
    await contestAttempt(bob, icpc, 30, 'AC', 100);
    assert.deepEqual(await standings(icpc), [
      { user: bob, solved: 1, points: 1, penalty: 30, rank: 1 },
      { user: alice, solved: 1, points: 1, penalty: 38, rank: 2 }
    ]);
  });
  await test('IOI per-problem best score, private groups and profile statistics', async () => {
    await contestAttempt(alice, ioi, 4, 'WA', 40);
    await contestAttempt(alice, ioi, 8, 'WA', 70);
    await contestAttempt(alice, ioi, 12, 'WA', 40);
    await contestAttempt(bob, ioi, 14, 'AC', 100);
    assert.deepEqual(await standings(ioi), [
      { user: bob, solved: 1, points: 100, penalty: 0, rank: 1 },
      { user: alice, solved: 0, points: 70, penalty: 0, rank: 2 }
    ]);
    const stats = await value('SELECT public.mambo_stats($1)', [alice]);
    assert.ok(stats.solved.includes(groupSlug));
    assert.equal(Number(stats.verdicts.AC), 1);
  });
  await test('request retries stay idempotent and submission rate caps are removed', async () => {
    await asOwner();
    await db.exec("UPDATE public.mambo_submissions SET state='Finished' WHERE state IN ('Pending','Running')");
    const before = await value('SELECT count(*)::int FROM public.mambo_submissions WHERE user_id=$1', [rateUser]);
    const request = randomUUID();
    const first = await submit(rateUser, 'MBO001', source, request);
    assert.equal(await submit(rateUser, 'MBO001', source, request), first);
    for (let i = 0; i < 70; i++) {
      assert.ok(await submit(rateUser, 'MBO001', source));
      await asOwner();
      await db.query(`UPDATE public.mambo_submissions SET state='Finished',verdict='AC',score=100,finished_at=now()
        WHERE user_id=$1 AND state='Pending'`, [rateUser]);
    }
    await asOwner();
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_submissions WHERE user_id=$1', [rateUser]), before + 71);
  });
  await test('contest rating starts at zero, requires admin and finalizes once after the contest', async () => {
    const finalize = () => value('SELECT public.mambo_finalize_contest_rating($1)', [icpc]);
    const rating = id => value('SELECT rating FROM public.mambo_profiles WHERE id=$1', [id]);
    await asMember(alice);
    assert.equal(await rating(alice), 0);
    await rejectsPermission(finalize);
    await asMember(admin);
    await assert.rejects(finalize, /kỳ thi kết thúc/);
    await asOwner();
    await db.query("UPDATE public.mambo_contests SET ends_at=now()-interval '1 minute' WHERE id=$1", [icpc]);
    await asMember(admin);
    assert.equal(await finalize(), 2);
    assert.equal(await finalize(), 0);
    assert.equal(await rating(bob), 100);
    assert.equal(await rating(alice), 10);
    assert.equal(await rating(rateUser), 0);
    assert.equal(await rating(admin), 0);
    await asMember(alice);
    assert.deepEqual(await rows(`SELECT user_id,rating_before,rating_after,place::int FROM public.mambo_rating_history
      WHERE contest_id=$1 ORDER BY place`, [icpc]), [
      { user_id: bob, rating_before: 0, rating_after: 100, place: 1 },
      { user_id: alice, rating_before: 0, rating_after: 10, place: 2 },
    ]);
    await rejectsPermission(() => db.query('DELETE FROM public.mambo_rating_history WHERE user_id=$1', [alice]));
    await role('anon');
    await rejectsPermission(() => rows('SELECT * FROM public.mambo_rating_history'));
  });
  await test('virtual submissions are judged without changing official results, even after finalization', async () => {
    const official = await standings(ioi);
    await asOwner();
    await db.query("UPDATE public.mambo_contests SET ends_at=now() WHERE id=$1", [ioi]);
    const late = await contestAttempt(alice, ioi, null, 'AC', 100);
    const row = await getSubmission(late);
    assert.deepEqual([row.contest_id, row.is_virtual, row.verdict], [ioi, true, 'AC']);
    assert.deepEqual(await standings(ioi), official);
    await assert.rejects(() => submit(alice, 'MBO001', source, randomUUID(), ioi), /thời gian thi/);
    await rejectsPermission(() => submit(waitingMember, groupSlug, source, randomUUID(), ioi));

    const request = randomUUID();
    const pending = await submit(rateUser, groupSlug, source, request, ioi);
    await asMember(admin);
    assert.equal(await value('SELECT public.mambo_finalize_contest_rating($1)', [ioi]), 2);
    assert.deepEqual(await rows(`SELECT user_id,place::int FROM public.mambo_rating_history
      WHERE contest_id=$1 ORDER BY place`, [ioi]), [
      { user_id: bob, place: 1 }, { user_id: alice, place: 2 }
    ]);
    assert.equal(await submit(rateUser, groupSlug, source, request, ioi), pending);
    const job = await claim();
    assert.equal(job.id, pending);
    assert.equal(await finish(pending, job.lease, result('CE', 0)), true);
    const after = await contestAttempt(rateUser, icpc, null, 'AC', 100);
    assert.equal((await getSubmission(after)).is_virtual, true);
    assert.equal((await standings(icpc)).length, 2);
    assert.equal(await value('SELECT rating FROM public.mambo_profiles WHERE id=$1', [rateUser]), 0);
  });
  await test('archived contest problems remain hidden and closed to virtual submissions', async () => {
    await asMember(admin);
    await value('SELECT public.mambo_archive($1)', [groupSlug]);
    await asMember(alice);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_problems WHERE slug=$1', [groupSlug]), 0);
    await assert.rejects(() => submit(alice, groupSlug, source, randomUUID(), ioi), /Bài không mở/);
  });
  await test('TDDL submission permission follows both restricted prefixes', async () => {
    for (const slug of ['TDDL_THAI_QA', 'tddl26_QA']) {
      await asMember(admin);
      await saveProblem({...info, slug}, privateCases, weights, true);
      await rejectsPermission(() => submit(bob, slug));
      assert.ok(await submit(admin, slug));
    }
    await rejectsPermission(() => submit(bob, 'TDDL_NOT_FOUND_QA'));
  });
  await test('exam import is admin-only and compressed testsets require a compatible worker', async () => {
    const slug = 'NCT2627I_MATRAN';
    const input = gzipSync('1 1 1\n-3\n').toString('base64');
    const cases = [{ input, input_encoding: 'gzip-base64', expected: '-3\n', group_no: 1 }];
    const load = (tests = cases) => value('SELECT public.mambo_import_nct_problem($1,$2,$3,true)',
      [JSON.stringify({ ...info, slug }), JSON.stringify(tests), '{"1":100}']);
    await asMember(alice);
    await rejectsPermission(load);
    await asMember(admin);
    await assert.rejects(() => load([{ ...cases[0], input_encoding: 'other' }]), /dữ liệu test nén/);
    assert.equal(await load(), true);
    assert.equal(await load(), false);
    assert.deepEqual(await one(`SELECT (info->>'rating')::int AS rating, (info->>'points')::int AS points
      FROM public.mambo_problems WHERE slug=$1`, [slug]), { rating: 1600, points: 1600 });

    await asOwner();
    await db.exec("UPDATE public.mambo_submissions SET state='Finished' WHERE state IN ('Pending','Running')");
    const tester = randomUUID();
    await db.query('INSERT INTO auth.users(id) VALUES ($1)', [tester]);
    await db.query("UPDATE public.mambo_profiles SET enabled=true,banner_rank='orz' WHERE id=$1", [tester]);
    const packedId = await submit(tester, slug);
    const regularId = await submit(tester);
    const older = await claim();
    assert.equal(older.id, regularId);
    assert.equal(await finish(older.id, older.lease), true);
    assert.equal(await claim(), null);

    const claimId = randomUUID();
    const newer = await claim(claimId, { ...caps, _gzip_input_v1: '1' });
    assert.equal(newer.id, packedId);
    assert.equal(newer.limits.input_encoding, 'gzip-base64');
    assert.deepEqual(newer.cases, cases);
    assert.equal(await claim(claimId), null);
    assert.equal(await finish(newer.id, newer.lease), true);
  });
  await test('only admins and approved Orz members can read and submit NCT problems', async () => {
    const slug = 'NCT2627I_BTSTR';
    const orzMember = randomUUID(), unapprovedOrz = randomUUID(), tester = randomUUID();
    await asOwner();
    for (const id of [orzMember, unapprovedOrz, tester]) {
      await db.query('INSERT INTO auth.users(id) VALUES ($1)', [id]);
    }
    await db.query('UPDATE public.mambo_profiles SET enabled=true WHERE id IN ($1,$2)', [orzMember,tester]);

    await asMember(admin);
    const setRank = (id, rank) => value('SELECT public.mambo_set_banner_rank($1,$2)', [id,rank]);
    await setRank(orzMember,'orz');
    await setRank(unapprovedOrz,'orz');
    await setRank(tester,'tester');
    await saveProblem({...info,slug}, privateCases, weights, true);
    const contest = await value("SELECT public.mambo_save_contest(NULL,'Ranked practice',now()-interval '1 hour',now()+interval '1 hour','IOI',ARRAY[$1]::text[])", [slug]);
    const visible = () => value('SELECT count(*)::int FROM public.mambo_problems WHERE slug=$1', [slug]);
    const lineup = () => value('SELECT count(*)::int FROM public.mambo_contest_problems WHERE contest_id=$1', [contest]);
    assert.equal(await visible(), 1);
    assert.equal(await lineup(), 1);
    assert.ok(await submit(admin, slug));
    await role('anon');
    assert.equal(await visible(), 0);

    for (const id of [tester, unapprovedOrz]) {
      await asMember(id);
      assert.equal(await visible(), 0);
      assert.equal(await lineup(), 0);
      assert.equal(await value("SELECT count(*)::int FROM public.mambo_problems WHERE slug='MBO001'"), 1);
      await rejectsPermission(() => submit(id, slug, source, randomUUID(), contest));
    }

    await asMember(orzMember);
    assert.equal(await visible(), 1);
    assert.equal(await lineup(), 1);
    const request = randomUUID();
    const id = await submit(orzMember, slug, source, request, contest);
    assert.equal(await submit(orzMember, slug, source, request, contest), id);
    await asMember(tester);
    assert.deepEqual(await rows('SELECT id FROM public.mambo_submissions WHERE slug=$1', [slug]), []);

    await asMember(admin);
    await setRank(orzMember,null);
    await asMember(orzMember);
    assert.equal(await visible(), 0);
    assert.equal(await lineup(), 0);
    assert.deepEqual(await rows('SELECT id FROM public.mambo_submissions WHERE slug=$1', [slug]), [{id}]);
    await rejectsPermission(() => submit(orzMember, slug, source, request, contest));
  });
  if (process.env.MAMBO_NCT_II_PACKAGE) {
    await test('private NCT Lần II package imports in the local database', async () => {
      const bundle = JSON.parse(gunzipSync(await readFile(process.env.MAMBO_NCT_II_PACKAGE)));
      assert.equal(bundle.format,'mambo-nct-2627-ii-1');
      assert.equal(bundle.problems.length,4);
      await asOwner();
      await db.exec('BEGIN');
      try {
        await asMember(admin);
        for (const {info:metadata,cases,weights:groups,published} of bundle.problems) {
          assert.equal(published,false);
          const load=()=>value('SELECT public.mambo_import_nct_ii_problem($1,$2,$3,$4)',
            [JSON.stringify(metadata),JSON.stringify(cases),JSON.stringify(groups),published]);
          assert.equal(await load(),true);
          assert.equal(await load(),false);
          assert.deepEqual(await one(
            "SELECT (info->>'points')::int AS points,published,revision FROM public.mambo_problems WHERE slug=$1",
            [metadata.slug]),{points:metadata.points,published:false,revision:1});
        }
        await asOwner();
        assert.equal(await value("SELECT sum(jsonb_array_length(cases))::int FROM mambo_private.testsets WHERE slug LIKE 'NCT2627II_%'"),160);
      } finally {
        await db.exec('ROLLBACK');
        await asOwner();
      }
    });
  }
  await test('NCT Lần II import validates scoring, skips existing rows, and hides test data', async () => {
    const slug = 'NCT2627II_DIENMT';
    const expectedWeights = {1:40,2:40,3:20};
    const exams = Array.from({length:40}, (_,i) => ({
      input: gzipSync(`${i}\n`).toString('base64'),
      expected: `${i}\n`, group_no:i<16?1:i<32?2:3, input_encoding:'gzip-base64',
    }));
    const load = (metadata, cases=exams, groups=expectedWeights, publish=true) =>
      value('SELECT public.mambo_import_nct_ii_problem($1,$2,$3,$4)',
        [JSON.stringify(metadata),JSON.stringify(cases),JSON.stringify(groups),publish]);
    const visible = () => value('SELECT count(*)::int FROM public.mambo_problems WHERE slug=$1', [slug]);
    const orz = randomUUID();
    await asOwner();
    await db.query('INSERT INTO auth.users(id) VALUES ($1)', [orz]);
    await db.query("UPDATE public.mambo_profiles SET enabled=true,banner_rank='orz' WHERE id=$1", [orz]);
    await asMember(alice);
    await rejectsPermission(() => load({...info,slug}));
    await asMember(admin);
    await assert.rejects(() => load({...info,slug:'NCT2627I_BTSTR'}), /Mã bài NCT Lần II/);
    await assert.rejects(() => load({...info,slug},exams,{1:100}), /Nhóm điểm/);
    await assert.rejects(() => load({...info,slug},exams.slice(1)), /Số lượng test/);
    const original = {...info,slug,rating:1300};
    assert.equal(await load(original), true);
    assert.equal(await load({...original,title:'Do not replace'},exams,expectedWeights,false), false);
    const stored = await one('SELECT info,published,revision FROM public.mambo_problems WHERE slug=$1',[slug]);
    assert.equal(stored.info.title, original.title);
    assert.equal(stored.info.points, 6);
    assert.equal(stored.info.rating, undefined);
    assert.equal(stored.info.cases, undefined);
    assert.equal(stored.published, true);
    assert.equal(stored.revision, 1);
    const contest = await value("SELECT public.mambo_save_contest(NULL,'NCT II access fixture',now()-interval '1 hour',now()+interval '1 hour','IOI',ARRAY[$1]::text[])", [slug]);
    const lineup = () => value('SELECT count(*)::int FROM public.mambo_contest_problems WHERE contest_id=$1', [contest]);
    await asMember(alice);
    assert.equal(await visible(), 0);
    assert.equal(await lineup(), 0);
    await rejectsPermission(() => submit(alice,slug));
    await asMember(orz);
    assert.equal(await visible(), 1);
    assert.equal(await lineup(), 1);
    await rejectsPermission(() => rows('SELECT cases FROM mambo_private.testsets WHERE slug=$1', [slug]));
    await asOwner();
    await db.exec("UPDATE public.mambo_submissions SET state='Finished' WHERE state IN ('Pending','Running')");
    const submission=await submit(orz,slug);
    const oldCaps={...caps,_gzip_input_v1:'1'};
    assert.equal(await claim(randomUUID(),oldCaps),null);
    const assigned=await claim(randomUUID(),{...oldCaps,_nct_ii_scoring_v1:'1'});
    assert.equal(assigned.id,submission);
    assert.equal(await finish(assigned.id,assigned.lease),true);
    await asMember(alice);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_submissions WHERE id=$1',[submission]),0);
    await asOwner();
    assert.deepEqual(await one('SELECT cases,weights FROM mambo_private.testsets WHERE slug=$1',[slug]),
      {cases:exams,weights:expectedWeights});
    await db.query("UPDATE public.mambo_submissions SET state='Finished' WHERE id=$1",[submission]);
  });
  await test('8 outstanding per member, 64 overall, including running jobs and rejudges', async () => {
    await asOwner();
    await db.exec("UPDATE public.mambo_submissions SET state='Finished' WHERE state IN ('Pending','Running')");
    const users = Array.from({length:9}, () => randomUUID());
    for (const id of users) {
      await db.query('INSERT INTO auth.users(id) VALUES ($1)', [id]);
      await db.query('UPDATE public.mambo_profiles SET enabled=true WHERE id=$1', [id]);
    }
    async function seedPending(user, count) {
      await db.query(`INSERT INTO public.mambo_submissions(user_id,slug,revision,language,created_at)
        SELECT $1,'MBO001',1,'cpp17',now()-interval '2 hours' FROM generate_series(1,$2::int)`, [user,count]);
    }
    await seedPending(users[0], 7);
    const request = randomUUID();
    const eighth = await submit(users[0], 'MBO001', source, request);
    await asOwner();
    await db.query("UPDATE public.mambo_submissions SET state='Running' WHERE id=$1", [eighth]);
    await assert.rejects(() => submit(users[0]), /8 bài/);
    await asOwner();
    for (const user of users.slice(1,8)) await seedPending(user, 8);
    assert.equal(await submit(users[0], 'MBO001', source, request), eighth);
    await assert.rejects(() => submit(users[8]), /64 bài/);
    await asOwner();
    await db.query("UPDATE public.mambo_submissions SET state='Finished' WHERE id=$1", [eighth]);
    assert.ok(await submit(users[8]));
    await asMember(admin);
    await assert.rejects(() => value('SELECT public.mambo_rejudge($1)', [eighth]), /64 bài/);
  });
  await test('admin submissions are judged before older member submissions', async () => {
    await asOwner();
    await db.exec("UPDATE public.mambo_submissions SET state='Finished' WHERE state IN ('Pending','Running')");
    const member = randomUUID();
    await db.query('INSERT INTO auth.users(id) VALUES ($1)', [member]);
    await db.query('UPDATE public.mambo_profiles SET enabled=true WHERE id=$1', [member]);
    const oldest = await submit(member, 'MBO001');
    const adminFirst = await submit(admin, 'MBO001');
    const newest = await submit(member, 'MBO001');

    const job1 = await claim();
    assert.equal(job1.id, adminFirst);
    assert.equal(await finish(adminFirst, job1.lease), true);
    const job2 = await claim();
    assert.equal(job2.id, oldest);
    assert.equal(await finish(oldest, job2.lease), true);
    const job3 = await claim();
    assert.equal(job3.id, newest);
    assert.equal(await finish(newest, job3.lease), true);
    assert.equal(await claim(), null);
  });
  await test('submission cooldown enforces only the 15 second interval', async () => {
    await asOwner();
    await db.exec("UPDATE public.mambo_submissions SET state='Finished' WHERE state IN ('Pending','Running')");
    const guardUser = randomUUID();
    await db.query('INSERT INTO auth.users(id) VALUES ($1)', [guardUser]);
    await db.query('UPDATE public.mambo_profiles SET enabled=true WHERE id=$1', [guardUser]);
    await db.query(`UPDATE mambo_private.submission_policy
      SET enabled=true, min_interval_seconds=15, duplicate_window_seconds=300,
          max_per_minute=6, max_per_hour=60, strike_window_seconds=3600,
          strike_limit=3, lock_minutes=15 WHERE singleton`);
    const request = randomUUID();
    const first = await submit(guardUser, 'MBO001', 'int main(){return 0;}', request);
    assert.equal(await submit(guardUser, 'MBO001', 'int main(){return 0;}', request), first);
    await assert.rejects(() => submit(guardUser, 'MBO001', 'int main(){return 1;}'), /chờ \d+ giây/);
    await asOwner();
    const guard = await one('SELECT * FROM mambo_private.submission_guard WHERE user_id=$1', [guardUser]);
    assert.deepEqual([guard.locked_until, guard.strikes, guard.blocked_count], [null, 0, 0]);
    await db.query("UPDATE mambo_private.submission_guard SET last_submitted_at=now()-interval '16 seconds' WHERE user_id=$1", [guardUser]);
    // Duplicate-source rejection is gone: the same source is accepted again.
    assert.ok(await submit(guardUser, 'MBO001', 'int main(){return 0;}'));
    await asOwner();
    await db.query("UPDATE mambo_private.submission_guard SET last_submitted_at=now()-interval '16 seconds' WHERE user_id=$1", [guardUser]);
    // The per-minute and per-hour caps are gone too.
    assert.ok(await submit(guardUser, 'MBO001', 'int main(){return 2;}'));
    await asMember(guardUser);
    const status = await value('SELECT public.mambo_submit_status()');
    assert.equal(status.enabled, true);
    assert.equal(status.locked_until, null);
    assert.equal(status.strikes, 0);
    await asOwner();
    await db.query(`UPDATE mambo_private.submission_policy
      SET min_interval_seconds=0, duplicate_window_seconds=0, strike_limit=100 WHERE singleton`);
  });
  await test('rating backfill rescales completed attempts and reranks practice standings', async () => {
    const slug = 'CSES1665';
    // Simulate a row imported before the rating migration.
    await asOwner();
    await db.exec('ALTER TABLE public.mambo_problems DISABLE TRIGGER sync_problem_points');
    await asMember(admin);
    await saveProblem({ ...info, slug }, privateCases, weights, true);
    await asOwner();
    await db.exec('ALTER TABLE public.mambo_problems ENABLE TRIGGER sync_problem_points');
    const partial = randomUUID();
    const solved = randomUUID();
    await db.query('INSERT INTO auth.users(id) VALUES ($1),($2)', [partial, solved]);
    await db.query('UPDATE public.mambo_profiles SET enabled=true WHERE id IN ($1,$2)', [partial, solved]);
    await db.query(`
      INSERT INTO public.mambo_submissions(user_id,slug,revision,language,state,verdict,score) VALUES
      ($1,$3,1,'cpp17','Finished','WA',50),
      ($2,'MBO001',1,'cpp17','Finished','AC',100)
    `, [partial, solved, slug]);

    async function contenders() {
      const entries = await standings(null);
      return entries.filter(row => [partial, solved].includes(row.user)).map(row => [row.user, row.points]);
    }

    assert.deepEqual(await contenders(), [[solved, 800], [partial, 50]]);
    await asOwner();
    const migration = await readFile(join(root, 'db', '034_problem_ratings.sql'), 'utf8');
    await db.exec(migration);

    const problem = await one('SELECT info, revision FROM public.mambo_problems WHERE slug=$1', [slug]);
    assert.deepEqual([problem.info.rating, problem.info.points, problem.revision], [2300, 2300, 1]);
    assert.equal(await value(`SELECT count(*)::int FROM public.mambo_problem_catalogs c,
      jsonb_array_elements(c.entries) e
      WHERE NOT (e ? 'rating') OR e->'points' IS DISTINCT FROM e->'rating'`), 0);
    assert.equal(await value("SELECT mambo_private.catalog_problem_rating('TDDL26_GIFTCOUNT')"), 1800);
    const attempt = await one('SELECT score::int, revision, verdict FROM public.mambo_submissions WHERE user_id=$1', [partial]);
    assert.deepEqual(attempt, { score: 50, revision: 1, verdict: 'WA' });
    assert.deepEqual(await contenders(), [[partial, 1150], [solved, 800]]);
    assert.equal((await value('SELECT public.mambo_profile_activity($1)', [partial])).points, 1150);

    await asMember(admin);
    await updateRatedProblem({ ...problem.info, rating: 2400, points: 1 });
    assert.deepEqual(await contenders(), [[partial, 1200], [solved, 800]]);
    await asOwner();
    const removal = await readFile(join(root, 'db', '042_remove_cses.sql'), 'utf8');
    await db.exec(removal);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_problems WHERE slug=$1', [slug]), 0);
    assert.equal(await value('SELECT count(*)::int FROM mambo_private.testsets WHERE slug=$1', [slug]), 0);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_submissions WHERE slug=$1', [slug]), 0);
    await asMember(admin);
    assert.deepEqual(await contenders(), [[solved, 800]]);
  });

  await test('problem tags stay private across all read paths until every associated contest ends', async () => {
    const slug = 'TAG_EMBARGO_TEST';
    const unlinkedExam = 'NCT9999I_TAG_TEST';
    const catalogSlug = 'TDDL26_NDUNG_A';
    const readTags = (slugs, forEdit = false) =>
      rows('SELECT * FROM public.mambo_problem_tags($1::text[],$2) ORDER BY slug', [slugs, forEdit]);
    await asMember(admin);
    await saveProblem({...info, slug, tags:['dp','kmp']}, privateCases, weights, true);
    await saveProblem({...info, slug:unlinkedExam, tags:['string']}, privateCases, weights, true);
    const slugs = [slug, unlinkedExam, 'MBO003', catalogSlug];

    await role('anon');
    await rejectsPermission(() => readTags(slugs));
    await asMember(bob);
    await rejectsPermission(() => rows('SELECT * FROM mambo_private.problem_tags'));
    assert.deepEqual(await readTags(slugs), [
      {slug:'MBO003',tags:['string','kmp']}, {slug,tags:['dp','kmp']},
    ]);
    assert.deepEqual(await value('SELECT info->\'tags\' FROM public.mambo_problems WHERE slug=$1', [slug]), []);
    await asMember(admin);
    assert.deepEqual(await readTags([catalogSlug]), [{slug:catalogSlug,tags:['string','dp','greedy','counting']}]);
    assert.equal(await value(`SELECT count(*)::int FROM public.mambo_problem_catalogs c,
      jsonb_array_elements(c.entries) e WHERE e->'tags' <> '[]'::jsonb`), 0);

    await asOwner();
    const [past, active, future] = [randomUUID(), randomUUID(), randomUUID()];
    await db.query(`INSERT INTO public.mambo_contests(id,title,starts_at,ends_at,mode) VALUES
      ($1,'Finished',now()-interval '3 days',now()-interval '2 days','ICPC'),
      ($2,'Live',now()-interval '1 day',now()+interval '1 day','ICPC'),
      ($3,'Scheduled',now()+interval '1 day',now()+interval '2 days','ICPC')`, [past, active, future]);
    await db.query('INSERT INTO public.mambo_contest_problems VALUES ($1,$4,1),($2,$4,1),($3,$4,1),($1,$5,2)',
      [past, active, future, slug, unlinkedExam]);
    await asMember(bob);
    assert.deepEqual(await readTags([slug], true), []);
    assert.deepEqual(await readTags([unlinkedExam]), [{slug:unlinkedExam,tags:['string']}]);
    assert.deepEqual(await value('SELECT info->\'tags\' FROM public.mambo_problems WHERE slug=$1', [slug]), []);
    await asMember(admin);
    assert.deepEqual(await readTags([slug]), []);
    assert.deepEqual(await readTags([slug], true), [{slug,tags:['dp','kmp']}]);
    const revision = await updateRatedProblem({...info, slug, rating:1200, tags:['kmp','string']});
    assert.equal(revision, 2);

    await asOwner();
    await db.query("UPDATE public.mambo_contests SET ends_at=now()-interval '1 second' WHERE id=$1", [active]);
    await asMember(bob);
    assert.deepEqual(await readTags([slug]), []);
    await asOwner();
    await db.query("UPDATE public.mambo_contests SET starts_at=now()-interval '1 hour', ends_at=now() WHERE id=$1", [future]);
    await asMember(bob);
    assert.deepEqual(await readTags([slug]), [{slug,tags:['kmp','string']}]);
  });

  await test('DTQG aggregate contest includes all 95 problems and exceeds the old 50-problem cap', async () => {
    const timeouts = await rows(`SELECT p.proname, c.cfg FROM pg_proc p
      CROSS JOIN LATERAL unnest(p.proconfig) c(cfg)
      WHERE p.oid IN (
        'mambo_private.save_problem(jsonb,jsonb,jsonb,boolean)'::regprocedure,
        'public.mambo_save_problem(jsonb,jsonb,jsonb,boolean)'::regprocedure,
        'public.mambo_save_rated_problem(jsonb,jsonb,jsonb,boolean)'::regprocedure
      ) AND c.cfg LIKE 'statement_timeout=%'`);
    assert.equal(timeouts.length, 3);
    const counts = [6, 6, 6, 6, 3, 6, 3, 6, 6, 8, 6, 6, 6, 3, 6, 6, 6];
    const dtqgSlugs = counts.flatMap((count, index) => Array.from({ length: count }, (_, offset) =>
      `DTQG2627_${String(index + 1).padStart(2, '0')}${String.fromCharCode(65 + offset)}`));
    assert.equal(dtqgSlugs.length, 95);
    await asOwner();
    await db.query(`INSERT INTO public.mambo_problems(slug,info,published)
      SELECT slug,'{"title":"DTQG fixture"}'::jsonb,true FROM unnest($1::text[]) slug`, [dtqgSlugs]);
    await asMember(bob);
    await rejectsPermission(() => value('SELECT public.mambo_sync_dtqg_contest()'));
    await asMember(admin);
    const contestId = await value('SELECT public.mambo_sync_dtqg_contest()');
    const contest = await one('SELECT title,mode,starts_at,ends_at FROM public.mambo_contests WHERE id=$1', [contestId]);
    assert.equal(contest.title, 'Đề Chọn ĐTQG 26 - 27 (Phần I)');
    assert.equal(contest.mode, 'IOI');
    assert.ok(Date.parse(contest.starts_at) <= Date.now() && Date.parse(contest.ends_at) > Date.now());
    const lineup = await rows('SELECT slug,position FROM public.mambo_contest_problems WHERE contest_id=$1 ORDER BY position', [contestId]);
    assert.deepEqual(lineup.map(row => row.slug), dtqgSlugs);
    assert.equal(await value('SELECT public.mambo_sync_dtqg_contest()'), contestId);
    assert.equal(await value("SELECT count(*)::int FROM public.mambo_contests WHERE title='Đề Chọn ĐTQG 26 - 27 (Phần I)'"), 1);
    const second = await value('SELECT public.mambo_save_contest(NULL,$1,now()+interval \'1 hour\',now()+interval \'2 hours\',\'IOI\',$2::text[])',
      ['DTQG aggregate 95', dtqgSlugs]);
    assert.equal(await value('SELECT count(*)::int FROM public.mambo_contest_problems WHERE contest_id=$1', [second]), 95);
  });
  await test('manual problem rejudge covers every page and respects admission, leases and revision snapshots', async () => {
    const slug = 'QA-REJUDGE';
    const bulk = (count=null, revision=null) =>
      value('SELECT public.mambo_rejudge_problem($1,$2,$3)', [slug,count,revision]);
    await asOwner();
    await db.exec("UPDATE public.mambo_submissions SET state='Finished' WHERE state IN ('Pending','Running')");
    await asMember(admin);
    await saveProblem({...info,slug}, privateCases, weights, true);
    assert.deepEqual(await bulk(), {total:0,revision:1});
    await asOwner();
    await db.query(`WITH added AS (
      INSERT INTO public.mambo_submissions(user_id,slug,revision,language,state,verdict,score,created_at)
      SELECT $1,$2,1,'cpp17','Finished','AC',100,now()-interval '3 hours' FROM generate_series(1,105)
      RETURNING id,user_id)
      INSERT INTO mambo_private.jobs(id,user_id,request_id,source)
      SELECT id,user_id,gen_random_uuid(),'saved source' FROM added`, [alice,slug]);
    const active=await submit(admin,slug);
    const original=await claim();
    assert.equal(original.id,active);
    const pending=await submit(bob,slug);
    await asMember(admin);
    const updated=[{group_no:1,input:'42',expected:'42'}];
    await saveProblem({...info,slug}, updated, {1:100}, true);
    assert.deepEqual(await bulk(),{total:107,revision:2});
    await asOwner();
    assert.equal(await value('SELECT count(*)::int FROM mambo_private.jobs WHERE rejudge_revision IS NOT NULL'),0);
    assert.equal((await getSubmission(active)).state,'Running');
    await role('anon');
    await rejectsPermission(()=>bulk(107,2));
    await asMember(alice);
    await rejectsPermission(()=>bulk());
    await rejectsPermission(()=>bulk(107,2));
    await asMember(admin);
    await assert.rejects(()=>bulk(106,2),/xác nhận lại/);
    await assert.rejects(()=>bulk(107,1),/xác nhận lại/);
    assert.deepEqual(await bulk(107,2),{total:107,revision:2});
    await bulk(107,2);
    assert.equal(await finish(active,original.lease),false);
    assert.equal((await getSubmission(pending)).revision,2);
    await asOwner();
    assert.equal(await value('SELECT count(*)::int FROM mambo_private.jobs WHERE rejudge_revision=2'),105);
    assert.equal(await value("SELECT count(*)::int FROM public.mambo_submissions WHERE state='Pending'"),2);
    await asMember(admin);
    await saveProblem({...info,slug}, privateCases, weights, true);
    const seen=new Set();
    for(let i=0;i<107;i++){
      if(i===2)assert.equal(await claim(randomUUID(),{py3:'only'}),null);
      const ticket=randomUUID();
      const job=await claim(ticket);
      assert.equal(job.slug,slug);
      assert.deepEqual(job.cases,updated);
      if(i===0)assert.equal(job.id,active);
      if(i===1)assert.equal(job.id,pending);
      if(i===2)assert.deepEqual(await claim(ticket),job);
      if(i>=2)assert.equal(job.source,'saved source');
      assert.equal(await finish(job.id,job.lease,result('WA',0)),true);
      seen.add(job.id);
    }
    assert.equal(seen.size,107);
    assert.equal(await claim(),null);
    await asOwner();
    assert.equal(await value("SELECT count(*)::int FROM public.mambo_submissions WHERE slug=$1 AND revision=2 AND verdict='WA'",[slug]),107);
  });
  await test('NCT III revision 2 preserves production per-case weights on claim and rejudge', async () => {
    const slug='NCT2627III_MARBLE';
    await asOwner();
    await db.query('INSERT INTO public.mambo_problems(slug,info,published,revision) VALUES ($1,$2,true,2)',[slug,JSON.stringify({...info,slug,tags:[]})]);
    await db.query(`INSERT INTO mambo_private.testsets(slug,revision,limits,cases,weights)
      VALUES ($1,2,'{"memory_mb":256}',$2,'{"1":100}')`,[slug,JSON.stringify([
        {input:'1',expected:'1',group_no:1,case_weight:98},{input:'2',expected:'2',group_no:1}])]);
    const id=await submit(admin,slug);
    for(const pass of [1,2]){
      if(pass===2){
        await asMember(admin);
        await value('SELECT public.mambo_rejudge_problem($1,1,2)',[slug]);
      }
      const job=await claim();
      assert.equal(job.id,id);
      assert.deepEqual(job.cases.map(c=>c.group_no),[1,2]);
      assert.deepEqual(job.weights,{1:98,2:2});
      assert.equal(await finish(id,job.lease),true);
    }
  });
}

try {
  await exercise();
  console.log('Passed ' + checks + ' PostgreSQL checks (in memory, single connection).');
} finally {
  await db.close();
}
