"""Patient-held-out training and alarm evaluation for PulseKin. No web export."""
import os

for key in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[key] = "1"

from itertools import combinations

import numpy as np
import pandas as pd
from joblib import Parallel, delayed
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold

from tilt_signals import STEP

RATES = (1, 2, 4)
SEEDS = (0, 1, 2)
FOLDS = 5
PROFILES = "ABCD"
POLICIES = ("level", "blend", "change")
LEAD, PRE, HORIZON = 30, 300, 120
QUIET = 90 // STEP
MAX_ACTIVE = .15


def boundaries(ids):
    return np.flatnonzero(np.r_[True, ids[1:] != ids[:-1]])


def patient_folds(ids, times, seed):
    first = boundaries(ids)
    if len(first) != len(np.unique(ids)):
        raise ValueError("Non-contiguous patient")
    labels = np.isfinite(times[first])
    groups = np.empty(len(first), dtype=int)
    for k, (_, test) in enumerate(StratifiedKFold(FOLDS, shuffle=True, random_state=seed)
                                  .split(first, labels)):
        groups[test] = k
    return np.repeat(groups, np.diff(np.r_[first, len(ids)]))


def predictors(frame, profile):
    prefixes = tuple(p.lower() + "_" for p in PROFILES[:PROFILES.index(profile) + 1])
    return frame[[c for c in frame if c.startswith(prefixes)]].to_numpy(float)


def fit_score(x, t, train, test):
    # Train specifically on the actionable interval. Near misses are still
    # scored at evaluation, never filtered from the test set.
    y = (t >= LEAD) & (t <= HORIZON)
    use = train & (y | (t > PRE))
    learn = x[use]
    med = np.nanmedian(learn, axis=0)
    scale = np.maximum(1e-6, np.nanstd(learn, axis=0))

    def standardize(a):
        return np.nan_to_num((a - med) / scale).clip(-3., 3.)

    # Keep regularization per observation constant across inner/outer folds.
    model = LogisticRegression(C=6.5 / len(learn), class_weight="balanced", max_iter=300)
    model.fit(standardize(learn), y[use])
    return model.decision_function(standardize(x[test]))


def changes(scores, ids):
    """Compare with prior risk up to T-30s. Never initialize on other patients."""
    starts = boundaries(ids)
    out = np.zeros_like(scores, dtype=float)
    for a, b in zip(starts, np.r_[starts[1:], len(scores)]):
        if b - a <= 3:
            continue
        past = pd.Series(scores[a:b-3]).ewm(halflife=10, adjust=True).mean().to_numpy()
        out[a+3:b] = scores[a+3:b] - past
    return out


def confirmed(score, ids):
    # The first decision alone can never confirm an alarm.
    pair = np.minimum(score, np.roll(score, 1))
    pair[boundaries(ids)] = -np.inf
    return pair


def prior_peak(score, ids, quiet):
    # A new notification requires quiet consecutive inactive bins.
    windows = np.lib.stride_tricks.sliding_window_view
    past = windows(np.r_[np.full(quiet, -np.inf), score[:-1]], quiet)
    group = pd.factorize(ids)[0]
    same = windows(np.r_[np.full(quiet, -1), group[:-1]], quiet) == group[:, None]
    return np.where(same, past, -np.inf).max(axis=1)


def onsets(active, ids, quiet=QUIET):
    return active & (prior_peak(active.astype(float), ids, quiet) < 1)


def policies(score, ids):
    delta = changes(score, ids)
    return score, (score + delta) / 2, delta


