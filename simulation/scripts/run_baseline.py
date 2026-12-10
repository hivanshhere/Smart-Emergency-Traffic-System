import argparse
import csv
import json
import sys
from collections import Counter
from contextlib import ExitStack
from pathlib import Path
from tempfile import mkdtemp
from xml.etree import ElementTree as ET

from sumo_runtime import sumo_binary


SIMULATION = Path(__file__).resolve().parents[1]
CONFIG = SIMULATION / "config" / "single_junction.sumocfg"
AMBULANCE = "ambulance_0"
SIGNAL_FIELDS = ("time_s", "signal_id", "program_id", "phase_index", "state", "next_switch_s")
POSITION_FIELDS = ("time_s", "vehicle_id", "edge_id", "lane_id", "x_m", "y_m", "speed_m_s")
VEHICLE_FIELDS = (
    "vehicle_id", "vehicle_type", "route_id", "route_edges", "status", "departure_s", "arrival_s",
    "travel_time_s", "elapsed_travel_s", "waiting_time_s",
)


def csv_writer(stack, folder, filename, fields):
    stream = stack.enter_context((folder / filename).open("x", encoding="utf-8", newline=""))
    writer = csv.DictWriter(stream, fields)
    writer.writeheader()
    return writer


def signal_observations(connection, time_s, signal_ids):
    lights = connection.trafficlight
    for light in signal_ids:
        yield dict(zip(SIGNAL_FIELDS, (
            time_s, light, lights.getProgram(light), lights.getPhase(light),
            lights.getRedYellowGreenState(light), lights.getNextSwitch(light),
        ), strict=True))


def vehicle_results(inserted, arrived, tripinfo):
    trips = {row.get("id"): row for row in ET.parse(tripinfo).getroot().findall("tripinfo")}
    vehicles = []
    for vehicle_id, data in inserted.items():
        if vehicle_id not in trips:
            raise ValueError(f"SUMO tripinfo is missing inserted vehicle {vehicle_id}.")
        trip = trips[vehicle_id]
        complete = vehicle_id in arrived
        duration = float(trip.get("duration"))
        if complete != (float(trip.get("arrival")) >= 0):
            raise ValueError(f"SUMO tripinfo and TraCI disagree about arrival for {vehicle_id}.")
        vehicles.append({
            "vehicle_id": vehicle_id, **data, "status": "arrived" if complete else "remaining",
            "departure_s": float(trip.get("depart")), "arrival_s": float(trip.get("arrival")) if complete else None,
            "travel_time_s": duration if complete else None, "elapsed_travel_s": duration,
            "waiting_time_s": float(trip.get("waitingTime")),
        })
    return vehicles


def simulate(connection, folder, max_time_s):
    simulation = connection.simulation
    vehicle = connection.vehicle
    signal_ids = connection.trafficlight.getIDList()
    if not signal_ids:
        raise ValueError("The scenario has no traffic lights.")
    inserted = {}
    arrived = set()
    phase_changes = []
    last_signal = {}
    ambulance_edges = []
    red_stopped_steps = collision_vehicle_events = teleport_starts = 0

    with ExitStack() as stack:
        positions = csv_writer(stack, folder, "vehicle_positions.csv", POSITION_FIELDS)
        signals = csv_writer(stack, folder, "traffic_light_phases.csv", SIGNAL_FIELDS)
        time_s = simulation.getTime()
        minimum_expected = simulation.getMinExpectedNumber()
        while True:
            for observation in signal_observations(connection, time_s, signal_ids):
                signals.writerow(observation)
                signal_id = observation["signal_id"]
                phase = (observation["program_id"], observation["phase_index"], observation["state"])
                if phase != last_signal.get(signal_id):
                    phase_changes.append(observation)
                    last_signal[signal_id] = phase
            if minimum_expected == 0 or time_s >= max_time_s:
                break
            connection.simulationStep()
            time_s = simulation.getTime()
            minimum_expected = simulation.getMinExpectedNumber()
            arrived.update(simulation.getArrivedIDList())
            collision_vehicle_events += simulation.getCollidingVehiclesNumber()
            teleport_starts += simulation.getStartingTeleportNumber()
            for vehicle_id in simulation.getDepartedIDList():
                inserted[vehicle_id] = {
                    "vehicle_type": vehicle.getTypeID(vehicle_id), "route_id": vehicle.getRouteID(vehicle_id),
                    "route_edges": vehicle.getRoute(vehicle_id),
                }
            for vehicle_id in vehicle.getIDList():
                edge = vehicle.getRoadID(vehicle_id)
                speed = vehicle.getSpeed(vehicle_id)
                positions.writerow(dict(zip(POSITION_FIELDS, (
                    time_s, vehicle_id, edge, vehicle.getLaneID(vehicle_id), *vehicle.getPosition(vehicle_id), speed,
                ), strict=True)))
                if vehicle_id == AMBULANCE:
                    if not ambulance_edges or ambulance_edges[-1] != edge:
                        ambulance_edges.append(edge)
                    upcoming_signals = vehicle.getNextTLS(vehicle_id)
                    if upcoming_signals and upcoming_signals[0][3] == "r" and speed < 0.1:
                        red_stopped_steps += 1

    return {
        "simulation_time_s": time_s, "inserted": inserted, "arrived": arrived,
        "minimum_expected_remaining": minimum_expected, "collision_vehicle_events": collision_vehicle_events,
        "teleport_starts": teleport_starts, "traffic_light_ids": signal_ids, "phase_transitions": phase_changes,
        "ambulance_observed_edges": ambulance_edges, "ambulance_stopped_near_red_steps": red_stopped_steps,
    }


