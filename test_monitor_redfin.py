"""Sanitized status-card/subject formats observed in four real emails 2026-10-18.

Fictional street names/prices replace original values. Only verified sender and
observed subject/card syntax are covered; no other home's subject label propagates.
"""
import unittest
from scout.parse_redfin import parse_redfin_alert

CARD = '$400,000\n3 Beds · 2 Baths · 1,900 Sq. Ft.\n1 Example St, Garland, TX 75040\nTour home'
OTHER = '$360,000\n4 Beds · 2 Baths · 2,100 Sq. Ft.\n2 Sample Rd, Richardson, TX 75081\nTour home'


class RedfinStatusFixtureTest(unittest.TestCase):
    def parse(self, subject, body):
        return parse_redfin_alert({}, {'headers':{'subject':subject}, 'plain':body, 'html':''})['leads']

    def test_observed_subject_status_attaches_only_to_exact_primary_card(self):
        for status in ('Pending','Contingent','Sold'):
            leads=self.parse(f'{status} in Garland: 1 Example St and 1 more updates',CARD+'\n'+OTHER)
            self.assertEqual(leads[0]['listing_status'],status)
            self.assertNotIn('listing_status',leads[1])

    def test_sold_last_listed_is_status_not_a_sale_or_current_asking_price(self):
        leads=self.parse('Updates',CARD.replace('$400,000','Sold - Last Listed at $400,000'))
        self.assertEqual(leads[0]['listing_status'],'Sold');self.assertNotIn('price',leads[0])

    def test_subject_mismatch_or_duplicate_address_does_not_guess(self):
        leads=self.parse('Pending in Garland: 9 Different St and 1 more updates',CARD+'\n'+OTHER)
        self.assertTrue(all('listing_status' not in lead for lead in leads))
        leads=self.parse('Pending in Garland: 1 Example St and 1 more updates',CARD+'\n'+CARD)
        self.assertTrue(all('listing_status' not in lead for lead in leads))

    def test_recommendations_do_not_inherit_status(self):
        leads=self.parse('Pending in Garland: 1 Example St and 1 more updates', CARD+'\nNearby similar homes\n'+OTHER)
        self.assertEqual(len(leads),1);self.assertEqual(leads[0]['listing_status'],'Pending')

    def test_conflicting_body_and_subject_is_unknown(self):
        leads=self.parse('Pending in Garland: 1 Example St and 1 more updates',CARD.replace('$400,000','Sold - Last Listed at $400,000'))
        self.assertNotIn('listing_status',leads[0])


if __name__=='__main__':unittest.main()