def thresholds(score, t, ids, rates=RATES):
    """First crossing of the training FA budget as the cutoff decreases.

    Starts = active decisions minus decisions with recent activity. Evaluate ties as one
    block. Stop at the first excess, before runs can merge into one long alert.
    """
    s = confirmed(score, ids)
    prev = prior_peak(s, ids, QUIET)
    outside = t > PRE
    hours = outside.sum() * STEP / 3600.
    if not hours:
        raise ValueError("No control time for calibration")
    values, cnt = np.unique(s[outside & np.isfinite(s)], return_counts=True)
    paired = np.sort(np.minimum(s, prev)[outside])
    n_adj = len(paired) - np.searchsorted(paired, values[::-1], side="left")
    runs = cnt[::-1].cumsum() - n_adj
    cuts = []
    for rate in rates:
        excess = np.flatnonzero((runs > hours * rate) |
                                (cnt[::-1].cumsum() > outside.sum() * MAX_ACTIVE))
        if not len(excess):
            raise ValueError("Insufficient threshold range")
        cuts.append(np.nextafter(values[::-1][excess[0]], np.inf))
    return np.array(cuts)


def crossfit(x, t, ids, seed, rates=RATES):
    # For each outer fold i, calibrate on the four remaining folds. Prediction
    # on calibration fold j excludes both i and j. A fit omitting i,j can be
    # reused in the reciprocal direction. No test score selects its cutoff.
    fold = patient_folds(ids, t, seed)
    n = len(t)
    held = np.full(n, np.nan)
    inner = np.full((FOLDS, n), np.nan)
    for i, j in combinations(range(FOLDS), 2):
        test = (fold == i) | (fold == j)
        z = fit_score(x, t, ~test, test)
        inner[i, fold == j] = z[fold[test] == j]
        inner[j, fold == i] = z[fold[test] == i]
    cuts = np.empty((n, len(POLICIES), len(rates)))
    for i in range(FOLDS):
        test = fold == i
        tr = ~test
        held[test] = fit_score(x, t, tr, test)
        cal = inner[i, tr]
        if not np.all(np.isfinite(cal)):
            raise ValueError("Incomplete inner prediction")
        for j, score in enumerate(policies(cal, ids[tr])):
            cuts[test, j] = thresholds(score, t[tr], ids[tr], rates)
    return held, cuts


def predict(frame, profile, jobs):
    x = predictors(frame, profile)
    t = frame.tts.to_numpy()
    ids = frame.id.to_numpy()
    fits = Parallel(n_jobs=jobs, prefer="threads")(delayed(crossfit)(x, t, ids, seed) for seed in SEEDS)
    return np.stack([z[0] for z in fits]), np.stack([z[1] for z in fits])


def evaluate(active, t, ids, quiet=QUIET):
    first = boundaries(ids)
    events = onsets(active, ids, quiet)
    useful = (t >= LEAD) & (t <= PRE)
    outside = t > PRE
    hours = int(outside.sum()) * STEP / 3600.
    leads = np.maximum.reduceat(np.where(events & useful, t, 0.), first)
    pos = np.isfinite(t[first])
    hits = leads[pos] > 0
    early = leads[leads > 0]
    fa = int((events & outside).sum())
    return dict(
        detected=int(hits.sum()), positives=len(hits), sensitivity=round(float(hits.mean()), 4),
        false_alarms=fa, fa_h=round(fa / hours, 4),
        negatives_alerted=int(np.logical_or.reduceat(events, first)[~pos].sum()),
        lead_at_least_60_s=int((leads >= 60).sum()),
        lead_median_s=float(np.median(early)) if len(early) else None,
        active_outside_pct=round(float(active[outside].mean() * 100), 3),
        late_starts=int((events & (t < LEAD)).sum()),
        new_starts=int(events.sum()),
    ), hits


def summarize(level, cuts, t, ids):
    result, outcomes = {}, {}
    for j, (policy, z) in enumerate(zip(POLICIES, policies(level, ids))):
        result[policy] = {"auroc_120s": round(float(roc_auc_score(t <= HORIZON, z)), 4)}
        for k, rate in enumerate(RATES):
            alarm = confirmed(z, ids) >= cuts[:, j, k]
            m, hits = evaluate(alarm, t, ids)
            result[policy][str(rate)] = m
            outcomes[policy, rate] = hits
    return result, outcomes
