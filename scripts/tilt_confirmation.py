"""Offline confirmation study for profile C, using the existing v2 CV splits.

The pressure-derived target is privileged TRAINING information. During replay
only v2 C scores, C features and previously fitted coefficients are available.
"""
from tilt_alarm import (FOLDS, POLICIES, SEEDS, STEP, boundaries, changes, confirmed,
                        crossfit, patient_folds, predictors)
from tilt_signals import DATA, LABELS, CACHE, digest
import tilt_alarm
import tilt_features

from pathlib import Path
import hashlib

import numpy as np
import pandas as pd
import sklearn
from joblib import Parallel, delayed
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler, FunctionTransformer

# Group zero reproduces the published settings. Keep the ten other groups
# separate to measure sensitivity to the patient splits, not as new patients.
REPEATS = (SEEDS,) + tuple(tuple(range(i, i + 3)) for i in range(3, 33, 3))
BUDGETS = (1, 2, 3, 4)
VARIANTS = ("v2", "sustained", "supported")
HALF_LIFE = 20
MIN_AVERAGE = .80
FEATURES = tuple(name + "_d90" for name in (
    "a_hr", "b_dibi", "b_amp", "b_rise", "b_w50", "b_shape", "b_area", "b_slope",
    "c_pat", "b_hr_sd", "b_amp_cv", "c_pat_sd", "b_flow", "b_power",
))


def clipped(x):
    return np.nan_to_num(x).clip(-3., 3.)


def estimate_change(x_train, target_train, x_test):
    """Estimate a fall relative to a person's baseline units, never mmHg."""
    valid = np.isfinite(target_train)
    if not valid.any():
        raise ValueError("No pressure targets in training fold")
    model = make_pipeline(StandardScaler(), FunctionTransformer(clipped), Ridge(alpha=150))
    model.fit(x_train[valid], target_train[valid].clip(-.35, .35))
    return model.predict(x_test)


def auxiliary(frame, fold):
    # The target is minus (median of last 30s - earlier 60s reference).
    # All rows belonging to a held-out person stay out of fit and scaling.
    x = frame.loc[:, list(FEATURES)].to_numpy(float)
    target = -frame.d_sys_d90.to_numpy()
    estimate = np.full(len(frame), np.nan)
    for k in range(FOLDS):
        test = fold == k
        estimate[test] = estimate_change(x[~test], target[~test], x[test])
    if not np.all(np.isfinite(estimate)):
        raise ValueError("Missing out-of-fold estimate")
    return estimate


def fit_one(frame, seed):
    ids, times = frame.id.to_numpy(), frame.tts.to_numpy()
    x = predictors(frame, "C")
    score, cuts = crossfit(x, times, ids, seed, rates=BUDGETS)
    estimate = auxiliary(frame, patient_folds(ids, times, seed))
    return np.column_stack((score, estimate, cuts[:, POLICIES.index("change"), :]))


def cache_key():
    files = [Path(p) for p in (__file__, tilt_alarm.__file__, tilt_features.__file__, LABELS, CACHE)]
    key = [digest(p) for p in files] + [np.__version__, pd.__version__, sklearn.__version__]
    return hashlib.sha256("|".join(key).encode()).hexdigest()


def fit_repeats(frame, jobs, refresh=False):
    """Private, per-seed arrays stay under ignored data/. No pickle input."""
    folder = DATA / "research/confirmation"
    folder.mkdir(exist_ok=True, parents=True)
    tag = cache_key()

    def run(seed):
        path = folder / f"{tag}-{seed}.npy"
        if path.exists() and not refresh:
            z = np.load(path, allow_pickle=False)
        else:
            z = fit_one(frame, seed)
            np.save(path, z, allow_pickle=False)
        if z.shape != (len(frame), 2 + len(BUDGETS)) or not np.isfinite(z).all():
            raise ValueError("Invalid prediction cache. Run with --refresh")
        return z

    return [np.mean(Parallel(n_jobs=jobs, prefer="threads")(delayed(run)(s) for s in group), axis=0)
            for group in REPEATS]


def alarms(scores, estimate, cuts, ids):
    """Causal decisions. Emit only on v2-active windows. Rearm is unchanged."""
    if not np.all(np.isfinite(cuts)) or np.any(cuts <= 0):
        raise ValueError("Change scores require positive finite thresholds")
    delta = changes(scores, ids)
    average = np.empty_like(delta)
    first = boundaries(ids)
    for lo, hi in zip(first, np.r_[first[1:], len(ids)]):
        average[lo:hi] = pd.Series(delta[lo:hi]).ewm(halflife=HALF_LIFE/STEP, adjust=True).mean()
    pair = confirmed(delta, ids)
    result = {}
    for rate, cut in zip(BUDGETS, cuts.T, strict=True):
        base = pair >= cut
        sustained = base & (average >= MIN_AVERAGE * cut)
        result[rate] = dict(v2=base, sustained=sustained, supported=sustained & (estimate > 0))
    return result
