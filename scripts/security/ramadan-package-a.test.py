"""Starts an isolated PostgreSQL fixture; never uses production credentials or rows."""
import os
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = Path('/tmp/versa-ramadan-a')
SOCK = BASE / 'socket'
PORT = '55447'
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
CMD = ['psql', '-h', str(SOCK), '-p', PORT, '-U', 'postgres', '-d', 'postgres', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1']
MEMBER = '00000000-0000-0000-0000-000000000001'
ADMIN = '00000000-0000-0000-0000-000000000002'
CLIENT = '00000000-0000-0000-0000-000000000003'
CAMPAIGN = '10000000-0000-0000-0000-000000000001'
OTHER_CAMPAIGN = '10000000-0000-0000-0000-000000000002'
P_LINKED = '20000000-0000-0000-0000-000000000001'
P_BOTH = '20000000-0000-0000-0000-000000000002'
P_OUTSIDE = '20000000-0000-0000-0000-000000000003'
ROW = '30000000-0000-0000-0000-000000000001'
FOCUS = '10000000-0000-0000-0000-000000000003'
TEMP = '10000000-0000-0000-0000-000000000004'
P_INACTIVE = '20000000-0000-0000-0000-000000000004'
P_FOCUS = '20000000-0000-0000-0000-000000000005'
CLAIM = f"UPDATE public.poll_calendar SET status='published', published_at=now() WHERE id='{ROW}' AND status='approved' RETURNING id"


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


class RamadanPackageA(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        shutil.rmtree(BASE, ignore_errors=True)
        SOCK.mkdir(parents=True)
        if os.geteuid() == 0:
            os.chown(BASE, 65534, 65534)
            os.chown(SOCK, 65534, 65534)
        server_command(['initdb', '-D', str(BASE / 'data'), '-U', 'postgres', '-A', 'trust'])
        server_command(['pg_ctl', '-D', str(BASE / 'data'), '-l', str(BASE / 'log'), '-o', f'-k {SOCK} -p {PORT} -c listen_addresses=', '-w', 'start'])
        sql(f"""
        CREATE SCHEMA auth;
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
        GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
        CREATE TYPE public.app_role AS ENUM ('admin', 'user', 'creator', 'brand_client');
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
        CREATE FUNCTION public.has_role(uuid, app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 = '{ADMIN}'::uuid AND $2 = 'admin' $$;
        CREATE FUNCTION public.is_campaign_client(uuid, uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 = '{CLIENT}'::uuid AND $2 = '{CAMPAIGN}'::uuid $$;
        CREATE TABLE public.poll_campaigns(id uuid PRIMARY KEY, name text NOT NULL, brand_name text, is_active boolean NOT NULL DEFAULT false);
        CREATE TABLE public.polls(id uuid PRIMARY KEY, question text, question_ar text, option_a text, option_b text, category text,
          starts_at timestamptz, created_at timestamptz DEFAULT now(), is_active boolean DEFAULT true, campaign_id uuid,
          baseline_votes_a integer DEFAULT 0, baseline_votes_b integer DEFAULT 0);
        CREATE TABLE public.campaign_polls(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid NOT NULL, poll_id uuid NOT NULL, entity_name text NOT NULL, UNIQUE(campaign_id, poll_id));
        CREATE TABLE public.votes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), poll_id uuid, user_id uuid, choice text, created_at timestamptz DEFAULT now(),
          voter_gender text, voter_age_range text, voter_city text, voter_country text, UNIQUE(poll_id, user_id));
        CREATE TABLE public.poll_calendar(id uuid PRIMARY KEY, release_date date NOT NULL, question text, status text NOT NULL DEFAULT 'draft',
          published_at timestamptz, published_poll_id uuid);
        INSERT INTO public.poll_campaigns VALUES ('{CAMPAIGN}', 'Ramadan. Egypt decides.', NULL, true), ('{OTHER_CAMPAIGN}', 'Brand', 'Brand', true);
        INSERT INTO public.poll_calendar VALUES ('{ROW}', '2027-02-10', 'Existing row', 'approved', NULL, NULL);
        INSERT INTO public.polls(id, question, option_a, option_b, category, starts_at, campaign_id, baseline_votes_a, baseline_votes_b) VALUES
          ('{P_LINKED}', 'Konafa or basbousa?', 'Konafa', 'Basbousa', 'Food', '2027-02-10 19:00+00', NULL, 500, 500),
          ('{P_BOTH}', 'Series A or B?', 'A', 'B', 'Entertainment', '2027-02-11 19:00+00', '{CAMPAIGN}', 0, 0),
          ('{P_OUTSIDE}', 'Not in collection', 'A', 'B', 'Money', '2027-02-11 19:00+00', NULL, 0, 0);
        -- P_BOTH is both linked and campaign-owned: it must be counted once.
        INSERT INTO public.campaign_polls(campaign_id, poll_id, entity_name) VALUES ('{CAMPAIGN}', '{P_LINKED}', 'Konafa'), ('{CAMPAIGN}', '{P_BOTH}', 'A');
        -- 12 women (10 A, 2 B) and 3 men (B) on the linked question, all on 10 Feb.
        INSERT INTO public.votes(poll_id, user_id, choice, created_at, voter_gender, voter_age_range, voter_city, voter_country)
          SELECT '{P_LINKED}', ('40000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, CASE WHEN g <= 10 THEN 'A' ELSE 'B' END,
                 '2027-02-10 20:00+00', CASE WHEN g <= 12 THEN 'female' ELSE 'male' END, '18-24', 'Cairo', 'Egypt' FROM generate_series(1, 15) g;
        -- The same first 4 people also vote on the second question on 12 Feb.
        INSERT INTO public.votes(poll_id, user_id, choice, created_at, voter_gender, voter_age_range, voter_city, voter_country)
          SELECT '{P_BOTH}', ('40000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'A', '2027-02-12 20:00+00', 'female', '18-24', 'Cairo', 'Egypt' FROM generate_series(1, 4) g;
        INSERT INTO public.votes(poll_id, user_id, choice, created_at) VALUES ('{P_OUTSIDE}', '{MEMBER}', 'A', '2027-02-12 20:00+00');
        """)
        sql((ROOT / 'drizzle/migrations/0008_ramadan_package_a_editorial_collections_timed_releases.sql').read_text())
        # Mirror the live grants so role tests are meaningful.
        sql("GRANT SELECT, UPDATE ON public.poll_calendar TO service_role;")
        # Final Package A corrections: mirror the live vote and campaign access rules, then apply the migration.
        sql(f"""
        ALTER TABLE public.poll_campaigns ADD COLUMN campaign_type text NOT NULL DEFAULT 'standard', ADD COLUMN release_at timestamptz, ADD COLUMN expires_at timestamptz;
        GRANT SELECT ON public.votes, public.polls, public.poll_campaigns TO anon, authenticated;
        ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
        CREATE POLICY "Users view own votes" ON public.votes FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
        ALTER TABLE public.poll_campaigns ENABLE ROW LEVEL SECURITY;
        CREATE POLICY "Authenticated can view active campaigns" ON public.poll_campaigns FOR SELECT TO authenticated USING (is_active = true);
        INSERT INTO public.poll_campaigns(id, name, is_active, campaign_type) VALUES ('{FOCUS}', 'Focus group', true, 'focus_group');
        INSERT INTO public.polls(id, question, option_a, option_b, is_active, campaign_id) VALUES
          ('{P_INACTIVE}', 'Retired', 'A', 'B', false, NULL), ('{P_FOCUS}', 'Private panel', 'A', 'B', true, '{FOCUS}');
        INSERT INTO public.votes(poll_id, user_id, choice) VALUES ('{P_INACTIVE}', '{MEMBER}', 'A'), ('{P_FOCUS}', '{MEMBER}', 'B');
        """)
        sql((ROOT / 'drizzle/migrations/0010_ramadan_package_a_genuine_counts_visitors_collection_assignment.sql').read_text())
        sql((ROOT / 'drizzle/migrations/0011_ramadan_package_a_genuine_window_counts.sql').read_text())

    @classmethod
    def tearDownClass(cls):
        server_command(['pg_ctl', '-D', str(BASE / 'data'), '-m', 'fast', '-w', 'stop'])

    def test_1_existing_rows_keep_their_behaviour(self):
        self.assertEqual(sql(f"SELECT release_time IS NULL, notify_on_release, skip_bulk_ai, release_notified_at IS NULL, status FROM public.poll_calendar WHERE id='{ROW}'"), 't|f|f|t|approved')
        self.assertEqual(sql("SELECT is_editorial, name_ar IS NULL FROM public.poll_campaigns ORDER BY id"), 'f|t\nf|t\nf|t')

    def test_2_guests_and_ordinary_members_cannot_read_collection_reports(self):
        for fn in ('get_collection_question_results', 'get_collection_demographics'):
            sql(f"SELECT * FROM public.{fn}('{CAMPAIGN}')", role='anon', fails='permission denied')
            sql(f"SELECT * FROM public.{fn}('{CAMPAIGN}')", role='authenticated', uid=MEMBER, fails='Not authorized')
            sql(f"SELECT * FROM public.{fn}('{OTHER_CAMPAIGN}')", role='authenticated', uid=CLIENT, fails='Not authorized')

    def test_3_linked_questions_are_counted_once_with_real_votes_only(self):
        out = sql(f"SELECT poll_id, votes_a, votes_b, total_votes, percent_a, percent_b FROM public.get_collection_question_results('{CAMPAIGN}')", role='authenticated', uid=ADMIN)
        # Newest release first; the doubly attached question appears once; 500+500 starter votes are not counted.
        self.assertEqual(out, f"{P_BOTH}|4|0|4|100|0\n{P_LINKED}|10|5|15|67|33")

    def test_4_date_range_limits_votes_not_questions(self):
        out = sql(f"SELECT poll_id, total_votes FROM public.get_collection_question_results('{CAMPAIGN}', '2027-02-12 00:00+00', '2027-02-13 00:00+00')", role='authenticated', uid=ADMIN)
        self.assertEqual(out, f"{P_BOTH}|4\n{P_LINKED}|0")

    def test_5_demographics_count_each_person_once_and_protect_small_groups(self):
        admin = sql(f"SELECT coalesce(poll_id::text,'ALL'), segment_value, votes_a, votes_b, voters FROM public.get_collection_demographics('{CAMPAIGN}') WHERE segment_type='gender' ORDER BY 1, 2", role='authenticated', uid=ADMIN)
        self.assertIn(f"{P_LINKED}|female|10|2|12", admin)
        self.assertIn(f"{P_LINKED}|male|0|3|3", admin)
        # 4 of the 12 women voted on both questions: still 12 distinct people across the collection.
        self.assertIn("ALL|female|14|2|12", admin)
        client = sql(f"SELECT coalesce(poll_id::text,'ALL'), segment_value, voters FROM public.get_collection_demographics('{CAMPAIGN}') WHERE segment_type='gender' ORDER BY 1, 2", role='authenticated', uid=CLIENT)
        # A campaign client never sees groups smaller than 10 people.
        self.assertEqual(client, f"{P_LINKED}|female|12\nALL|female|12")

    def test_6_overlapping_release_runs_publish_a_row_once(self):
        slow = subprocess.Popen(CMD, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=ENV)
        slow.stdin.write(f"BEGIN; {CLAIM}; SELECT pg_sleep(1.5); COMMIT;")
        slow.stdin.close()
        import time
        time.sleep(0.5)
        second = sql(CLAIM + ';')  # waits for the first run, then finds nothing left to claim
        first = slow.stdout.read().strip()
        slow.wait()
        self.assertIn(ROW, first)
        self.assertEqual(second, '')
        self.assertEqual(sql(CLAIM + ';'), '')  # a retry also publishes nothing

    def test_7_a_release_push_is_claimed_once(self):
        sql(f"UPDATE public.poll_calendar SET release_time='21:00', notify_on_release=true, status='published' WHERE id='{ROW}'")
        claim = "UPDATE public.poll_calendar SET release_notified_at=now() WHERE release_date='2027-02-10' AND release_time='21:00:00' AND status='published' AND notify_on_release AND release_notified_at IS NULL RETURNING id;"
        self.assertEqual(sql(claim), ROW)
        self.assertEqual(sql(claim), '')

    def test_9a_members_and_visitors_see_the_same_genuine_totals_as_admins(self):
        call = f"SELECT poll_id, real_votes_a, real_votes_b FROM public.get_genuine_poll_counts(ARRAY['{P_LINKED}','{P_OUTSIDE}']::uuid[]) ORDER BY real_votes_a DESC"
        expected = f"{P_LINKED}|10|5\n{P_OUTSIDE}|1|0"  # 500+500 starter votes are never counted
        for role, uid in (('authenticated', ADMIN), ('authenticated', MEMBER), ('anon', '')):
            self.assertEqual(sql(call, role=role, uid=uid), expected, role)
        # The vote table itself stays closed: a member still reads only their own rows, a visitor none.
        self.assertEqual(sql(f"SELECT count(*) FROM public.votes WHERE poll_id = '{P_LINKED}'", role='authenticated', uid=MEMBER), '0')
        self.assertEqual(sql("SELECT count(*) FROM public.votes", role='authenticated', uid=MEMBER), '3')
        sql("SELECT count(*) FROM public.votes", role='anon', uid='')
        self.assertEqual(sql("SELECT count(*) FROM public.votes", role='anon', uid=''), '0')

    def test_9b_totals_follow_question_visibility(self):
        call = f"SELECT count(*) FROM public.get_genuine_poll_counts(ARRAY['{P_INACTIVE}','{P_FOCUS}']::uuid[])"
        self.assertEqual(sql(call, role='authenticated', uid=MEMBER), '0')
        self.assertEqual(sql(call, role='anon', uid=''), '0')
        self.assertEqual(sql(call, role='authenticated', uid=ADMIN), '2')

    def test_9c_visitors_read_only_open_editorial_collections(self):
        ids = "SELECT string_agg(id::text, ',' ORDER BY id) FROM public.poll_campaigns"
        self.assertEqual(sql(ids, role='anon', uid=''), '')
        sql(f"UPDATE public.poll_campaigns SET is_editorial = true WHERE id = '{CAMPAIGN}'")
        self.assertEqual(sql(ids, role='anon', uid=''), CAMPAIGN)
        for change in ("expires_at = now() - interval '1 hour'", "expires_at = NULL, release_at = now() + interval '1 day'", "release_at = NULL, is_active = false"):
            sql(f"UPDATE public.poll_campaigns SET {change} WHERE id = '{CAMPAIGN}'")
            self.assertEqual(sql(ids, role='anon', uid=''), '', change)
        sql(f"UPDATE public.poll_campaigns SET is_active = true WHERE id = '{CAMPAIGN}'")

    def test_9d_calendar_collection_is_optional_and_survives_collection_removal(self):
        self.assertEqual(sql(f"SELECT collection_id IS NULL FROM public.poll_calendar WHERE id = '{ROW}'"), 't')
        sql(f"INSERT INTO public.poll_campaigns(id, name) VALUES ('{TEMP}', 'Temp'); UPDATE public.poll_calendar SET collection_id = '{TEMP}' WHERE id = '{ROW}'; DELETE FROM public.poll_campaigns WHERE id = '{TEMP}';")
        self.assertEqual(sql(f"SELECT collection_id IS NULL, question FROM public.poll_calendar WHERE id = '{ROW}'"), 't|Existing row')

    def test_9e_period_totals_are_genuine_and_the_same_for_everyone(self):
        day = "SELECT poll_id, real_votes_a, real_votes_b FROM public.get_genuine_poll_counts_window('2027-02-10 00:00+00', '2027-02-10 23:00+00')"
        both = "SELECT poll_id, real_votes_a, real_votes_b FROM public.get_genuine_poll_counts_window('2027-02-10 00:00+00', '2027-02-13 00:00+00')"
        for role, uid in (('authenticated', ADMIN), ('authenticated', MEMBER), ('anon', '')):
            # Only votes cast in the period; 500+500 starter votes are never counted.
            self.assertEqual(sql(day, role=role, uid=uid), f"{P_LINKED}|10|5", role)
            # Most voted first; questions without a vote in the period are left out.
            self.assertEqual(sql(both, role=role, uid=uid), f"{P_LINKED}|10|5\n{P_BOTH}|4|0\n{P_OUTSIDE}|1|0", role)
        only = f"SELECT poll_id, real_votes_a, real_votes_b FROM public.get_genuine_poll_counts_window('2027-02-10 00:00+00', NULL, ARRAY['{P_OUTSIDE}']::uuid[])"
        self.assertEqual(sql(only, role='authenticated', uid=MEMBER), f"{P_OUTSIDE}|1|0")

    def test_9f_period_totals_keep_visibility_and_cannot_pinpoint_a_vote(self):
        recent = "SELECT count(*) FROM public.get_genuine_poll_counts_window(now() - interval '2 hours', now())"  # the fixture's other votes are dated 2027
        # The retired and the private focus-group question were voted on just now.
        self.assertEqual(sql(recent, role='authenticated', uid=MEMBER), '0')
        self.assertEqual(sql(recent, role='anon', uid=''), '0')
        self.assertEqual(sql(recent, role='authenticated', uid=ADMIN), '2')
        # A period is widened to whole hours: a few minutes around 20:00 return the whole hour, not one moment.
        narrow = "SELECT real_votes_a + real_votes_b FROM public.get_genuine_poll_counts_window('2027-02-10 20:40+00', '2027-02-10 20:41+00')"
        self.assertEqual(sql(narrow, role='authenticated', uid=MEMBER), '15')
        sql("SELECT * FROM public.get_genuine_poll_counts_window(now() - interval '60 days')", role='authenticated', uid=MEMBER, fails='too long')
        sql("SELECT * FROM public.get_genuine_poll_counts_window(NULL)", role='anon', uid='', fails='start time is required')

    def test_8_migration_can_be_applied_again(self):
        sql((ROOT / 'drizzle/migrations/0008_ramadan_package_a_editorial_collections_timed_releases.sql').read_text())


if __name__ == '__main__':
    unittest.main(verbosity=1)
