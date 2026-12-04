"""Only uses an isolated local PostgreSQL fixture it starts itself; never uses Cloud credentials."""
import os, shutil, subprocess, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = Path('/tmp/versa-demo-security'); SOCK = BASE / 'socket'; PORT = '55441'
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
CMD = ['psql', '-h', str(SOCK), '-p', PORT, '-U', 'postgres', '-d', 'postgres', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1']
U, ADMIN, BRAND, POLL = ('00000000-0000-0000-0000-00000000000%d' % i for i in (1, 2, 3, 9))

def sql(text, role=None, uid=U, denied=False):
    if role: text = f"SET ROLE {role}; SET request.jwt.claim.sub='{uid}'; " + text
    r = subprocess.run(CMD, input=text, text=True, capture_output=True, env=ENV)
    if denied:
        assert r.returncode and ('permission denied' in r.stderr or 'authentication required' in r.stderr), r.stderr
        return ''
    assert r.returncode == 0, r.stderr
    return r.stdout.strip()

class DemographicAccess(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        shutil.rmtree(BASE, ignore_errors=True); SOCK.mkdir(parents=True)
        subprocess.run(['initdb', '-D', str(BASE / 'data'), '-U', 'postgres', '-A', 'trust'], check=True, capture_output=True, env=ENV)
        subprocess.run(['pg_ctl', '-D', str(BASE / 'data'), '-l', str(BASE / 'log'), '-o', f'-k {SOCK} -p {PORT} -c listen_addresses=', '-w', 'start'], check=True, capture_output=True, env=ENV)
        rows = ",".join([f"('{POLL}','A','18-24','Cairo')"] * 7 + [f"('{POLL}','B','18-24','Cairo')"] * 5 + [f"('{POLL}','A','25-34','Giza')"] * 3)
        sql(f"""
        CREATE SCHEMA auth; CREATE TYPE app_role AS ENUM ('admin','user','creator','brand_client');
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
        CREATE FUNCTION public.has_role(uuid,app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='{ADMIN}'::uuid AND $2='admin' $$;
        CREATE FUNCTION public.is_campaign_client(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='{BRAND}'::uuid $$;
        CREATE TABLE users(id uuid, age_range text, city text, city_of_residence text);
        INSERT INTO users VALUES ('{U}','18-24','Cairo',NULL);
        CREATE TABLE polls(id uuid, campaign_id uuid); INSERT INTO polls VALUES ('{POLL}', gen_random_uuid());
        CREATE TABLE votes(poll_id uuid, choice text, voter_age_range text, voter_city text);
        INSERT INTO votes VALUES {rows};
        """)
        sql((ROOT / 'drizzle/migrations/0004_restrict_consumer_demographic_results.sql').read_text())

    @classmethod
    def tearDownClass(cls):
        subprocess.run(['pg_ctl', '-D', str(BASE / 'data'), '-m', 'immediate', 'stop'], capture_output=True, env=ENV)

    def q(self, age, city, uid=U):
        a = f"'{age}'" if age else 'NULL'; c = f"'{city}'" if city else 'NULL'
        return sql(f"SELECT total_votes, demo_total, demo_percent_a FROM get_demographic_poll_result('{POLL}',{a},{c})", role='authenticated', uid=uid)

    def test_signed_out_is_rejected(self):
        sql(f"SELECT * FROM get_demographic_poll_result('{POLL}','18-24',NULL)", role='anon', denied=True)

    def test_own_age_and_own_city_with_ten_votes(self):
        self.assertEqual(self.q('18-24', None), '15|12|58')
        self.assertEqual(self.q(None, 'Cairo'), '15|12|58')

    def test_other_segments_and_combined_are_hidden(self):
        self.assertEqual(self.q('25-34', None), '15|0|0')
        self.assertEqual(self.q(None, 'Giza'), '15|0|0')
        self.assertEqual(self.q('18-24', 'Cairo'), '15|0|0')

    def test_groups_under_ten_votes_are_hidden(self):
        sql("UPDATE users SET age_range='25-34', city='Giza'")
        try:
            self.assertEqual(self.q('25-34', None), '15|0|0')
        finally:
            sql("UPDATE users SET age_range='18-24', city='Cairo'")

    def test_admin_and_brand_keep_full_access(self):
        self.assertEqual(self.q('25-34', 'Giza', uid=ADMIN), '15|3|100')
        self.assertEqual(self.q('18-24', 'Cairo', uid=BRAND), '15|12|58')

if __name__ == '__main__':
    unittest.main(verbosity=2)
