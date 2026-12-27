"""Repost rules on an isolated local database: explicit local socket only, never Cloud data."""
import os, shutil, subprocess, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
BASE=Path('/tmp/versa-reposts'); SOCK=BASE/'socket'; PORT='55461'
ENV={k:v for k,v in os.environ.items() if not k.startswith('PG')}
P='20000000-0000-0000-0000-000000000001'; Q='20000000-0000-0000-0000-000000000002'
ME,AHMED,MONA,SARA,OMAR=[f'40000000-0000-0000-0000-00000000000{i}' for i in range(1,6)]
def server(args):
    r=subprocess.run(['runuser','-u','nobody','--',*args] if os.geteuid()==0 else args,env=ENV,capture_output=True,text=True)
    if r.returncode: raise AssertionError(r.stderr)
def sql(q,role=None,uid='',fail=False):
    if role:q=f"SET ROLE {role}; SET request.jwt.claim.sub='{uid}'; "+q
    r=subprocess.run(['psql','-h',str(SOCK),'-p',PORT,'-U','postgres','-d','postgres','-X','-qAt','-v','ON_ERROR_STOP=1'],input=q,text=True,capture_output=True,env=ENV)
    if fail: assert r.returncode, r.stdout; return
    if r.returncode: raise AssertionError(r.stderr)
    return r.stdout.strip()
class Reposts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        shutil.rmtree(BASE,ignore_errors=True); SOCK.mkdir(parents=True)
        if os.geteuid()==0:os.chown(BASE,65534,65534);os.chown(SOCK,65534,65534)
        server(['initdb','-D',str(BASE/'data'),'-U','postgres','-A','trust'])
        server(['pg_ctl','-D',str(BASE/'data'),'-l',str(BASE/'log'),'-o',f'-k {SOCK} -p {PORT} -c listen_addresses=','-w','start'])
        sql("""CREATE SCHEMA auth; CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
        CREATE TYPE app_role AS ENUM('admin','user');
        CREATE TABLE users(id uuid PRIMARY KEY,username text,is_private bool DEFAULT false);
        CREATE TABLE polls(id uuid PRIMARY KEY,is_active bool,campaign_id uuid);
        CREATE TABLE poll_campaigns(id uuid,campaign_type text);
        CREATE TABLE follows(follower_id uuid,following_id uuid);
        CREATE TABLE user_blocks(blocker_id uuid,blocked_id uuid);
        CREATE TABLE votes(id uuid DEFAULT gen_random_uuid(),poll_id uuid,user_id uuid,choice text);
        CREATE FUNCTION public.has_role(uuid,app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
        CREATE FUNCTION public.is_campaign_client(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;""")
        sql((ROOT/'drizzle/migrations/0036_poll_reposts.sql').read_text())
    @classmethod
    def tearDownClass(cls):server(['pg_ctl','-D',str(BASE/'data'),'-m','immediate','stop'])
    def setUp(self):
        sql(f"""DELETE FROM poll_reposts;DELETE FROM follows;DELETE FROM user_blocks;DELETE FROM votes;DELETE FROM polls;DELETE FROM users;
        INSERT INTO users VALUES('{ME}','Me'),('{AHMED}','Ahmed'),('{MONA}','Mona'),('{SARA}','Sara'),('{OMAR}','Omar');
        INSERT INTO polls VALUES('{P}',true,NULL),('{Q}',true,NULL);
        INSERT INTO votes(poll_id,user_id,choice) VALUES('{P}','{AHMED}','B');""")
    def repost(self,uid,poll=P,on=True):return sql(f"SELECT * FROM set_poll_repost('{poll}',{str(on).lower()})",'authenticated',uid)
    def activity(self,uid=ME):return sql("SELECT poll_id,reposter_count,followed_count,lead_name,lead_followed FROM get_repost_activity()",'authenticated',uid)
    def test_one_repost_per_person_undo_and_public_count(self):
        self.assertEqual(self.repost(AHMED),'1|t');self.assertEqual(self.repost(AHMED),'1|t');self.assertEqual(self.repost(MONA),'2|t')
        self.assertEqual(sql(f"SELECT * FROM get_poll_reposts(ARRAY['{P}','{Q}']::uuid[])",'anon'),f'{P}|2|f')
        self.assertEqual(sql(f"SELECT reposted FROM get_poll_reposts(ARRAY['{P}']::uuid[])",'authenticated',MONA),'t')
        self.assertEqual(self.repost(MONA,on=False),'1|f')
    def test_reposting_never_touches_votes_and_needs_sign_in(self):
        self.repost(AHMED);self.repost(AHMED,on=False)
        self.assertEqual(sql('SELECT count(*),min(choice) FROM votes'),'1|B')
        sql(f"SELECT * FROM set_poll_repost('{P}',true)",'anon',fail=True)
        sql("SELECT * FROM get_repost_activity()",'anon',fail=True)
        sql(f"UPDATE polls SET is_active=false WHERE id='{Q}'");sql(f"SELECT * FROM set_poll_repost('{Q}',true)",'authenticated',AHMED,fail=True)
    def test_rows_are_private_and_cannot_be_written_directly(self):
        self.repost(AHMED)
        self.assertEqual(sql('SELECT count(*) FROM poll_reposts','authenticated',ME),'0')
        self.assertEqual(sql('SELECT count(*) FROM poll_reposts','authenticated',AHMED),'1')
        sql('SELECT * FROM poll_reposts','anon',fail=True)
        sql(f"INSERT INTO poll_reposts(poll_id,user_id) VALUES('{P}','{ME}')",'authenticated',ME,fail=True)
    def test_several_reposters_are_one_combined_row_with_a_followed_lead_and_no_choice(self):
        for u in (MONA,SARA,OMAR,AHMED,ME):self.repost(u)
        sql(f"INSERT INTO follows VALUES('{ME}','{MONA}')")
        self.assertEqual(self.activity(),f'{P}|4|1|Mona|t')
        self.assertEqual(sql("SELECT pg_get_function_result('public.get_repost_activity()'::regprocedure) ~ 'choice|vote'"),'f')
    def test_own_blocked_and_unfollowed_private_reposts_are_left_out(self):
        self.repost(ME);self.assertEqual(self.activity(),'')
        self.repost(AHMED);self.repost(MONA)
        sql(f"INSERT INTO user_blocks VALUES('{ME}','{AHMED}'),('{MONA}','{ME}')");self.assertEqual(self.activity(),'')
        sql(f"DELETE FROM user_blocks;UPDATE users SET is_private=true WHERE id IN('{AHMED}','{MONA}')");self.assertEqual(self.activity(),'')
        sql(f"INSERT INTO follows VALUES('{ME}','{AHMED}')");self.assertEqual(self.activity(),f'{P}|1|1|Ahmed|t')
    def test_old_reposts_and_unavailable_questions_are_not_activity(self):
        self.repost(AHMED);sql("UPDATE poll_reposts SET created_at=now()-interval '8 days'");self.assertEqual(self.activity(),'')
        sql("UPDATE poll_reposts SET created_at=now()");self.assertEqual(self.activity(),f'{P}|1|0|Ahmed|f')
        sql(f"UPDATE polls SET is_active=false WHERE id='{P}'");self.assertEqual(self.activity(),'')
if __name__=='__main__':unittest.main()
