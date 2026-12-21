"""Compute the wheelchair mobility index from facility totals, with any weights.

    python scripts/compute_index.py docs/data/neighborhood_wmi.csv
    python scripts/compute_index.py docs/data/neighborhood_wmi.csv --weights 70 10 20 --out my_scores.csv

Weights are for sidewalks, buffers and stop signs. They are rescaled to sum to 1.
Only the Python standard library is needed.
"""
import argparse
import csv

DEFAULT_WEIGHTS = (50, 20, 30)


def component_scores(row):
    """Return the sidewalk, buffer and stop sign scores, each compared with an ideal network."""
    ideal_sidewalk_km = 2 * float(row["street_km"])  # both sides of every street
    sidewalk = float(row["ada_sidewalk_km"]) / ideal_sidewalk_km
    buffer = float(row["buffered_ada_sidewalk_km"]) / ideal_sidewalk_km
    unsignalized = int(row["intersections"]) - int(row["signalized_intersections"])
    # An area where every intersection has a signal needs no stop signs.
    stop = int(row["stop_signs"]) / (4 * unsignalized) if unsignalized else 1.0
    return sidewalk, buffer, stop


def index(scores, weights):
    total = sum(weights)
    return 100 * sum(score * weight / total for score, weight in zip(scores, weights))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("table")
    parser.add_argument("--weights", nargs=3, type=float, default=DEFAULT_WEIGHTS, metavar=("SIDEWALK", "BUFFER", "STOP"))
    parser.add_argument("--out", help="write the scores to this CSV file")
    args = parser.parse_args()
    if min(args.weights) < 0 or sum(args.weights) == 0:
        parser.error("weights must not be negative, and at least one must be above zero")

    with open(args.table, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    results, largest_gap = [], 0.0
    for row in rows:
        scores = component_scores(row)
        largest_gap = max(largest_gap, abs(index(scores, DEFAULT_WEIGHTS) - float(row["wmi"])))
        results.append((row["geoid"], index(scores, args.weights)))
    results.sort(key=lambda r: -r[1])

    values = sorted(v for _, v in results)
    print(f"{len(rows)} areas. Largest gap from the published scores at the default weights: {largest_gap:.3f} points")
    print(f"Weights {args.weights}: mean {sum(values) / len(values):.1f}, median {values[len(values) // 2]:.1f}, max {values[-1]:.1f}")
    if args.out:
        with open(args.out, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(["rank", "geoid", "wmi"])
            writer.writerows((i, g, round(v, 2)) for i, (g, v) in enumerate(results, 1))


if __name__ == "__main__":
    main()
