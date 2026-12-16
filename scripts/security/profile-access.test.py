"""Starts an isolated PostgreSQL fixture; never uses production credentials or rows."""
import os
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = Path('/tmp/versa-profile-security')
SOCK = BASE / 'socket'
PORT = '55443'
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
CMD = ['psql', '-h', str(SOCK), '-p', PORT, '-U', 'postgres', '-d', 'postgres', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1']
USER = '00000000-0000-0000-0000-000000000001'
ADMIN = '00000000-0000-0000-0000-000000000002'
BRAND = '00000000-0000-0000-0000-000000000003'
OTHER = '00000000-0000-0000-0000-000000000004'


def server_command(args):
    command = ['runuser', '-u', 'nobody', '--', *args] if os.geteuid() == 0 else args
    result = subprocess.run(command, capture_output=True, text=True, env=ENV)
    if result.returncode:
        raise AssertionError(result.stderr)


def sql(text, role=None, uid=USER, denied=False):
    if role:
        text = f"SET ROLE {role}; SET request.jwt.claim.sub='{uid}'; " + text
    result = subprocess.run(CMD, input=text, text=True, capture_output=True, env=ENV)
    if denied:
        assert result.returncode and 'permission denied' in result.stderr, result.stderr
        return ''
    if result.returncode:
        raise AssertionError(result.stderr)
    return result.stdout.strip()


class ProfileAccess(unittest.TestCase):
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
        CREATE FUNCTION public.has_role(uuid, app_role) RETURNS boolean LANGUAGE sql AS $$
          SELECT ($1 = '{ADMIN}'::uuid AND $2 = 'admin') OR ($1 = '{BRAND}'::uuid AND $2 = 'brand_client')
        $$;
        CREATE TABLE public.users(
          id uuid PRIMARY KEY, email text, username text, avatar_url text,
          points integer, current_streak integer, longest_streak integer,
          prediction_accuracy integer, prediction_total integer,
          verified_public_figure boolean, verified_category text,
          created_at timestamptz DEFAULT now(), is_private boolean,
          gender text, age_range text, country text
        );
        GRANT SELECT ON public.users TO anon, authenticated;
        GRANT ALL ON public.users TO service_role;
        ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
        CREATE POLICY "Authenticated can read public profile fields" ON public.users FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
        CREATE POLICY "Users can view own profile" ON public.users FOR SELECT TO authenticated USING (auth.uid() = id);
        CREATE POLICY "Admins can view all profiles" ON public.users FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
        INSERT INTO public.users VALUES
          ('{USER}', 'member@example.test', 'member', '/member.png', 10, 1, 2, 50, 4, false, NULL, now(), false, 'female', '18-24', 'EG'),
          ('{ADMIN}', 'admin@example.test', 'admin', '/admin.png', 30, 3, 4, 75, 8, false, NULL, now(), false, 'male', '25-34', 'EG'),
          ('{BRAND}', 'brand@example.test', 'brand', '/brand.png', 40, 4, 5, 80, 10, false, NULL, now(), false, 'female', '25-34', 'AE'),
          ('{OTHER}', 'private@example.test', 'public_name', '/avatar.png', 20, 2, 3, 60, 5, true, 'Creator', now(), true, 'female', '18-24', 'EG');
        """)
        cls.migration = (ROOT / 'drizzle/migrations/0007_restrict_private_profile_reads.sql').read_text()
        sql(cls.migration)

    @classmethod
    def tearDownClass(cls):
        server_command(['pg_ctl', '-D', str(BASE / 'data'), '-m', 'immediate', 'stop'])

    def test_member_reads_own_private_fields_but_not_another_accounts(self):
        own = sql("SELECT email, age_range FROM public.users WHERE id = auth.uid()", role='authenticated')
        self.assertEqual(own, 'member@example.test|18-24')
        other = sql(f"SELECT count(*) FROM public.users WHERE id = '{OTHER}'", role='authenticated')
        self.assertEqual(other, '0')

    def test_guest_and_member_cannot_call_restricted_functions(self):
        for function in (
            "get_public_profile_cards(NULL)",
            "get_community_profile_stats(NULL)",
            "get_follower_demographics(ARRAY['00000000-0000-0000-0000-000000000004']::uuid[])",
        ):
            sql(f'SELECT * FROM public.{function}', role='anon', uid='', denied=True)

    def test_public_profile_cards_keep_names_avatars_badges_and_stats(self):
        row = sql(f"SELECT username, avatar_url, points, prediction_accuracy, verified_public_figure, verified_category FROM public.get_public_profile_cards(ARRAY['{OTHER}']::uuid[])", role='authenticated')
        self.assertEqual(row, 'public_name|/avatar.png|20|60|t|Creator')

    def test_community_counts_remain_aggregate_only(self):
        row = sql("SELECT total_users, joined_since_count, users_with_fewer_points FROM public.get_community_profile_stats(now() - interval '1 day')", role='authenticated')
        self.assertEqual(row, '4|4|0')

    def test_regular_member_gets_no_follower_demographics(self):
        row = sql(f"SELECT get_follower_demographics(ARRAY['{OTHER}']::uuid[]) -> 'gender'", role='authenticated')
        self.assertEqual(row, '{}')

    def test_admin_and_brand_keep_authorized_demographics(self):
        for uid in (ADMIN, BRAND):
            row = sql(f"SELECT get_follower_demographics(ARRAY['{OTHER}','{USER}']::uuid[]) -> 'gender' ->> 'female'", role='authenticated', uid=uid)
            self.assertEqual(row, '2')

    def test_admin_and_service_access_and_migration_repeatability(self):
        admin_email = sql(f"SELECT email FROM public.users WHERE id = '{OTHER}'", role='authenticated', uid=ADMIN)
        self.assertEqual(admin_email, 'private@example.test')
        service_email = sql(f"SELECT email FROM public.users WHERE id = '{OTHER}'", role='service_role')
        self.assertEqual(service_email, 'private@example.test')
        sql(self.migration)


if __name__ == '__main__':
    unittest.main(verbosity=2)
