"""Starts an isolated PostgreSQL fixture; never uses production credentials or rows."""
import os
import shutil
import subprocess
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = Path(os.environ.get('LIKES_MIGRATION') or next(iter(sorted((ROOT / 'drizzle/migrations').glob('*_poll_likes.sql'))), ''))
BASE = Path('/tmp/versa-poll-likes')
SOCK = BASE / 'socket'
PORT = '55450'
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
CMD = ['psql', '-h', str(SOCK), '-p', PORT, '-U', 'postgres', '-d', 'postgres', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1']
MEMBER = '00000000-0000-0000-0000-000000000001'
ADMIN = '00000000-0000-0000-0000-000000000002'
CLIENT = '00000000-0000-0000-0000-000000000003'
OTHER = '00000000-0000-0000-0000-000000000004'
BRAND = '10000000-0000-0000-0000-000000000001'
FOCUS = '10000000-0000-0000-0000-000000000002'
P_OPEN, P_QUIET, P_INACTIVE, P_FOCUS, P_BRAND, P_FLAMES = ('20000000-0000-0000-0000-00000000000%d' % i for i in range(1, 7))
MISSING = '20000000-0000-0000-0000-0000000000ff'


def server_command(args):
    command = ['runuser', '-u', 'nobody', '--', *args] if os.geteuid() == 0 else args
    result = subprocess.run(command, capture_output=True, text=True, env=ENV)
    if result.returncode:
        raise AssertionError(result.stderr)


def sql(text, role=None, uid=MEMBER, fails=None):
    if role:
        text = f"SET ROLE {role}; SET request.jwt.claim.sub='{uid}'; " + text
    result = subprocess.run(CMD, input=text, text=True, capture_output=True, env=ENV)
    if fails:
        assert result.returncode and fails in result.stderr, result.stderr
        return ''
    if result.returncode:
        raise AssertionError(result.stderr)
    return result.stdout.strip()


def likes(polls, uid=MEMBER, role='authenticated'):
    ids = ','.join(f"'{p}'" for p in polls)
    return sql(f"SELECT poll_id, like_count, liked FROM public.get_poll_likes(ARRAY[{ids}]::uuid[]) ORDER BY poll_id", role=role, uid=uid)


def set_like(poll, liked, uid=MEMBER, **kw):
    return sql(f"SELECT * FROM public.set_poll_like('{poll}', {'true' if liked else 'false'})", role='authenticated', uid=uid, **kw)


def stored(poll, reaction='like'):
    return sql(f"SELECT count(*) FROM poll_reactions WHERE poll_id='{poll}' AND reaction='{reaction}'")


class PollLikes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        shutil.rmtree(BASE, ignore_errors=True)
        SOCK.mkdir(parents=True)
        if os.geteuid() == 0:
            os.chown(BASE, 65534, 65534)
            os.chown(SOCK, 65534, 65534)
        server_command(['initdb', '-D', str(BASE / 'data'), '-U', 'postgres', '-A', 'trust'])
        server_command(['pg_ctl', '-D', str(BASE / 'data'), '-l', str(BASE / 'log'), '-o', f'-k {SOCK} -p {PORT} -c listen_addresses=', '-w', 'start'])
        # The fixture mirrors the live state before this change, including the flame button's rules.
        sql(f"""
        CREATE SCHEMA auth; CREATE TYPE app_role AS ENUM ('admin','user','creator','brand_client');
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
        CREATE FUNCTION public.has_role(uuid,app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='{ADMIN}'::uuid AND $2='admin' $$;
        CREATE FUNCTION public.is_campaign_client(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='{CLIENT}'::uuid AND $2='{BRAND}'::uuid $$;
        CREATE TABLE poll_campaigns(id uuid, campaign_type text);
        GRANT SELECT ON poll_campaigns TO anon, authenticated;
        INSERT INTO poll_campaigns VALUES ('{BRAND}','brand'),('{FOCUS}','focus_group');
        CREATE TABLE polls(id uuid PRIMARY KEY, is_active boolean, campaign_id uuid, baseline_votes_a int DEFAULT 500, baseline_votes_b int DEFAULT 20, weight_score int DEFAULT 7);
        GRANT SELECT ON polls TO anon, authenticated;
        ALTER TABLE polls ENABLE ROW LEVEL SECURITY;
        CREATE POLICY "Public can view non-focus-group active polls" ON polls FOR SELECT USING (is_active = true AND (campaign_id IS NULL OR NOT EXISTS (
          SELECT 1 FROM poll_campaigns pc WHERE pc.id = polls.campaign_id AND pc.campaign_type = 'focus_group')));
        INSERT INTO polls(id,is_active,campaign_id) VALUES ('{P_OPEN}',true,NULL),('{P_QUIET}',true,NULL),('{P_INACTIVE}',false,NULL),
          ('{P_FOCUS}',true,'{FOCUS}'),('{P_BRAND}',true,'{BRAND}'),('{P_FLAMES}',true,NULL);
        CREATE TABLE votes(id uuid DEFAULT gen_random_uuid(), poll_id uuid, user_id uuid, choice text);
        INSERT INTO votes(poll_id,user_id,choice) VALUES ('{P_OPEN}','{MEMBER}','A'),('{P_OPEN}','{OTHER}','B');
        CREATE TABLE users(id uuid, points int DEFAULT 40, ask_credits int DEFAULT 3);
        INSERT INTO users(id) VALUES ('{MEMBER}'),('{OTHER}');
        CREATE TABLE poll_reactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), poll_id uuid NOT NULL, user_id uuid NOT NULL,
          reaction text NOT NULL DEFAULT 'fire', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (poll_id, user_id, reaction));
        GRANT SELECT, INSERT, DELETE ON poll_reactions TO authenticated; GRANT SELECT ON poll_reactions TO anon;
        ALTER TABLE poll_reactions ENABLE ROW LEVEL SECURITY;
        CREATE POLICY "Owners and admins can view reactions" ON poll_reactions FOR SELECT TO authenticated
          USING (user_id = (SELECT auth.uid()) OR (SELECT has_role((SELECT auth.uid()), 'admin'::app_role)));
        CREATE POLICY "Users can add own reactions" ON poll_reactions FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
        CREATE POLICY "Users can remove own reactions" ON poll_reactions FOR DELETE TO authenticated USING (user_id = auth.uid());
        CREATE FUNCTION public.get_poll_reaction_count(_poll_id uuid, _reaction text DEFAULT 'fire') RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
          AS $$ SELECT count(*)::int FROM public.poll_reactions WHERE poll_id = _poll_id AND reaction = _reaction AND auth.uid() IS NOT NULL $$;
        REVOKE ALL ON FUNCTION public.get_poll_reaction_count(uuid,text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.get_poll_reaction_count(uuid,text) TO authenticated;
        -- historical flames: three people on one question
        INSERT INTO poll_reactions(poll_id,user_id,reaction) VALUES ('{P_FLAMES}','{MEMBER}','fire'),('{P_FLAMES}','{OTHER}','fire'),('{P_FLAMES}',gen_random_uuid(),'fire');
        """)
        cls.before = sql("SELECT (SELECT count(*) FROM votes), (SELECT sum(points)+sum(ask_credits) FROM users), (SELECT sum(weight_score)+sum(baseline_votes_a) FROM polls)")
        sql(MIGRATION.read_text())

    @classmethod
    def tearDownClass(cls):
        server_command(['pg_ctl', '-D', str(BASE / 'data'), '-m', 'immediate', 'stop'])

    def setUp(self):
        sql("DELETE FROM poll_reactions WHERE reaction='like'")

    def test_like_and_unlike_are_reflected_in_count_and_state(self):
        self.assertEqual(set_like(P_OPEN, True), '1|t')
        self.assertEqual(set_like(P_OPEN, True, uid=OTHER), '2|t')
        self.assertEqual(likes([P_OPEN]), f'{P_OPEN}|2|t')
        self.assertEqual(set_like(P_OPEN, False), '1|f')
        self.assertEqual(likes([P_OPEN]), f'{P_OPEN}|1|f')
        self.assertEqual(likes([P_OPEN], uid=OTHER), f'{P_OPEN}|1|t')

    def test_repeated_likes_and_unlikes_never_change_the_count_twice(self):
        for _ in range(5):
            self.assertEqual(set_like(P_OPEN, True), '1|t')
        self.assertEqual(stored(P_OPEN), '1')
        for _ in range(3):
            self.assertEqual(set_like(P_OPEN, False), '0|f')
        self.assertEqual(stored(P_OPEN), '0')

    def test_simultaneous_likes_from_several_devices_store_one_like(self):
        with ThreadPoolExecutor(8) as pool:
            results = list(pool.map(lambda _: set_like(P_OPEN, True), range(16)))
        self.assertEqual(set(results), {'1|t'})
        self.assertEqual(stored(P_OPEN), '1')
        with ThreadPoolExecutor(8) as pool:   # like and unlike racing: the stored state is always 0 or 1
            list(pool.map(lambda i: set_like(P_OPEN, i % 2 == 0), range(16)))
        self.assertIn(stored(P_OPEN), ('0', '1'))
        self.assertEqual(likes([P_OPEN]) or f'{P_OPEN}|0|f', f"{P_OPEN}|{stored(P_OPEN)}|{'t' if stored(P_OPEN) == '1' else 'f'}")

    def test_a_direct_second_like_is_refused_by_the_database(self):
        set_like(P_OPEN, True)
        sql(f"INSERT INTO poll_reactions(poll_id,user_id,reaction) VALUES ('{P_OPEN}','{MEMBER}','like')", role='authenticated', fails='duplicate key')

    def test_signed_out_visitors_read_counts_but_cannot_like(self):
        set_like(P_OPEN, True)
        self.assertEqual(likes([P_OPEN, P_QUIET], role='anon', uid=''), f'{P_OPEN}|1|f')
        sql(f"SELECT * FROM public.set_poll_like('{P_OPEN}', true)", role='anon', uid='', fails='permission denied')
        sql(f"INSERT INTO poll_reactions(poll_id,user_id,reaction) VALUES ('{P_OPEN}','{OTHER}','like')", role='anon', uid='', fails='permission denied')

    def test_questions_without_likes_are_simply_absent(self):
        self.assertEqual(likes([P_QUIET, MISSING]), '')

    def test_historical_flames_are_kept_and_never_counted_as_likes(self):
        self.assertEqual(stored(P_FLAMES, 'fire'), '3')
        self.assertEqual(likes([P_FLAMES]), '')
        self.assertEqual(set_like(P_FLAMES, True), '1|t')
        self.assertEqual(set_like(P_FLAMES, False), '0|f')
        self.assertEqual(stored(P_FLAMES, 'fire'), '3')

    def test_hidden_questions_cannot_be_liked_or_counted_by_members(self):
        for poll in (P_INACTIVE, P_FOCUS, MISSING):
            set_like(poll, True, fails='Question not available')
            sql(f"INSERT INTO poll_reactions(poll_id,user_id,reaction) VALUES ('{poll}','{MEMBER}','like')", role='authenticated', fails='row-level security')
        sql(f"INSERT INTO poll_reactions(poll_id,user_id,reaction) VALUES ('{P_INACTIVE}','{OTHER}','like'),('{P_FOCUS}','{OTHER}','like')")
        self.assertEqual(likes([P_INACTIVE, P_FOCUS]), '')
        self.assertEqual(likes([P_INACTIVE, P_FOCUS], role='anon', uid=''), '')
        self.assertEqual(likes([P_INACTIVE], uid=ADMIN), f'{P_INACTIVE}|1|f')   # admin reporting keeps its reach

    def test_nobody_can_like_for_someone_else_or_save_another_kind(self):
        sql(f"INSERT INTO poll_reactions(poll_id,user_id,reaction) VALUES ('{P_OPEN}','{OTHER}','like')", role='authenticated', fails='row-level security')
        sql(f"INSERT INTO poll_reactions(poll_id,user_id,reaction) VALUES ('{P_OPEN}','{MEMBER}','love')", role='authenticated', fails='row-level security')

    def test_who_liked_stays_private(self):
        set_like(P_OPEN, True, uid=OTHER)
        self.assertEqual(sql(f"SELECT count(*) FROM poll_reactions WHERE poll_id='{P_OPEN}'", role='authenticated'), '0')
        self.assertEqual(sql(f"SELECT count(*) FROM poll_reactions", role='anon', uid=''), '0')
        self.assertEqual(sql("SELECT pg_get_function_result('public.get_poll_likes(uuid[])'::regprocedure)"), 'TABLE(poll_id uuid, like_count integer, liked boolean)')
        self.assertEqual(sql("SELECT pg_get_function_result('public.set_poll_like(uuid,boolean)'::regprocedure)"), 'TABLE(like_count integer, liked boolean)')

    def test_published_app_flame_button_keeps_working(self):
        # exactly what the currently published app sends
        sql(f"INSERT INTO poll_reactions(poll_id,user_id,reaction) VALUES ('{P_OPEN}','{MEMBER}','fire')", role='authenticated')
        self.assertEqual(sql(f"SELECT public.get_poll_reaction_count('{P_OPEN}','fire')", role='authenticated'), '1')
        self.assertEqual(sql(f"SELECT count(*) FROM poll_reactions WHERE poll_id='{P_OPEN}' AND user_id='{MEMBER}' AND reaction='fire'", role='authenticated'), '1')
        self.assertEqual(likes([P_OPEN]), '')
        sql(f"DELETE FROM poll_reactions WHERE poll_id='{P_OPEN}' AND user_id='{MEMBER}' AND reaction='fire'", role='authenticated')
        self.assertEqual(stored(P_OPEN, 'fire'), '0')

    def test_likes_change_no_votes_credits_or_ranking(self):
        set_like(P_OPEN, True); set_like(P_OPEN, True, uid=OTHER); set_like(P_OPEN, False)
        after = sql("SELECT (SELECT count(*) FROM votes), (SELECT sum(points)+sum(ask_credits) FROM users), (SELECT sum(weight_score)+sum(baseline_votes_a) FROM polls)")
        self.assertEqual(after, self.before)

    def test_too_many_questions_and_empty_requests_are_safe(self):
        self.assertEqual(sql("SELECT count(*) FROM public.get_poll_likes(ARRAY[]::uuid[])", role='anon', uid=''), '0')
        sql("SELECT * FROM public.get_poll_likes((SELECT array_agg(gen_random_uuid()) FROM generate_series(1,1001)))", role='anon', uid='', fails='Too many questions')

    def test_migration_touches_no_vote_result_or_table_structure(self):
        text = MIGRATION.read_text().upper()
        for word in ('ALTER TABLE', 'CREATE TABLE', 'DROP TABLE', 'DROP FUNCTION', 'PUBLIC.VOTES', 'UPDATE ', 'TRIGGER', 'GET_POLL_REACTION_COUNT', 'PUBLIC.USERS'):
            self.assertNotIn(word, text)


if __name__ == '__main__':
    unittest.main(verbosity=2)
