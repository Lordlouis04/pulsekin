"""Recreate the aggregate-only experimental alarms panel. No model deployment."""
import argparse
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

from tilt_alarm import (POLICIES, PROFILES, SEEDS, RATES, HORIZON, PRE, LEAD, QUIET, STEP,
                        boundaries, predict, summarize)
from tilt_features import cohort
from tilt_signals import ARCHIVE, ROOT, digest, LABELS
import numpy as np
from scipy.stats import binomtest

SUMMARY = ROOT / "web/data/resultados.json"
OUT = SUMMARY.with_name("avisos.json")


def generate(archive, jobs):
    snapshot = SUMMARY.read_bytes()
    reference = json.loads(snapshot)
    source = reference["source"]
    if source != "ml_v2/reports/watch_v1.json" or digest(ROOT / source)[:12] != reference["hashes"][source]:
        raise ValueError("Update resultados.json first")
    label_hash = digest(LABELS)
    frame, labels = cohort(archive)
    ids, times = frame.id.to_numpy(), frame.tts.to_numpy()
    pos = int(np.isfinite(times[boundaries(ids)]).sum())
    people = frame.id.nunique()
    if (people, pos, len(frame), len(labels), int(labels.positive.sum())) != (
            reference["watch"]["personas"], reference["watch"]["con_sincope"],
            reference["watch"]["ventanas"], reference["flow"]["total"], reference["flow"]["positives"]):
        raise ValueError("Cohort mismatch")
    hours = float((times > PRE).sum()) * STEP / 3600.
    results = {}
    for key in PROFILES:
        scores, cuts = predict(frame, key, jobs)
        stats, _ = summarize(scores.mean(axis=0), cuts.mean(axis=0), times, ids)
        repeats = [summarize(s, c, times, ids)[0] for s, c in zip(scores, cuts)]
        for policy in POLICIES:
            for rate in map(str, RATES):
                m = stats[policy][rate]
                ci = binomtest(m["detected"], pos).proportion_ci(method="wilson")
                m["ci95"] = [round(float(bound), 4) for bound in ci]
                m["by_seed"] = [[r[policy][rate]["detected"], r[policy][rate]["fa_h"]] for r in repeats]
        results[key] = stats
        print(key, {p: [(stats[p][str(n)]["detected"], stats[p][str(n)]["fa_h"])
                        for n in RATES] for p in POLICIES}, flush=True)
    if (snapshot != SUMMARY.read_bytes() or label_hash != digest(LABELS)
            or digest(ROOT / source)[:12] != reference["hashes"][source]):
        raise ValueError("Inputs changed during computation")
    return dict(schema=1, sourceHash=reference["hashes"][source], people=people, episodes=pos,
                windows=len(times), hours=hours, horizon=HORIZON, lead=[LEAD, PRE],
                quiet=STEP*QUIET, seeds=SEEDS, results=results)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, default=ARCHIVE)
    parser.add_argument("--jobs", type=int, default=3)
    args = parser.parse_args()
    data = generate(args.archive, args.jobs)
    with NamedTemporaryFile("w", dir=OUT.parent, encoding="utf-8", delete=False) as tmp:
        json.dump(data, tmp, allow_nan=False, indent=2)
        tmp.write("\n")
    os.replace(tmp.name, OUT)
    print("OK", OUT.name)
