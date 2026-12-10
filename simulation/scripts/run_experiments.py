import argparse
import csv
import hashlib
import json
import sys
from argparse import Namespace
from os import environ
from pathlib import Path
from statistics import mean
from tempfile import mkdtemp
from xml.etree import ElementTree as ET

from emergency_priority import AMBULANCE, NETWORK, PrioritySettings, Stage
from run_baseline import CONFIG, SIGNAL_FIELDS, SIMULATION, VEHICLE_FIELDS, run_scenario


DEMAND = SIMULATION / "routes" / "single_junction.rou.xml"
METRICS = (
    "mean_waiting_s", "mean_time_loss_s", "mean_travel_s", "max_queue_vehicles",
    "mean_queue_vehicles", "arrived", "remaining", "throughput_veh_h",
)


def input_hashes():
    return {file.name: hashlib.sha256(file.read_bytes()).hexdigest() for file in (NETWORK, DEMAND, CONFIG)}


def write_json(path, data):
    with path.open("x", encoding="utf-8") as stream:
        json.dump(data, stream, indent=2, allow_nan=False)
        stream.write("\n")


def write_csv(path, fields, rows):
    with path.open("x", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fields)
        writer.writeheader()
        writer.writerows(rows)


def export_run(folder, summary, hashes, scheduled_departure_s):
    name = "priority_summary.json" if summary["priority"] else "baseline_summary.json"
    write_json(folder / name, {**summary, "input_sha256": hashes, "scheduled_departure_s": scheduled_departure_s})
    write_csv(folder / "vehicle_metrics.csv", VEHICLE_FIELDS, (
        {**row, "route_edges": " ".join(row["route_edges"])} for row in summary["vehicles"]
    ))
    write_csv(folder / "signal_events.csv", SIGNAL_FIELDS, summary["phase_transitions"])
    fields = ("time_s", "event", "controller_state", "vehicle_id", "signal_id")
    events = summary["priority"]["events"] if summary["priority"] else []
    write_csv(folder / "emergency_events.csv", (*fields, "details_json"), (
        {**{key: event[key] for key in fields}, "details_json": json.dumps(
            {key: value for key, value in event.items() if key not in fields}, sort_keys=True
        )} for event in events
    ))


def paired_result(seed, baseline, priority):
    amb_a, amb_b = baseline["ambulance"] or {}, priority["ambulance"] or {}
    control = priority["priority"]
    same_ambulance = all(amb_a.get(key) == amb_b.get(key) for key in ("vehicle_id", "route_edges", "departure_s"))
    comparable = (
        baseline["status"] == priority["status"] == "completed"
        and baseline["seed"] == priority["seed"] == seed
        and baseline["sumo_version"] == priority["sumo_version"]
        and same_ambulance
        and amb_a.get("travel_time_s") is not None and amb_b.get("travel_time_s") is not None
    )
    verified_priority = bool(
        control and control["actual_green_time_s"] is not None
        and control["junction_exit_s"] is not None and control["final_state"] == Stage.NORMAL
        and any(event["event"] == "passage_confirmed" for event in control["events"])
        and any(event["event"] == "fixed_cycle_resumed" for event in control["events"])
    )
    travel_a, travel_b = amb_a.get("travel_time_s"), amb_b.get("travel_time_s")
    row = {
        "seed": seed, "baseline_status": baseline["status"], "priority_status": priority["status"],
        "comparable": comparable, "priority_passage_and_recovery_verified": verified_priority,
        "baseline_travel_s": travel_a, "priority_travel_s": travel_b,
        "ambulance_travel_saved_s": travel_a - travel_b if comparable else None,
        "ambulance_travel_improvement_pct": 100 * (travel_a - travel_b) / travel_a if comparable and travel_a else None,
    }
    for side, run, ambulance in (("baseline", baseline, amb_a), ("priority", priority, amb_b)):
        for key in ("departure_s", "arrival_s", "waiting_time_s"):
            row[f"{side}_ambulance_{key}"] = ambulance.get(key)
        row[f"{side}_intersection_wait_s"] = run["ambulance_intersection_wait_s"]
        for key in ("vehicles_arrived", "vehicles_remaining", "simulation_time_s"):
            row[f"{side}_{key}"] = run[key]
        for metric in METRICS:
            row[f"{side}_normal_{metric}"] = run["normal_traffic"][metric]
    for metric in METRICS:
        a, b = (run["normal_traffic"][metric] for run in (baseline, priority))
        row[f"delta_normal_{metric}"] = b - a if comparable and a is not None and b is not None else None
    for key in ("request_time_s", "actual_green_time_s", "request_to_green_s", "junction_entry_s", "junction_exit_s"):
        row[key] = control.get(key) if control else None
    return row