def run(args, output=SIMULATION / "results"):
    from traci import getConnection, start

    binary = sumo_binary("sumo-gui" if args.gui else "sumo")
    output.mkdir(parents=True, exist_ok=True)
    folder = Path(mkdtemp(prefix="baseline-", dir=output))
    tripinfo = folder / "tripinfo.xml"
    command = [
        binary, "-c", str(CONFIG), "--seed", str(args.seed), "--no-step-log", "true",
        "--duration-log.disable", "true", "--tripinfo-output", str(tripinfo),
        "--tripinfo-output.write-unfinished", "true",
    ]
    if args.gui:
        command.extend(("--start", "--quit-on-end", "--delay", str(args.gui_delay_ms)))
    version = start(command, label="baseline", doSwitch=False)
    connection = getConnection("baseline")
    try:
        gui_views = connection.gui.getIDList() if args.gui else ()
        if args.gui and not gui_views:
            raise ValueError("SUMO-GUI connected but did not open a view.")
        observations = simulate(connection, folder, args.max_time)
    finally:
        connection.close()

    inserted = observations.pop("inserted")
    arrived = observations.pop("arrived")
    if not arrived <= inserted.keys():
        raise ValueError("TraCI reported an arrival without a recorded insertion.")
    vehicles = vehicle_results(inserted, arrived, tripinfo)
    ambulance = next((row for row in vehicles if row["vehicle_id"] == AMBULANCE), None)
    remaining = len(inserted) - len(arrived)
    if observations["collision_vehicle_events"] or observations["teleport_starts"]:
        status = "invalid"
    elif observations["minimum_expected_remaining"] or remaining:
        status = "time_limit"
    else:
        status = "completed" if ambulance and ambulance["status"] == "arrived" else "invalid"
    with ExitStack() as stack:
        writer = csv_writer(stack, folder, "vehicles.csv", VEHICLE_FIELDS)
        for row in vehicles:
            writer.writerow({**row, "route_edges": " ".join(row["route_edges"])})
    summary = {
        "scenario": CONFIG.stem, "mode": "gui" if args.gui else "headless", "seed": args.seed,
        "sumo_version": version[1], "status": status, "gui_view_ids": gui_views, **observations,
        "vehicles_inserted": len(inserted), "vehicles_arrived": len(arrived), "vehicles_remaining": remaining,
        "arrivals_by_type": dict(Counter(row["vehicle_type"] for row in vehicles if row["status"] == "arrived")),
        "ambulance": ambulance, "vehicles": vehicles,
    }
    with (folder / "summary.json").open("x", encoding="utf-8") as stream:
        json.dump(summary, stream, indent=2, allow_nan=False)
        stream.write("\n")
    print(f"{status}: {len(arrived)}/{len(inserted)} arrived after {summary['simulation_time_s']:.0f} s.")
    print(f"Results: {folder}")
    return status == "completed"


def main():
    parser = argparse.ArgumentParser(description="Run the standalone SUMO fixed-time baseline.")
    parser.add_argument("--gui", action="store_true", help="Open SUMO-GUI for the same scenario.")
    parser.add_argument("--gui-delay-ms", type=int, default=75, help="Visual delay per step in GUI mode.")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--max-time", type=int, default=900, help="Maximum simulated seconds to record.")
    args = parser.parse_args()
    if args.max_time < 1 or args.gui_delay_ms < 0 or args.seed < 0:
        parser.error("Use a positive max time, nonnegative GUI delay and nonnegative seed.")
    try:
        from traci.exceptions import FatalTraCIError, TraCIException
    except ModuleNotFoundError as error:
        print(f"SUMO baseline dependency missing: {error}. Use the project's TraCI-enabled .venv.", file=sys.stderr)
        return 1
    try:
        return 0 if run(args) else 1
    except (FatalTraCIError, TraCIException, OSError, ValueError, ET.ParseError) as error:
        print(f"SUMO baseline failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
