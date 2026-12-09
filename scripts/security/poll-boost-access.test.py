"""Starts an isolated PostgreSQL fixture; never uses production credentials or rows."""
import os
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = Path('/tmp/versa-boost-security')
SOCK = BASE / 'socket'
PORT = '55442'
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
CMD = ['psql', '-h', str(SOCK), '-p', PORT, '-U', 'postgres', '-d', 'postgres', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1']
ADMIN = '00000000-0000-0000-0000-000000000002'
USER = '00000000-0000-0000-0000-000000000001'

def server_command(args):
    command = ['runuser', '-u', 'nobody', '--', *args] if os.geteuid() == 0 else args
    result = subprocess.run(command, capture_output=True, text=True, env=ENV)
    if result.returncode:
        raise AssertionError(result.stderr)

def sql(text, role=None, uid=USER):
    if role:
        text = f"SET ROLE {role}; SET request.jwt.claim.sub='{uid}'; " + text
    result = subprocess.run(CMD, input=text, text=True, capture_output=True, env=ENV)
    if result.returncode:
        raise AssertionError(result.stderr)
    return result.stdout.strip()

class PollBoostAccess(unittest.TestCase):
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
        CREATE TYPE public.app_role AS ENUM ('admin', 'user');
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
        CREATE FUNCTION public.has_role(uuid,app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='{ADMIN}'::uuid AND $2='admin' $$;
        CREATE TABLE public.poll_boosts(id integer PRIMARY KEY, sponsor_name text, boost_value integer);
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.poll_boosts TO authenticated;
        GRANT SELECT ON public.poll_boosts TO anon;
        GRANT ALL ON public.poll_boosts TO service_role;
        ALTER TABLE public.poll_boosts ENABLE ROW LEVEL SECURITY;
        CREATE POLICY "Anyone can view poll boosts" ON public.poll_boosts FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
        CREATE POLICY "Admins can manage poll boosts" ON public.poll_boosts FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin'));
        INSERT INTO public.poll_boosts VALUES (1,'Example sponsor',12);
        """)
        cls.migration = (ROOT / 'drizzle/migrations/0006_restrict_poll_boost_reads.sql').read_text()
        sql(cls.migration)

    @classmethod
    def tearDownClass(cls):
        server_command(['pg_ctl', '-D', str(BASE / 'data'), '-m', 'immediate', 'stop'])

    def test_members_cannot_read_boost_records(self):
        self.assertEqual(sql('SELECT count(*) FROM poll_boosts', role='authenticated'), '0')

    def test_guests_cannot_read_boost_records(self):
        self.assertEqual(sql('SELECT count(*) FROM poll_boosts', role='anon', uid=''), '0')

    def test_admin_keeps_read_and_management_access(self):
        self.assertEqual(sql('SELECT sponsor_name FROM poll_boosts', role='authenticated', uid=ADMIN), 'Example sponsor')
        self.assertEqual(sql('BEGIN; INSERT INTO poll_boosts VALUES (2,\'Test\',1); UPDATE poll_boosts SET boost_value=20 WHERE id=2; SELECT boost_value FROM poll_boosts WHERE id=2; DELETE FROM poll_boosts WHERE id=2; ROLLBACK;', role='authenticated', uid=ADMIN), '20')

    def test_service_keeps_access_and_migration_is_repeatable(self):
        sql(self.migration)
        self.assertEqual(sql('SELECT boost_value FROM poll_boosts', role='service_role'), '12')

if __name__ == '__main__':
    unittest.main(verbosity=2)