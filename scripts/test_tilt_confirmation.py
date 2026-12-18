"""Synthetic tests for patient separation, causal replay and paired evaluation."""
import unittest

from tilt_confirmation import (BUDGETS, FEATURES, REPEATS, VARIANTS, alarms, auxiliary, fit_one)
from tilt_alarm import crossfit, patient_folds, predictors
from export_confirmation import describe, paired

import numpy as np
import pandas as pd


def sample():
    rng = np.random.default_rng(42)
    ids = np.repeat(np.arange(30), 90)
    df = pd.DataFrame(rng.normal(size=(len(ids), len(FEATURES))), columns=FEATURES)
    df["id"] = ids
    df["tts"] = np.where(ids % 2, np.tile(np.arange(900, 0, -10), 30), np.inf)
    df["d_sys_d90"] = .1 * df.b_amp_d90 + .05 * df.c_pat_d90
    return df


class ConfirmationTest(unittest.TestCase):
    def test_bp_never_enters_held_out_predictions(self):
        frame = sample()
        ids = frame.id.to_numpy()
        t = frame.tts.to_numpy()
        fold = patient_folds(ids, t, 0)
        first = fit_one(frame, 0)
        self.assertTrue(all(c.startswith(("a_", "b_", "c_")) for c in FEATURES))
        # Make the clinical reference for test people completely unavailable.
        frame.loc[fold == 2, "d_sys_d90"] = np.nan
        second = fit_one(frame, 0)
        np.testing.assert_array_equal(second[fold == 2], first[fold == 2])
        np.testing.assert_array_equal(second[:, 0], first[:, 0])
        np.testing.assert_array_equal(second[:, 2:], first[:, 2:])
        with self.assertRaises(ValueError):
            auxiliary(frame.assign(d_sys_d90=np.nan), fold)

    def test_existing_budgets_are_unchanged(self):
        frame = sample()
        extended = fit_one(frame, 2)
        score, cuts = crossfit(predictors(frame, "C"), frame.tts.to_numpy(), frame.id.to_numpy(), 2)
        np.testing.assert_array_equal(extended[:, 0], score)
        np.testing.assert_array_equal(extended[:, [2, 3, 5]], cuts[:, 2])
        self.assertEqual(len(set(s for group in REPEATS for s in group)), 33)

    def test_filters_only_confirm_active_windows_and_ignore_future(self):
        rng = np.random.default_rng(11)
        ids = np.repeat([0, 1], 120)
        scores = rng.normal(size=len(ids))
        pressure = rng.normal(size=len(ids))
        cuts = np.tile([1.2, .95, .7, .5], (len(ids), 1))
        z = alarms(scores, pressure, cuts, ids)
        selection = slice(120, 209)
        w = alarms(scores[selection], pressure[selection], cuts[selection], ids[selection])
        for r in BUDGETS:
            for name in VARIANTS:
                np.testing.assert_array_equal(z[r][name][selection], w[r][name])
            self.assertFalse((z[r]["supported"] & ~z[r]["sustained"]).any())
            self.assertFalse((z[r]["sustained"] & ~z[r]["v2"]).any())
            self.assertFalse((z[r]["supported"] & (pressure <= 0)).any())
        with self.assertRaises(ValueError):
            alarms(scores, pressure, cuts*0, ids)

    def test_equal_counts_can_mask_different_people(self):
        ids = np.repeat(np.arange(4), 5)
        t = np.r_[np.tile([70, 60, 50, 40, 30], 2), np.full(10, np.inf)]
        v2, alt = np.zeros((2, len(t)), dtype=bool)
        v2[[1, 11]] = True
        alt[[9, 16]] = True
        result = paired(v2, alt, t, ids)
        for k in ("lost", "gained", "spared", "newly_alerted"):
            self.assertEqual(result[k], 1)
        self.assertEqual(describe(alt, t, ids)["timing"]["-30"], 0)
        self.assertEqual(describe(v2, t, ids)["timing"]["-30"], 1)
        self.assertEqual(describe(v2, t, ids)["negative_starts"], 1)


if __name__ == "__main__":
    unittest.main()
