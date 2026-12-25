"""Guest tally isolation: explicit local socket only, never Cloud data."""
import os, shutil, subprocess, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
BASE=Path('/tmp/versa-guest-tally'); SOCK=BASE/'socket'; PORT='55458'
ENV={k:v for k,v in os.environ.items() if not k.startswith('PG')}
P='20000000-0000-0000-0000-000000000001'; T='30000000-0000-0000-0000-000000000001'; U='40000000-0000-0000-0000-000000000001'
def server(args):
    r=subprocess.run(['runuser','-u','nobody','--',*args] if os.geteuid()==0 else args,env=ENV,capture_output=True,text=True)
    if r.returncode: raise AssertionError(r.stderr)
def sql(q,role=None,uid='',fail=False):
    if role:q=f"SET ROLE {role}; SET request.jwt.claim.sub='{uid}'; "+q
    r=subprocess.run(['psql','-h',str(SOCK),'-p',PORT,'-U','postgres','-d','postgres','-X','-qAt','-v','ON_ERROR_STOP=1'],input=q,text=True,capture_output=True,env=ENV)
    if fail: assert r.returncode, r.stdout; return
    if r.returncode: raise AssertionError(r.stderr)
    return r.stdout.strip()
class GuestTally(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        shutil.rmtree(BASE,ignore_errors=True); SOCK.mkdir(parents=True)
        if os.geteuid()==0:os.chown(BASE,65534,65534);os.chown(SOCK,65534,65534)
        server(['initdb','-D',str(BASE/'data'),'-U','postgres','-A','trust'])
        server(['pg_ctl','-D',str(BASE/'data'),'-l',str(BASE/'log'),'-o',f'-k {SOCK} -p {PORT} -c listen_addresses=','-w','start'])
        sql("""CREATE SCHEMA auth; CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
        CREATE TABLE polls(id uuid PRIMARY KEY,is_active bool,is_archived bool,starts_at timestamptz,campaign_id uuid);
        CREATE TABLE poll_campaigns(id uuid,campaign_type text);
        CREATE TABLE votes(id uuid DEFAULT gen_random_uuid(),poll_id uuid,user_id uuid,choice text);
        CREATE FUNCTION public.get_genuine_poll_counts(p_poll_ids uuid[]) RETURNS TABLE(poll_id uuid,real_votes_a int,real_votes_b int) LANGUAGE sql SECURITY DEFINER SET search_path='public' AS $$ SELECT p.id,count(v.id) FILTER(WHERE v.choice='A')::int,count(v.id) FILTER(WHERE v.choice='B')::int FROM polls p LEFT JOIN votes v ON v.poll_id=p.id WHERE p.id=ANY(p_poll_ids) GROUP BY p.id $$;""")
        sql((ROOT/'drizzle/migrations/0032_separate_guest_result_tally.sql').read_text());sql((ROOT/'drizzle/migrations/0033_visible_guest_tally_for_members.sql').read_text())
    @classmethod
    def tearDownClass(cls):server(['pg_ctl','-D',str(BASE/'data'),'-m','immediate','stop'])
    def setUp(self):
        sql(f"DELETE FROM guest_result_picks;DELETE FROM votes;DELETE FROM polls; INSERT INTO polls VALUES('{P}',true,false,now(),NULL);INSERT INTO votes(poll_id,user_id,choice) VALUES('{P}','{U}','A'),('{P}',gen_random_uuid(),'B');")
    def pick(self,choice='A'):sql(f"SELECT record_guest_result_pick('{P}','{T}','{choice}')",'anon')
    def test_guest_counts_are_separate_and_deduplicated(self):
        self.pick();self.pick();self.pick('B')
        self.assertEqual(sql(f"SELECT * FROM get_visible_early_tally('{P}')",'anon'),'1|1|1|0')
        self.assertEqual(sql(f"SELECT * FROM get_visible_early_tally('{P}')",'authenticated',U),'1|1|1|0')
        self.assertEqual(sql('SELECT count(*) FROM votes'),'2')
        sql('SELECT * FROM guest_result_picks','anon',fail=True);sql('SELECT * FROM guest_result_picks','authenticated',U,fail=True)
    def test_guest_cannot_unlock_percentages_or_change_brand_aggregate(self):
        self.pick();sql(f"INSERT INTO votes(poll_id,user_id,choice) SELECT '{P}',gen_random_uuid(),'A' FROM generate_series(1,8)")
        self.assertEqual(sql(f"SELECT * FROM get_visible_early_tally('{P}')",'anon'),'9|1|0|0')
        self.assertEqual(sql(f"SELECT real_votes_a,real_votes_b FROM get_genuine_poll_counts(ARRAY['{P}']::uuid[])"),'9|1')
    def test_conversion_removes_only_own_token_and_requires_member_vote(self):
        self.pick();sql(f"SELECT remove_converted_guest_pick('{P}','{T}')",'anon',fail=True)
        sql(f"SELECT remove_converted_guest_pick('{P}','{T}')",'authenticated','40000000-0000-0000-0000-000000000002')
        self.assertEqual(sql('SELECT count(*) FROM guest_result_picks'),'1')
        sql(f"SELECT remove_converted_guest_pick('{P}','{T}')",'authenticated',U)
        self.assertEqual(sql('SELECT count(*) FROM guest_result_picks'),'0')
    def test_unreleased_and_inactive_questions_are_not_exposed(self):
        sql(f"UPDATE polls SET starts_at=now()+interval '1 day' WHERE id='{P}'")
        self.assertEqual(sql(f"SELECT * FROM get_visible_early_tally('{P}')",'anon'),'')
        sql(f"SELECT record_guest_result_pick('{P}','{T}','A')",'anon',fail=True)
        sql(f"UPDATE polls SET starts_at=now(),is_active=false WHERE id='{P}'")
        self.assertEqual(sql(f"SELECT * FROM get_visible_early_tally('{P}')",'anon'),'')
if __name__=='__main__':unittest.main()
