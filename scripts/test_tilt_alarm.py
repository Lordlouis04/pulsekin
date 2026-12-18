"""Run with python -m unittest discover -s scripts -p test_tilt_alarm.py."""
import unittest
import zipfile

from tilt_alarm import (RATES, STEP, changes, confirmed, crossfit, evaluate,
                        onsets, patient_folds, predictors, thresholds)
from tilt_features import features
from tilt_signals import ARCHIVE, FS, bins, read_record
import numpy as np
import pandas as pd


class AlarmTests(unittest.TestCase):
    def test_confirm_then_rearm_and_reset_between_people(self):
        g = np.repeat([1, 2], 16)
        p = np.zeros(32)
        p[[0, 1, 3, 4, 14, 15, 16, 17]] = 2.
        a = confirmed(p, g) >= 1
        np.testing.assert_array_equal(np.flatnonzero(a), [1, 4, 15, 17])
        np.testing.assert_array_equal(np.flatnonzero(onsets(a, g)), [1, 15, 17])
        np.testing.assert_array_equal(changes(p, g)[16:], changes(p[16:], g[16:]))

    def test_boundaries_and_preexisting_alert(self):
        g = np.repeat(np.arange(5), 4)
        t = np.array([310, 300, 290, 280, 320, 310, 300, 290, 50, 40, 30, 20,
                      49, 39, 29, 19, *([np.inf] * 4)])
        a = np.zeros(len(t), dtype=bool)
        a[[1, 5, 6, 7, 10, 14, 18]] = True
        stats, hits = evaluate(a, t, g)
        np.testing.assert_array_equal(hits, [True, False, True, False])
        self.assertEqual(stats["false_alarms"], 2)
        self.assertEqual(stats["negatives_alerted"], 1)
        self.assertEqual(stats["lead_at_least_60_s"], 1)
        self.assertEqual(stats["lead_median_s"], 165.)
        self.assertEqual(stats["late_starts"], 1)

    def test_thresholds_count_real_notifications_including_ties(self):
        rng = np.random.default_rng(2026)
        g = np.repeat(np.arange(20), 210)
        t = np.full(len(g), np.inf)
        z = rng.normal(size=len(g)).round(2)
        c = thresholds(z, t, g)
        self.assertTrue(np.all(np.diff(c) <= 0))
        pair = confirmed(z, g)
        for rate, cut in zip(RATES, c):
            active = pair >= cut
            self.assertLessEqual(onsets(active, g).sum(), rate * len(g) * STEP / 3600.)
            self.assertLessEqual(active.mean(), .15)
            below = pair >= np.nextafter(cut, -np.inf)
            self.assertGreater(onsets(below, g).sum(), rate * len(g) * STEP / 3600.)

    def test_held_out_data_cannot_change_its_own_calibration_or_peers(self):
        rng = np.random.default_rng(9)
        ids = np.repeat(np.arange(30), 90)
        t = np.where(ids % 2, np.tile(np.arange(900, 0, -10), 30), np.inf)
        x = rng.normal(size=(len(t), 4))
        fold = patient_folds(ids, t, 1)
        self.assertTrue(np.all(np.diff(fold.reshape(-1, 90), axis=1) == 0))
        test = fold == 0
        z1, c1 = crossfit(x, t, ids, 1)
        changed = ids == ids[test][0]
        x[changed] *= -4
        t[test & np.isfinite(t)] += 42
        z2, c2 = crossfit(x, t, ids, 1)
        np.testing.assert_array_equal(c1[test], c2[test])
        np.testing.assert_array_equal(z1[test & ~changed], z2[test & ~changed])

    def test_labels_and_clock_are_never_predictors(self):
        d = pd.DataFrame([dict(a_hr=1, b_flow=2, c_pat=3, d_map=4, id=1, T=8, tts=17, positive=1)])
        for i, key in enumerate("ABCD", start=1):
            np.testing.assert_array_equal(predictors(d, key)[0], np.arange(1, i + 1))

    def check_prefix(self, p, e):
        short = bins(p[:580*FS], e[:580*FS])
        full = bins(p, e)
        pd.testing.assert_frame_equal(short, full.loc[:580], check_exact=True)
        a = features(short.assign(id=0).reset_index())
        b = features(full.assign(id=0).reset_index())
        pd.testing.assert_frame_equal(a, b.loc[:580], check_exact=True)

    def test_future_samples_never_change_prior_features(self):
        t = np.arange(700 * FS) / FS
        p = 90 + 15 * np.sin(2*np.pi*t*1.16)
        p[t >= 580] *= 3
        self.check_prefix(p, np.sin(2*np.pi*t*9))

    @unittest.skipUnless(ARCHIVE.is_file(), "Local tilt archive required")
    def test_real_prefix(self):
        with zipfile.ZipFile(ARCHIVE) as z:
            names = sorted(n for n in z.namelist() if n.lower().endswith(".txt"))
        for name in (names[0], names[len(names)//2], names[-1]):
            self.check_prefix(*read_record(ARCHIVE, name))


if __name__ == "__main__":
    unittest.main()
