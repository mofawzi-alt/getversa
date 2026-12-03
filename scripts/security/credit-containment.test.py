"""Real PostgreSQL role/concurrency tests. ONLY connects to the isolated local fixture.
Run: python3 scripts/security/credit-containment.test.py
Prerequisite: PostgreSQL test server on /tmp/versa-security/socket port 55439.
No production account, database credentials, push delivery, or AI request is used.
"""
import concurrent.futures
import os
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[2]
ENV = {k:v for k,v in os.environ.items() if not k.startswith('PG')}
CMD = ['psql','-h','/tmp/versa-security/socket','-p','55439','-U','postgres','-d','postgres','-X','-qAt','-v','ON_ERROR_STOP=1']
A = '00000000-0000-0000-0000-000000000001'
B = '00000000-0000-0000-0000-000000000002'
P = '10000000-0000-0000-0000-000000000001'
Q = '10000000-0000-0000-0000-000000000002'
R = '20000000-0000-0000-0000-000000000001'

def sql(text, role=None, uid=A, fail=False):
    if role:
        text=f"SET ROLE {role}; SET request.jwt.claim.sub='{uid}'; SET request.jwt.claim.role='{role}'; "+text
    out=subprocess.run(CMD,input=text,text=True,capture_output=True,env=ENV)
    if fail:
        assert out.returncode != 0, 'Expected attack to be denied: '+text
        return out.stderr
    if out.returncode:
        raise AssertionError(out.stderr)
    return out.stdout.strip()

FIXTURE = '''
DROP SCHEMA IF EXISTS public CASCADE;
DROP SCHEMA IF EXISTS auth CASCADE;
CREATE SCHEMA public; CREATE SCHEMA auth;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF; END $$;
GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('request.jwt.claim.role',true) $$;
CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION public.is_poll_expired(text,timestamptz) RETURNS boolean LANGUAGE sql AS $$ SELECT $2 IS NOT NULL AND $2<now() $$;
CREATE TABLE users(id uuid PRIMARY KEY,email text,username text,ask_credits integer NOT NULL DEFAULT 10,points integer DEFAULT 0,
current_streak integer DEFAULT 0,longest_streak integer DEFAULT 0,total_days_active integer DEFAULT 0,
prediction_accuracy integer DEFAULT 0,prediction_total integer DEFAULT 0,live_asks_used_this_week integer NOT NULL DEFAULT 0,
last_vote_date date,first_vote_date date,last_daily_credit_date date,live_ask_week_start date,live_ask_unlocked_at timestamptz,
created_at timestamptz DEFAULT now(),verified_public_figure boolean DEFAULT false,verified_category text);
GRANT ALL ON users TO anon,authenticated,service_role;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_users ON users TO authenticated USING(id=(select auth.uid())) WITH CHECK(id=(select auth.uid()));
CREATE TABLE polls(id uuid PRIMARY KEY,is_active boolean DEFAULT true,expiry_type text DEFAULT 'evergreen',ends_at timestamptz);
GRANT SELECT ON polls TO authenticated; GRANT ALL ON polls TO service_role;
CREATE TABLE votes(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,user_id uuid REFERENCES users(id),poll_id uuid REFERENCES polls(id),choice text CHECK(choice IN ('A','B')),created_at timestamptz DEFAULT now(),UNIQUE(user_id,poll_id));
GRANT SELECT,INSERT ON votes TO authenticated; GRANT ALL ON votes TO service_role;
ALTER TABLE votes ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_votes ON votes TO authenticated USING(user_id=(select auth.uid())) WITH CHECK(user_id=(select auth.uid()));
CREATE TABLE badges(id uuid PRIMARY KEY,badge_type text,requirement_value integer,points_reward integer);
CREATE TABLE user_badges(user_id uuid,badge_id uuid,UNIQUE(user_id,badge_id));
CREATE TABLE poll_challenges(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,challenger_id uuid,challenged_id uuid,poll_id uuid,poll_ids uuid[],status text DEFAULT 'pending');
GRANT ALL ON poll_challenges TO authenticated,service_role;
ALTER TABLE poll_challenges ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_challenges ON poll_challenges TO authenticated USING(auth.uid() IN(challenger_id,challenged_id)) WITH CHECK(auth.uid() IN(challenger_id,challenged_id));
CREATE TABLE predictions(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,user_id uuid,poll_id uuid,predicted_choice text,UNIQUE(user_id,poll_id));
GRANT SELECT,INSERT ON predictions TO authenticated; GRANT ALL ON predictions TO service_role;
ALTER TABLE predictions ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_predictions ON predictions TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());
CREATE TABLE rewards(id uuid PRIMARY KEY,cost_points integer,is_active boolean DEFAULT true);
CREATE TABLE user_rewards(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,user_id uuid,reward_id uuid,status text,redeemed_at timestamptz,redemption_code text,UNIQUE(user_id,reward_id));
GRANT ALL ON user_rewards TO authenticated,service_role;
CREATE TABLE live_asks(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,asker_id uuid,photo_url text,question text,option_a text,option_b text,target_gender text,target_age_ranges text[],target_cities text[],target_countries text[],vision_check jsonb,is_paid boolean,credits_charged integer,reveal_at timestamptz);
GRANT ALL ON live_asks TO service_role;
CREATE FUNCTION earn_ask_credits(p_user_id uuid,p_amount integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE b integer; BEGIN UPDATE users SET ask_credits=ask_credits+p_amount WHERE id=p_user_id RETURNING ask_credits INTO b; RETURN b; END $$;
CREATE FUNCTION spend_ask_credits(uuid,integer) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION redeem_reward(uuid,uuid,integer,text) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
'''
TRIGGERS=['handle_vote_rewards','handle_vote_credits','handle_challenge_credits','handle_prediction_credits','award_suggestion_on_publish','award_category_badges','update_prediction_accuracy']

