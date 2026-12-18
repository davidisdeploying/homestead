import unittest
from monitor_service import observed_prices

class ObservedPricesTest(unittest.TestCase):
    def quote(self, source, price, day, **extra):
        return {'property_id':'home','source':source,'price':price,'price_observed_at':f'2026-01-{day:02}T10:00:00Z',**extra}
    def result(self, quotes, **prop):
        return observed_prices([{'id':'home','price':400000,**prop}],quotes)
    def test_latest_price_timestamp_wins_not_latest_status_timestamp(self):
        quotes=[self.quote('redfin',400000,1,last_observed_at='2026-01-20T10:00:00Z'),self.quote('zillow',390000,4)]
        self.assertEqual(self.result(quotes)['home']['price'],390000)
        self.assertEqual(self.result(quotes)['home']['source'],'zillow')
    def test_equal_time_disagreement_is_explicit_and_never_arbitrarily_selected(self):
        q=self.result([self.quote('redfin',400000,1),self.quote('zillow',390000,1)])['home']
        self.assertTrue(q['conflict']); self.assertIsNone(q['price'])
    def test_equal_price_across_sources_is_safe_and_deterministic(self):
        quotes=[self.quote('zillow',390000,1),self.quote('redfin',390000,1)]
        self.assertEqual(self.result(quotes),self.result(list(reversed(quotes))))
        self.assertFalse(self.result(quotes)['home']['conflict'])
    def test_manual_price_blocks_older_or_equal_source_until_newer_evidence(self):
        props={'priceUpdatedAt':'2026-01-04T10:00:00Z'}
        self.assertEqual(self.result([self.quote('redfin',390000,4)],**props),{})
        self.assertEqual(self.result([self.quote('redfin',380000,5)],**props)['home']['price'],380000)
    def test_unknown_invalid_and_zero_are_never_prices(self):
        for price in (None,0,-1,True,'390000',float('nan'),float('inf')):
            with self.subTest(price=price):self.assertEqual(self.result([self.quote('redfin',price,1)]),{})
    def test_untracked_or_invalid_timestamp_cannot_project(self):
        self.assertEqual(observed_prices([], [self.quote('redfin',390000,1)]),{})
        self.assertEqual(self.result([self.quote('redfin',390000,1,price_observed_at='unknown')]),{})
        self.assertEqual(self.result([self.quote('redfin',390000,1,price_observed_at='2026-01-01')]),{})

if __name__=='__main__': unittest.main()
