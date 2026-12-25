"""Reuses the isolated guest-result fixture, never shared Cloud rows."""
import importlib.util, unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('guest_fixture',Path(__file__).with_name('guest-result-tally.test.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class ConsumerTeaser(m.GuestTally):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        m.sql('ALTER TABLE votes ADD COLUMN voter_gender text; ALTER TABLE votes ADD COLUMN voter_age_range text;')
        m.sql((m.ROOT/'drizzle/migrations/0034_consumer_single_demographic_teaser.sql').read_text())
        m.sql((m.ROOT/'drizzle/migrations/0035_consumer_teaser_existing_age_groups.sql').read_text())
    def seed(self,total=20,group=5,tie=False,age=False):
        m.sql(f"DELETE FROM votes; INSERT INTO votes(poll_id,user_id,choice,voter_gender,voter_age_range) SELECT '{m.P}',CASE WHEN i=1 THEN '{m.U}'::uuid ELSE gen_random_uuid() END,CASE WHEN {str(tie).lower()} AND i<={group}//2 THEN 'B' ELSE 'A' END,CASE WHEN i<={group} AND NOT {str(age).lower()} THEN 'Female' ELSE NULL END,CASE WHEN i<={group} AND {str(age).lower()} THEN '18-24' ELSE NULL END FROM generate_series(1,{total}) i".replace('//','/'))
    def teaser(self,role='authenticated',uid=m.U):return m.sql(f"SELECT * FROM get_consumer_demographic_teaser('{m.P}')",role,uid)
    def test_overall_minimum_is_twenty_member_votes(self):
        self.seed(total=19);self.assertEqual(self.teaser(),'')
        m.sql(f"INSERT INTO guest_result_picks(poll_id,device_token,choice) SELECT '{m.P}',gen_random_uuid(),'A' FROM generate_series(1,20)")
        self.assertEqual(self.teaser(),'')
        self.seed(total=20);self.assertEqual(self.teaser(),'gender|female|A')
    def test_named_group_needs_five_votes_and_ties_are_hidden(self):
        self.seed(group=4);self.assertEqual(self.teaser(),'')
        self.seed(group=5);self.assertEqual(self.teaser(),'gender|female|A')
        self.seed(group=6,tie=True);self.assertEqual(self.teaser(),'')
    def test_only_one_age_or_gender_line_no_counts_or_percentages(self):
        self.seed(age=True);self.assertEqual(self.teaser(),'age|18-24|A')
        m.sql("UPDATE votes SET voter_gender='Male'")
        self.assertEqual(self.teaser(),'gender|male|A')
    def test_guest_nonvoter_and_unreleased_cannot_read_teaser(self):
        self.seed()
        m.sql(f"SELECT * FROM get_consumer_demographic_teaser('{m.P}')",'anon',fail=True)
        self.assertEqual(self.teaser(uid='40000000-0000-0000-0000-000000000002'),'')
        m.sql(f"UPDATE polls SET starts_at=now()+interval '1 day' WHERE id='{m.P}'")
        self.assertEqual(self.teaser(),'')
if __name__=='__main__':unittest.main()