class Security(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sql(FIXTURE)
        for f in TRIGGERS:
            # Correct body is replaced by migration where needed.
            body="BEGIN PERFORM public.earn_ask_credits(NEW.user_id,6); RETURN NEW; END;" if f=='handle_prediction_credits' else 'BEGIN RETURN NEW; END;'
            sql(f'CREATE FUNCTION public.{f}() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ {body} $$;')
        sql((ROOT/'.lovable/security/emergency-credit-containment.sql').read_text())
        sql('CREATE TRIGGER on_vote_created AFTER INSERT ON votes FOR EACH ROW EXECUTE FUNCTION handle_vote_rewards(); CREATE TRIGGER trg_vote_ask_credits AFTER INSERT ON votes FOR EACH ROW EXECUTE FUNCTION handle_vote_credits(); CREATE TRIGGER trg_prediction_ask_credits AFTER INSERT ON predictions FOR EACH ROW EXECUTE FUNCTION handle_prediction_credits(); CREATE TRIGGER trg_challenge_ask_credits AFTER UPDATE ON poll_challenges FOR EACH ROW EXECUTE FUNCTION handle_challenge_credits();')

    def setUp(self):
        sql('TRUNCATE votes,predictions,poll_challenges,user_rewards,live_asks,user_badges,users,polls,rewards CASCADE;')
        sql(f"INSERT INTO users(id,email,created_at) VALUES('{A}','a@example.invalid',now()-interval '40 days'),('{B}','b@example.invalid',now()-interval '40 days'); INSERT INTO polls(id) VALUES('{P}'),('{Q}'); INSERT INTO rewards(id,cost_points) VALUES('{R}',7);")

    def test_anonymous_cannot_award_or_spend(self):
        for function in ['earn_ask_credits','spend_ask_credits']:
            sql(f"SELECT {function}('{A}',100);",role='anon',uid='',fail=True)
        self.assertEqual(sql(f"SELECT ask_credits FROM users WHERE id='{A}'"),'10')

    def test_authenticated_cannot_award_self_or_others(self):
        for uid in [A,B]:
            sql(f"SELECT earn_ask_credits('{uid}',100);",role='authenticated',fail=True)
            sql(f"SELECT spend_ask_credits('{uid}',-100);",role='authenticated',fail=True)
        self.assertEqual(sql('SELECT sum(ask_credits) FROM users'),'20')

    def test_profile_credit_streak_eligibility_fields_blocked(self):
        for column,value in [('ask_credits','900'),('points','900'),('current_streak','90'),('longest_streak','90'),('last_daily_credit_date',"'2000-01-01'"),('live_asks_used_this_week','0+9'),('live_ask_unlocked_at','now()')]:
            sql(f"UPDATE users SET {column}={value} WHERE id='{A}'",role='authenticated',fail=True)
        sql(f"UPDATE users SET ask_credits=99 WHERE id='{B}'",role='authenticated')
        self.assertEqual(sql(f"SELECT ask_credits FROM users WHERE id='{B}'"),'10')
        sql(f"UPDATE users SET username='corrected' WHERE id='{A}'",role='authenticated')
        self.assertEqual(sql(f"SELECT username FROM users WHERE id='{A}'"),'corrected')

    def test_signup_defaults_preserved_cannot_forge_balance(self):
        c='00000000-0000-0000-0000-000000000003'
        sql(f"INSERT INTO users(id,email,ask_credits) VALUES('{c}','c@example.invalid',1000)",role='authenticated',uid=c,fail=True)
        sql(f"INSERT INTO users(id,email,points,current_streak,longest_streak,total_days_active) VALUES('{c}','c@example.invalid',0,0,0,0)",role='authenticated',uid=c)
        self.assertEqual(sql(f"SELECT ask_credits FROM users WHERE id='{c}'"),'10')

    def test_two_concurrent_first_votes_one_daily_and_streak_bonus(self):
        def vote(p): return sql(f"INSERT INTO votes(user_id,poll_id,choice) VALUES('{A}','{p}','A')",role='authenticated')
        with concurrent.futures.ThreadPoolExecutor(2) as pool: list(pool.map(vote,[P,Q]))
        # two base credits + one daily + one 2-credit streak bonus
        self.assertEqual(sql(f"SELECT ask_credits||','||current_streak||','||points||','||total_days_active FROM users WHERE id='{A}'"),'15,1,10,1')
        sql(f"INSERT INTO votes(user_id,poll_id,choice) VALUES('{A}','{P}','A')",role='authenticated',fail=True)
        self.assertEqual(sql(f"SELECT ask_credits FROM users WHERE id='{A}'"),'15')

    def test_service_ask_spend_positive_only(self):
        self.assertIn('true',sql(f"SELECT spend_ask_credits('{A}',3)",role='service_role',uid=''))
        self.assertEqual(sql(f"SELECT ask_credits FROM users WHERE id='{A}'"),'7')
        sql(f"SELECT spend_ask_credits('{A}',-5)",role='service_role',uid='',fail=True)
        sql(f"SELECT spend_ask_credits('{A}',0)",role='service_role',uid='',fail=True)
        self.assertIn('insufficient',sql(f"SELECT spend_ask_credits('{A}',8)",role='service_role',uid=''))
        self.assertEqual(sql(f"SELECT ask_credits FROM users WHERE id='{A}'"),'7')

    def test_reward_cost_server_derived_and_direct_status_blocked(self):
        sql(f"UPDATE users SET points=20 WHERE id='{A}'")
        sql(f"INSERT INTO user_rewards(user_id,reward_id,status) VALUES('{A}','{R}','redeemed')",role='authenticated',fail=True)
        sql(f"SELECT redeem_reward('{B}','{R}',-100,'VERSA-ABCDEFGH')",role='authenticated',fail=True)
        self.assertIn('true',sql(f"SELECT redeem_reward('{A}','{R}',-100,'VERSA-ABCDEFGH')",role='authenticated'))
        self.assertEqual(sql(f"SELECT points FROM users WHERE id='{A}'"),'13')
        self.assertIn('Already redeemed',sql(f"SELECT redeem_reward('{A}','{R}',0,'VERSA-ABCDEFGH')",role='authenticated'))

    def test_prediction_requires_real_available_poll_and_cannot_repeat(self):
        invalid='10000000-0000-0000-0000-000000000099'
        sql(f"INSERT INTO predictions(user_id,poll_id) VALUES('{A}','{invalid}')",role='authenticated',fail=True)
        sql(f"INSERT INTO predictions(user_id,poll_id) VALUES('{A}','{P}')",role='authenticated')
        sql(f"INSERT INTO predictions(user_id,poll_id) VALUES('{A}','{P}')",role='authenticated',fail=True)
        self.assertEqual(sql(f"SELECT ask_credits FROM users WHERE id='{A}'"),'16')

    def test_duel_requires_real_votes_and_repeat_pair_poll_not_rewarded(self):
        sql(f"INSERT INTO poll_challenges(challenger_id,challenged_id,poll_id) VALUES('{A}','{B}','{P}')",role='authenticated')
        sql("UPDATE poll_challenges SET status='completed'",role='authenticated',fail=True)
        sql(f"INSERT INTO votes(user_id,poll_id,choice) VALUES('{A}','{P}','A'),('{B}','{P}','B')")
        sql("UPDATE poll_challenges SET status='completed'",role='authenticated')
        self.assertEqual(sql('SELECT sum(ask_credits) FROM users'),'38')
        sql("UPDATE poll_challenges SET status='accepted'",role='authenticated',fail=True)
        sql(f"INSERT INTO poll_challenges(challenger_id,challenged_id,poll_id) VALUES('{A}','{B}','{P}')",role='authenticated')
        sql("UPDATE poll_challenges SET status='completed' WHERE status='pending'",role='authenticated')
        self.assertEqual(sql('SELECT sum(ask_credits) FROM users'),'38')

    def test_live_ask_concurrent_creation_charges_atomically(self):
        payload='{"photo_url":"fixture.webp","question":"Tea or coffee?","option_a":"Tea","option_b":"Coffee","reveal_at":"2099-01-01T00:00:00Z"}'
        def create(_): return sql(f"SELECT create_live_ask_with_credits('{A}','{payload}'::jsonb)",role='service_role',uid='')
        with concurrent.futures.ThreadPoolExecutor(2) as pool: list(pool.map(create,range(2)))
        self.assertEqual(sql(f"SELECT ask_credits||','||live_asks_used_this_week FROM users WHERE id='{A}'"),'5,2')
        self.assertEqual(sql('SELECT sum(credits_charged) FROM live_asks'),'5')
        sql(f"SELECT create_live_ask_with_credits('{A}','{payload}'::jsonb)",role='authenticated',fail=True)

if __name__=='__main__': unittest.main(verbosity=2)
