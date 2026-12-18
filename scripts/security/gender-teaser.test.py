"""Starts an isolated PostgreSQL fixture; never uses production credentials or rows."""
import os
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = ROOT / 'drizzle/migrations/0012_gender_teaser_genuine_aggregate.sql'
BASE = Path('/tmp/versa-gender-teaser')
SOCK = BASE / 'socket'
PORT = '55449'
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
CMD = ['psql', '-h', str(SOCK), '-p', PORT, '-U', 'postgres', '-d', 'postgres', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1']
MEMBER = '00000000-0000-0000-0000-000000000001'
ADMIN = '00000000-0000-0000-0000-000000000002'
CLIENT = '00000000-0000-0000-0000-000000000003'
NON_VOTER = '00000000-0000-0000-0000-000000000004'
BRAND = '10000000-0000-0000-0000-000000000001'
FOCUS = '10000000-0000-0000-0000-000000000002'
P_OK, P_UNEVEN, P_SMALL, P_INACTIVE, P_FOCUS, P_BRAND = ('20000000-0000-0000-0000-00000000000%d' % i for i in range(1, 7))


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


def votes(poll, gender, a, b, first_user=None):
    """a votes for A and b votes for B from one gender; the first A vote may belong to a named account."""
    rows = []
    for i in range(a + b):
        user = f"'{first_user}'" if (first_user and i == 0) else 'gen_random_uuid()'
        g = 'NULL' if gender is None else f"'{gender}'"
        rows.append(f"('{poll}',{user},'{'A' if i < a else 'B'}',{g})")
    return ','.join(rows)


def teaser(poll, uid=MEMBER):
    return sql(f"SELECT * FROM public.get_gender_teaser('{poll}')", role='authenticated', uid=uid)


class GenderTeaser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        shutil.rmtree(BASE, ignore_errors=True)
        SOCK.mkdir(parents=True)
        if os.geteuid() == 0:
            os.chown(BASE, 65534, 65534)
            os.chown(SOCK, 65534, 65534)
        server_command(['initdb', '-D', str(BASE / 'data'), '-U', 'postgres', '-A', 'trust'])
        server_command(['pg_ctl', '-D', str(BASE / 'data'), '-l', str(BASE / 'log'), '-o', f'-k {SOCK} -p {PORT} -c listen_addresses=', '-w', 'start'])
        full = lambda poll: ','.join([
            votes(poll, 'Male', 7, 4, first_user=MEMBER), votes(poll, 'male', 1, 0),   # 12 men: 8 A -> 67%
            votes(poll, 'Female', 3, 8), votes(poll, ' female ', 0, 1),                # 12 women: 3 A -> 25%
            votes(poll, None, 5, 0), votes(poll, 'Other', 4, 0)])                      # no recorded gender / other
        sql(f"""
        CREATE SCHEMA auth; CREATE TYPE app_role AS ENUM ('admin','user','creator','brand_client');
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
        CREATE FUNCTION public.has_role(uuid,app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='{ADMIN}'::uuid AND $2='admin' $$;
        CREATE FUNCTION public.is_campaign_client(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='{CLIENT}'::uuid AND $2='{BRAND}'::uuid $$;
        CREATE TABLE poll_campaigns(id uuid, campaign_type text);
        INSERT INTO poll_campaigns VALUES ('{BRAND}','brand'),('{FOCUS}','focus_group');
        -- starter figures live on the question, never in votes; they must not reach the teaser
        CREATE TABLE polls(id uuid, is_active boolean, campaign_id uuid, baseline_votes_a int DEFAULT 500, baseline_votes_b int DEFAULT 20);
        INSERT INTO polls(id,is_active,campaign_id) VALUES ('{P_OK}',true,NULL),('{P_UNEVEN}',true,NULL),('{P_SMALL}',true,NULL),
          ('{P_INACTIVE}',false,NULL),('{P_FOCUS}',true,'{FOCUS}'),('{P_BRAND}',true,'{BRAND}');
        CREATE TABLE votes(poll_id uuid, user_id uuid, choice text, voter_gender text);
        INSERT INTO votes VALUES {full(P_OK)}, {full(P_INACTIVE)}, {full(P_FOCUS)}, {full(P_BRAND)},
          {votes(P_UNEVEN, 'Female', 6, 6, first_user=MEMBER)}, {votes(P_UNEVEN, 'Male', 3, 0)},
          {votes(P_SMALL, 'Female', 9, 0, first_user=MEMBER)}, {votes(P_SMALL, 'Male', 0, 9)};
        """)
        sql(MIGRATION.read_text())

    @classmethod
    def tearDownClass(cls):
        server_command(['pg_ctl', '-D', str(BASE / 'data'), '-m', 'immediate', 'stop'])

    def test_twelve_men_and_twelve_women_give_accurate_genuine_figures(self):
        # 8 of 12 men and 3 of 12 women chose A; starter figures, missing and other genders are left out.
        self.assertEqual(teaser(P_OK), '67|25')

    def test_twelve_women_and_three_men_is_hidden(self):
        self.assertEqual(teaser(P_UNEVEN), '')

    def test_under_ten_in_either_group_is_hidden_even_for_admin(self):
        self.assertEqual(teaser(P_SMALL), '')
        self.assertEqual(teaser(P_SMALL, uid=ADMIN), '')
        self.assertEqual(teaser(P_UNEVEN, uid=ADMIN), '')

    def test_votes_without_a_recorded_gender_never_fill_a_group(self):
        sql(f"UPDATE votes SET voter_gender=NULL WHERE poll_id='{P_OK}' AND lower(btrim(voter_gender))='male' AND user_id <> '{MEMBER}' AND choice='B'")
        try:
            self.assertEqual(teaser(P_OK), '')  # 8 men left, 9 ungendered more: still hidden
        finally:
            sql(f"UPDATE votes SET voter_gender='Male' WHERE poll_id='{P_OK}' AND voter_gender IS NULL AND choice='B'")
        self.assertEqual(teaser(P_OK), '67|25')

    def test_someone_who_has_not_voted_gets_nothing(self):
        self.assertEqual(teaser(P_OK, uid=NON_VOTER), '')

    def test_signed_out_visitors_are_refused(self):
        sql(f"SELECT * FROM public.get_gender_teaser('{P_OK}')", role='anon', uid='', fails='permission denied')

    def test_restricted_questions_stay_closed_to_members(self):
        self.assertEqual(teaser(P_INACTIVE), '')   # member voted, question no longer published
        self.assertEqual(teaser(P_FOCUS), '')      # member voted, focus-group question
        self.assertEqual(teaser('20000000-0000-0000-0000-0000000000ff'), '')

    def test_admin_and_campaign_client_keep_their_existing_reach(self):
        self.assertEqual(teaser(P_INACTIVE, uid=ADMIN), '67|25')
        self.assertEqual(teaser(P_BRAND, uid=CLIENT), '67|25')
        self.assertEqual(teaser(P_FOCUS, uid=CLIENT), '')  # not this client's campaign, never voted

    def test_only_two_percentages_are_returned(self):
        shape = sql("SELECT pg_get_function_result('public.get_gender_teaser(uuid)'::regprocedure)")
        self.assertEqual(shape, 'TABLE(male_percent_a integer, female_percent_a integer)')

    def test_migration_touches_nothing_else(self):
        text = MIGRATION.read_text().upper()
        for word in ('ALTER TABLE', 'CREATE POLICY', 'DROP ', 'GET_DEMOGRAPHIC_POLL_RESULT', 'GET_CAMPAIGN', 'GET_COLLECTION', 'INSERT ', 'UPDATE ', 'DELETE '):
            self.assertNotIn(word, text)
        self.assertNotIn('TO ANON', text)


if __name__ == '__main__':
    unittest.main(verbosity=2)
