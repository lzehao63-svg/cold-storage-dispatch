"""Reproduce the July ridge backtest and audit archived alert predictions.

Requires NumPy. No model service, network, equipment or synthetic observations.
Run without arguments to check the summary, or with --write to regenerate it.
"""
import argparse
import csv
from datetime import datetime, timedelta
import hashlib
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
START = datetime(2026, 7, 1)
SUMMARY = ROOT / "reproduce" / "learning.json"


def samples(times, values, horizon):
    starts = np.arange(3, len(times) - horizon)
    room = values[:, :4]
    warmest = room.max(axis=1)
    gap = warmest - room.min(axis=1)
    return_air = values[:, 4]
    hours = np.asarray([times[index].hour for index in starts])
    phase = hours * 2 * np.pi / 24
    features = np.column_stack(
        (
            warmest[starts],
            warmest[starts] - warmest[starts - 1],
            warmest[starts] - warmest[starts - 3],
            gap[starts],
            return_air[starts],
            return_air[starts] - return_air[starts - 1],
            np.sin(phase),
            np.cos(phase),
        )
    )
    future_peak = np.column_stack(
        [warmest[starts + lead] for lead in range(1, horizon + 1)]
    ).max(axis=1)
    return starts, hours, features, future_peak


def fit_ridge(features, target, train):
    current = features[:, 0]
    training_changes = (target - current)[train]
    # Fit changes in temperature so the point forecast always uses the current reading.
    center = features[train].mean(axis=0)
    scale = features[train].std(axis=0)
    scale[scale == 0] = 1
    normalized = (features - center) / scale
    x_train = normalized[train]
    penalty = 10.0 * np.eye(x_train.shape[1])
    coefficients = np.linalg.solve(
        x_train.T @ x_train + penalty,
        x_train.T @ (training_changes - training_changes.mean()),
    )
    return current + training_changes.mean() + normalized @ coefficients


def backtest(raw):
    """First 16 days for fitting, then score exactly the same 357 timestamps."""
    values = np.asarray(raw["temperature"], dtype=float)
    if values.shape != (744, 9) or not np.isfinite(values).all():
        raise ValueError("Expected 744 complete July temperature rows")
    times = [START + timedelta(hours=i) for i in range(len(values))]
    t, _, x, observed = samples(times, values[:, [0, 1, 2, 3, 8]], 3)
    # At midnight exclude windows whose last measurement has not arrived.
    settled = t + 3
    fixed = fit_ridge(x, observed, settled < 16 * 24)
    day_stats = []
    daily = np.full(len(t), np.nan)
    for day in range(16, 31):
        known = settled < day * 24
        selected = t // 24 == day
        daily[selected] = fit_ridge(x, observed, known)[selected]
        day_stats.append(dict(
            day=day+1, training=int(known.sum()), tested=int(selected.sum()),
            fixed_mae=round(float(np.abs(fixed[selected]-observed[selected]).mean()), 9),
            daily_mae=round(float(np.abs(daily[selected]-observed[selected]).mean()), 9)))
    scored = t >= 16 * 24
    if not np.all(np.isfinite(daily[scored])) or not np.array_equal(t[scored], np.arange(384, 741)):
        raise ValueError("Incomplete evaluation window")

    def stats(pred):
        diff = observed[scored] - pred[scored]
        return dict(mae=round(float(np.abs(diff).mean()), 9),
                    under_gt_03=int((diff > 0.30001).sum()))

    return dict(count=int(scored.sum()), current=stats(x[:, 0]), fixed=stats(fixed),
                daily=stats(daily), days=day_stats)


def compare_alerts(raw):
    """Audit predictions, not LLM generation. Rebuild labels from the eight probes."""
    with (ROOT / "agents-log.csv").open(encoding="utf-8-sig") as stream:
        rows = list(csv.DictReader(stream))
    sensors = np.rint(np.array(raw["temperature"])[:, :8]*10).astype(int)
    labels = []
    for row in rows:
        hour = (datetime.fromisoformat(row["较贵时段"]) - START) // timedelta(hours=1)
        if not 0 <= hour < len(sensors)-1:
            raise ValueError("Missing temperature endpoint")
        delta = sensors[hour] - sensors[hour+1]
        both = int(all((group >= 1).sum() >= 3 for group in (delta[:4], delta[4:])))
        if both != int(row["实测同步降温"]):
            raise ValueError("Label differs from the measured probes")
        labels.append(both)
    y = np.asarray(labels)

    def score(key):
        p = np.array([float(row[key]) for row in rows])
        if not ((p >= 0) & (p <= 1)).all():
            raise ValueError("Invalid probability")
        alert = p >= 0.5
        return dict(prompts=int(alert.sum()), hits=int(y[alert].sum()),
                    missed=int(y[~alert].sum()), false=int((1-y[alert]).sum()),
                    brier=round(float(((p-y)**2).mean()), 9))

    return dict(count=len(rows), original=score("旧模型概率"), agents=score("新模型概率"),
                competition=score("每日竞选概率"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    source = ROOT / "observations.js"
    raw = json.loads(source.read_text(encoding="utf8").split("=", 1)[1].rsplit(";", 1)[0])
    out = {"inputs": {f: hashlib.sha256((ROOT/f).read_bytes()).hexdigest()
                      for f in ("observations.js", "agents-log.csv")},
           "temperature": backtest(raw), "alerts": compare_alerts(raw)}
    if args.write:
        SUMMARY.write_text(json.dumps(out, ensure_ascii=False, indent=2)+"\n", encoding="utf8")
    elif out != json.loads(SUMMARY.read_text(encoding="utf8")):
        raise ValueError("July model checks differ from the archived results")
    print(out["temperature"]["fixed"], out["temperature"]["daily"])
    print(out["alerts"])


if __name__ == "__main__":
    main()
