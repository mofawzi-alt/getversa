"""Campaign/daily notification regression tests in a disposable local database only."""
import os
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = Path('/tmp/versa-campaign-notifications')
SOCK = BASE / 'socket'
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
CMD = ['psql', '-h', str(SOCK), '-p', '55449', '-U', 'postgres', '-d', 'postgres', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1']
C = '10000000-0000-0000-0000-000000000001'
U = '20000000-0000-0000-0000-000000000001'

def sql(text):
    result = subprocess.run(CMD, input=text, text=True, capture_output=True, env=ENV)
    if result.returncode:
        raise AssertionError(result.stderr)
    return result.stdout.strip()

def server(args):
    args = [str(Path(shutil.which(args[0])).resolve()), *args[1:]]
    cmd = ['runuser', '-u', 'nobody', '--', *args] if os.geteuid() == 0 else args
    result = subprocess.run(cmd, capture_output=True, text=True, env=ENV)
    if result.returncode:
        raise AssertionError(result.stderr)

class CampaignNotifications(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        shutil.rmtree(BASE, ignore_errors=True)
        SOCK.mkdir(parents=True)
        if os.geteuid() == 0:
            os.chown(BASE, 65534, 65534)
            os.chown(SOCK, 65534, 65534)
        server(['initdb', '-D', str(BASE / 'data'), '-U', 'postgres', '-A', 'trust'])
        server(['pg_ctl', '-D', str(BASE / 'data'), '-l', str(BASE / 'log'), '-o', f'-k {SOCK} -p 55449 -c listen_addresses=', '-w', 'start'])
        cls.addClassCleanup(server, ['pg_ctl', '-D', str(BASE / 'data'), '-m', 'fast', '-w', 'stop'])
        sql('''
        CREATE TABLE users(id uuid, country text, gender text, age_range text);
        CREATE TABLE poll_campaigns(id uuid PRIMARY KEY, is_active boolean, launch_notification_sent boolean, visibility_mode text, campaign_type text);
        CREATE TABLE polls(id uuid DEFAULT gen_random_uuid(), campaign_id uuid, is_active boolean, created_by uuid, question text,
          target_countries text[], target_country text, target_gender text, target_age_range text);
        CREATE TABLE notifications(user_id uuid, title text, body text, type text, data jsonb);
        CREATE TABLE notification_log(user_id uuid, notification_type text, priority integer, channel text, sent_at timestamptz, data jsonb);
        CREATE TABLE test_pushes(target text, payload jsonb);
        CREATE FUNCTION queue_push(url text, headers jsonb, body jsonb) RETURNS bigint LANGUAGE plpgsql AS $$
        BEGIN INSERT INTO test_pushes VALUES (substring(url from 'functions/v1/([a-z0-9-]+)'), body); RETURN 1; END $$;
        ''')
        poll_fn = (ROOT / 'supabase/migrations/20260926082816_779f431d-556f-4610-adf2-93e007b9d88a.sql').read_text().replace('PERFORM net.http_post(', 'PERFORM public.queue_push(')
        launch_fn = (ROOT / 'supabase/migrations/20260517113348_84d0ac2d-4b98-4e56-a0bd-8e32cd3dd08c.sql').read_text().replace('PERFORM net.http_post(', 'PERFORM public.queue_push(')
        launch_fn = re.sub(r"headers := '[^']*'::jsonb", "headers := '{}'::jsonb", launch_fn)
        sql(poll_fn + launch_fn)
        cls.original_poll = sql("SELECT pg_get_functiondef('notify_new_poll()'::regprocedure)")
        cls.original_launch = sql("SELECT pg_get_functiondef('fire_campaign_launch_notification()'::regprocedure)")
        sql((ROOT / '.lovable/security/quiet-campaign-poll-notifications.sql').read_text())
        sql('''
        CREATE TRIGGER notify_insert AFTER INSERT ON polls FOR EACH ROW EXECUTE FUNCTION notify_new_poll();
        CREATE TRIGGER notify_activate AFTER UPDATE OF is_active ON polls FOR EACH ROW WHEN (OLD.is_active=false AND NEW.is_active=true) EXECUTE FUNCTION notify_new_poll();
        CREATE TRIGGER campaign_activate AFTER UPDATE ON poll_campaigns FOR EACH ROW EXECUTE FUNCTION fire_campaign_launch_notification();
        ''')

    def setUp(self):
        sql(f"TRUNCATE users,polls,poll_campaigns,notifications,notification_log,test_pushes; INSERT INTO users VALUES ('{U}','Egypt','female','25-34'); INSERT INTO poll_campaigns VALUES ('{C}',false,false,'mixed','standard');")

    def test_campaign_insert_and_activation_are_quiet(self):
        sql(f"INSERT INTO polls(campaign_id,is_active,question) VALUES ('{C}',true,'Active'),('{C}',false,'Paused'); UPDATE polls SET is_active=true WHERE is_active=false;")
        self.assertEqual(sql('SELECT (SELECT count(*) FROM notifications),(SELECT count(*) FROM notification_log),(SELECT count(*) FROM test_pushes)'), '0|0|0')

    def test_five_campaign_questions_queue_only_one_launch(self):
        sql(f"INSERT INTO polls(campaign_id,is_active,question) SELECT '{C}',false,'Q' FROM generate_series(1,5); UPDATE poll_campaigns SET is_active=true WHERE id='{C}';")
        self.assertEqual(sql('SELECT count(*) FROM polls WHERE is_active'), '5')
        self.assertEqual(sql('SELECT target,count(*) FROM test_pushes GROUP BY target'), 'notify-campaign-launch|1')
        self.assertEqual(sql('SELECT count(*) FROM notifications'), '0')
        sql(f"UPDATE poll_campaigns SET is_active=false,launch_notification_sent=true WHERE id='{C}'; UPDATE poll_campaigns SET is_active=true WHERE id='{C}';")
        self.assertEqual(sql('SELECT count(*) FROM test_pushes'), '1')

    def test_daily_insert_and_activation_keep_notifications(self):
        sql("INSERT INTO polls(is_active,question,target_country,target_gender,target_age_range) VALUES (true,'Daily one','Egypt','female','25-34'),(false,'Daily two','Egypt','female','25-34'); UPDATE polls SET is_active=true WHERE is_active=false;")
        self.assertEqual(sql('SELECT (SELECT count(*) FROM notifications),(SELECT count(*) FROM notification_log),(SELECT count(*) FROM test_pushes)'), '2|2|2')
        self.assertEqual(sql("SELECT count(*) FROM test_pushes WHERE target='send-push-notification' AND payload->>'notification_type'='new_poll' AND payload->'user_ids' @> ('[\"" + U + "\"]')::jsonb"), '2')

    def test_only_campaign_guard_changed(self):
        guard = '  -- Campaign launch uses its single targeted announcement, not one per poll.\n  IF NEW.campaign_id IS NOT NULL THEN\n    RETURN NEW;\n  END IF;\n\n'
        self.assertEqual(sql("SELECT pg_get_functiondef('notify_new_poll()'::regprocedure)").replace(guard, ''), self.original_poll)
        self.assertEqual(sql("SELECT pg_get_functiondef('fire_campaign_launch_notification()'::regprocedure)"), self.original_launch)

if __name__ == '__main__':
    unittest.main(verbosity=2)
