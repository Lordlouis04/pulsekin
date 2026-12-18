"""Compare profile C confirmation rules to the deployed v2 study offline."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

from tilt_confirmation import (BUDGETS, HALF_LIFE, MIN_AVERAGE, REPEATS, VARIANTS,
                               alarms, cache_key, fit_repeats)
from tilt_alarm import LEAD, PRE, STEP, QUIET, boundaries, evaluate, onsets
from tilt_features import cohort
from tilt_signals import ARCHIVE, ROOT, START

import numpy as np
from scipy.stats import binomtest

SOURCE = ROOT / "web/data/avisos.json"
OUT = SOURCE.with_name("confirmacion.json")


def paired(base, candidate, times, ids):
    """Paired, stratified subject bootstrap of *fixed* out-of-fold predictions."""
    first = boundaries(ids)
    pos = np.isfinite(times[first])
    outside = times > PRE
    useful = (times >= LEAD) & (times <= PRE)

    def totals(active):
        starts = onsets(active, ids)
        hit = np.logical_or.reduceat(starts & useful, first)
        fa = np.add.reduceat(starts & outside, first)
        return hit, fa

    ref_hit, ref_fa = totals(base)
    hit, fa = totals(candidate)
    time = np.add.reduceat(outside, first) * STEP / 3600.
    rng = np.random.default_rng(20261218)
    ix = np.hstack([rng.choice(np.flatnonzero(mask), (5000, int(mask.sum()))) for mask in (pos, ~pos)])
    diff = (fa - ref_fa)[ix].sum(axis=1) / time[ix].sum(axis=1)
    return dict(
        lost=int((ref_hit & ~hit).sum()), gained=int((hit & ~ref_hit).sum()),
        spared=int(((ref_fa > 0) & (fa == 0) & ~pos).sum()),
        newly_alerted=int(((ref_fa == 0) & (fa > 0) & ~pos).sum()),
        delta_fa_h_ci95=np.quantile(diff, [.025, .975]).round(4).tolist(),
    )


def describe(active, times, ids):
    stats, _ = evaluate(active, times, ids)
    ci = binomtest(stats["detected"], stats["positives"]).proportion_ci(method="wilson")
    events = onsets(active, ids)
    first = boundaries(ids)

    def hits(shift):
        eligible = (times + shift >= LEAD) & (times + shift <= PRE)
        return np.logical_or.reduceat(events & eligible, first)

    stats["ci95"] = [round(float(bound), 4) for bound in ci]
    stats["negative_starts"] = int(events[~np.isfinite(times)].sum())
    # No extra follow-up is invented when checking plausible label shifts.
    stats["timing"] = {str(s): int(hits(s).sum()) for s in (-30, -15, 0, 15, 30)}
    event_time = times[first] + START
    stats["before_2100"] = int((hits(0) & (event_time < 2100)).sum())
    return stats


def generate(archive, jobs, refresh):
    source = SOURCE.read_bytes()
    ref = json.loads(source)
    key = cache_key()
    frame, _ = cohort(archive)
    ids, times = frame.id.to_numpy(), frame.tts.to_numpy()
    first = boundaries(ids)
    positives = int(np.isfinite(times[first]).sum())
    hours = float((times > PRE).sum()) * STEP / 3600.
    if (ref["schema"], ref["people"], ref["episodes"], ref["windows"], ref["hours"],
            ref["quiet"], ref["lead"], ref["seeds"]) != (
            1, len(first), positives, len(ids), hours, QUIET * STEP, [LEAD, PRE], list(REPEATS[0])):
        raise ValueError("Rebuild avisos.json for this cohort and protocol")
    predictions = fit_repeats(frame, jobs, refresh)
    if source != SOURCE.read_bytes() or cache_key() != key:
        raise ValueError("Inputs changed during computation")
    runs = [alarms(x[:, 0], x[:, 1], x[:, 2:], ids) for x in predictions]
    rows = {}
    for rate in BUDGETS:
        group = runs[0][rate]
        rows[str(rate)] = row = {}
        for variant in VARIANTS:
            m = describe(group[variant], times, ids)
            if variant == "v2" and str(rate) in ref["results"]["C"]["change"]:
                baseline = ref["results"]["C"]["change"][str(rate)]
                if any(m.get(k) != v for k, v in baseline.items() if k != "by_seed"):
                    raise ValueError(f"Different v2 result for {rate}/h")
            m["paired"] = paired(group["v2"], group[variant], times, ids)
            # Each item is a fresh three-repeat ensemble, using the same people.
            m["checks"] = []
            for run in runs[1:]:
                stats, _ = evaluate(run[rate][variant], times, ids)
                m["checks"].append([stats[k] for k in ("detected", "false_alarms", "negatives_alerted")])
            row[variant] = m
            print(rate, variant, m["detected"], m["false_alarms"], m["fa_h"], m["negatives_alerted"],
                  m["lead_median_s"], np.mean(m["checks"], axis=0).round(2), flush=True)
    return dict(schema=1, sourceHash=hashlib.sha256(source.replace(b"\r\n", b"\n")).hexdigest(),
                people=len(first), episodes=positives, hours=hours, windows=len(times),
                before_2100=int((times[first]+START < 2100).sum()),
                halfLife=HALF_LIFE, minimum=MIN_AVERAGE, groups=REPEATS, rows=rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, default=ARCHIVE)
    parser.add_argument("--jobs", type=int, default=3)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    result = generate(args.archive, args.jobs, args.refresh)
    with NamedTemporaryFile("w", dir=OUT.parent, encoding="utf-8", newline="\n", delete=False) as tmp:
        json.dump(result, tmp, allow_nan=False, separators=(",", ":"))
        tmp.write("\n")
    os.replace(tmp.name, OUT)
    print("OK", OUT.name)