def plot_comparison(path, rows):
    environ.setdefault("MPLCONFIGDIR", str((path.parent.parent / ".matplotlib").resolve()))
    from matplotlib.backends.backend_agg import FigureCanvasAgg
    from matplotlib.figure import Figure

    panels = (
        ("Ambulance travel time", "Seconds", "baseline_travel_s", "priority_travel_s"),
        ("Ordinary vehicle waiting", "Mean seconds / arrived vehicle", "baseline_normal_mean_waiting_s",
         "priority_normal_mean_waiting_s"),
        ("Peak ordinary queue", "Halted vehicles", "baseline_normal_max_queue_vehicles",
         "priority_normal_max_queue_vehicles"),
    )
    figure = Figure(figsize=(10, 7), layout="constrained")
    FigureCanvasAgg(figure)
    for axis, (title, label, baseline, priority) in zip(figure.subplots(3, 1), panels, strict=True):
        x = range(len(rows))
        axis.bar([i - 0.18 for i in x], [row[baseline] for row in rows], width=0.34, color="#334e68", label="Fixed-time")
        axis.bar([i + 0.18 for i in x], [row[priority] for row in rows], width=0.34, color="#008476",
                 label="Emergency priority")
        axis.set(title=title, ylabel=label, xticks=list(x), xticklabels=[str(row["seed"]) for row in rows])
        axis.grid(axis="y", alpha=0.22)
    handles, labels = figure.axes[0].get_legend_handles_labels()
    figure.legend(handles, labels, loc="outside upper center", ncols=2, frameon=False)
    figure.axes[-1].set_xlabel("Paired random seed")
    with path.open("xb") as stream:
        figure.savefig(stream, format="png", dpi=160)


def experiment(args, output=SIMULATION / "results"):
    schedules = ("fixed_time", "emergency_priority") if args.mode == "paired" else (args.mode,)
    settings = PrioritySettings(args.approach_m, args.yellow_s, args.all_red_s, args.max_green_s, args.max_extension_s)
    comparison = output / "comparison"
    comparison.mkdir(parents=True, exist_ok=True)
    folder = Path(mkdtemp(prefix="experiment-", dir=comparison))
    hashes = input_hashes()
    scheduled = float(ET.parse(DEMAND).getroot().find(f"./vehicle[@id='{AMBULANCE}']").get("depart"))
    paths, rows, all_complete = [], [], True
    print(f"Experiment directory: {folder}", flush=True)
    for seed in args.seeds:
        reports = {}
        for strategy in schedules:
            if input_hashes() != hashes:
                raise ValueError("Scenario inputs changed during the experiment.")
            options = Namespace(gui=args.gui, gui_delay_ms=args.gui_delay_ms, seed=seed, max_time=args.max_time)
            run_folder, summary = run_scenario(
                options, output / strategy / folder.name,
                settings if strategy == "emergency_priority" else None, args.approach_m,
            )
            reports[strategy] = summary
            export_run(run_folder, summary, hashes, scheduled)
            paths.append({
                "seed": seed, "strategy": strategy, "status": summary["status"],
                "directory": run_folder.relative_to(output).as_posix(),
            })
            all_complete &= summary["status"] == "completed"
        if input_hashes() != hashes:
            raise ValueError("Scenario inputs changed during the experiment.")
        if args.mode == "paired":
            rows.append(paired_result(seed, reports["fixed_time"], reports["emergency_priority"]))
    summaries = {
        "input_sha256": hashes, "scheduled_ambulance_departure_s": scheduled, "mode": args.mode,
        "seeds": list(args.seeds), "max_time_s": args.max_time, "runs": paths,
    }
    if rows:
        valid = [row for row in rows if row["comparable"]]
        all_complete &= len(valid) == len(rows) and all(row["priority_passage_and_recovery_verified"] for row in rows)
        summaries.update({"pairs": rows, "comparable_pairs": len(valid), "mean_paired_values": {
            key: mean(row[key] for row in valid if row[key] is not None)
            for key in rows[0]
            if (key.startswith("delta_") or key in ("ambulance_travel_saved_s", "ambulance_travel_improvement_pct"))
            and any(row[key] is not None for row in valid)
        }})
        write_csv(folder / "experiment_results.csv", tuple(rows[0]), rows)
        if valid:
            plot_comparison(folder / "paired_performance.png", valid)
    write_json(folder / "comparison_summary.json", summaries)
    return folder, all_complete


def main():
    parser = argparse.ArgumentParser(description="Run the single-junction fixed-time and emergency-priority experiments.")
    parser.add_argument("--mode", choices=("paired", "fixed_time", "emergency_priority"), default="paired")
    parser.add_argument("--seeds", nargs="+", type=int, default=[42])
    parser.add_argument("--gui", action="store_true")
    parser.add_argument("--gui-delay-ms", type=int, default=75)
    parser.add_argument("--max-time", type=int, default=900)
    parser.add_argument("--approach-m", type=float, default=100.0)
    parser.add_argument("--yellow-s", type=int, default=3)
    parser.add_argument("--all-red-s", type=int, default=5)
    parser.add_argument("--max-green-s", type=int, default=40)
    parser.add_argument("--max-extension-s", type=int, default=15)
    args = parser.parse_args()
    if (len(set(args.seeds)) != len(args.seeds) or min(args.seeds) < 0 or args.max_time < 1 or args.gui_delay_ms < 0):
        parser.error("Provide distinct nonnegative seeds, a positive time limit, and a nonnegative GUI delay.")
    try:
        from traci.exceptions import FatalTraCIError, TraCIException
    except ImportError as error:
        print(f"Use the existing TraCI-enabled project environment: {error}", file=sys.stderr)
        return 1
    try:
        folder, ok = experiment(args)
    except (FatalTraCIError, TraCIException, OSError, ValueError, ImportError) as error:
        print(f"SUMO experiment failed: {error}", file=sys.stderr)
        return 1
    print(f"Experiment report: {folder / 'comparison_summary.json'}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
