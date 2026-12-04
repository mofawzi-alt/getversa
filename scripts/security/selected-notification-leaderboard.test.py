"""Only uses an isolated local PostgreSQL fixture; never uses Cloud credentials."""
import os
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[2]
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
CMD = ['psql', '-h', '/tmp/versa-selected-security/socket', '-p', '55440', '-U', 'postgres', '-d', 'postgres', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1']
A = '00000000-0000-0000-0000-000000000001'
B = '00000000-0000-0000-0000-000000000002'
ADMIN = '00000000-0000-0000-0000-000000000003'

def sql(text, role=None, uid=A, denied=False):
    if role:
        text = f"SET ROLE {role}; SET request.jwt.claim.sub='{uid}'; " + text
    result = subprocess.run(CMD, input=text, text=True, capture_output=True, env=ENV)
    if denied:
        if result.returncode == 0:
            raise AssertionError('Expected permission denial')
        if 'permission denied' not in result.stderr:
            raise AssertionError(result.stderr)
        return ''
    if result.returncode:
        raise AssertionError(result.stderr)
    return result.stdout.strip()

class SelectedSecurity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sql(f"""
        CREATE SCHEMA auth;
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
        GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
        CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='{ADMIN}'::uuid AND $2='admin' $$;
        CREATE FUNCTION public.can_send_notification(uuid,text,integer) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT '{{"allowed":true}}'::jsonb $$;
        CREATE FUNCTION public.can_send_notification(uuid,text,integer,text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT '{{"allowed":true}}'::jsonb $$;
        GRANT EXECUTE ON FUNCTION public.can_send_notification(uuid,text,integer), public.can_send_notification(uuid,text,integer,text) TO anon,authenticated,service_role;
        CREATE TABLE public.weekly_leaderboard(user_id uuid,weekly_points integer);
        GRANT SELECT ON public.weekly_leaderboard TO authenticated; GRANT ALL ON public.weekly_leaderboard TO service_role;
        ALTER TABLE public.weekly_leaderboard ENABLE ROW LEVEL SECURITY;
        CREATE POLICY "Anyone can view weekly leaderboard" ON public.weekly_leaderboard FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
        INSERT INTO public.weekly_leaderboard VALUES ('{A}',10),('{B}',20);
        """)
        sql((ROOT / '.lovable/security/selected-notification-leaderboard-fixes.sql').read_text())

    def test_three_argument_notification_gate_is_server_only(self):
        for role in ['anon', 'authenticated']:
            sql(f"SELECT can_send_notification('{B}','new_poll',1)", role=role, denied=True)
        self.assertEqual(sql(f"SELECT can_send_notification('{B}','new_poll',1)->>'allowed'", role='service_role'), 'true')

    def test_four_argument_notification_gate_is_server_only(self):
        for role in ['anon', 'authenticated']:
            sql(f"SELECT can_send_notification('{B}','new_poll',1,'title')", role=role, denied=True)
        self.assertEqual(sql(f"SELECT can_send_notification('{B}','new_poll',1,'title')->>'allowed'", role='service_role'), 'true')

    def test_weekly_history_is_owner_scoped(self):
        self.assertEqual(sql('SELECT weekly_points FROM weekly_leaderboard', role='authenticated', uid=A), '10')
        self.assertEqual(sql('SELECT weekly_points FROM weekly_leaderboard', role='authenticated', uid=B), '20')
        sql('SELECT * FROM weekly_leaderboard', role='anon', denied=True)

    def test_admin_and_server_keep_weekly_history_access(self):
        self.assertEqual(sql('SELECT count(*) FROM weekly_leaderboard', role='authenticated', uid=ADMIN), '2')
        self.assertEqual(sql('SELECT count(*) FROM weekly_leaderboard', role='service_role'), '2')

if __name__ == '__main__':
    unittest.main(verbosity=2)