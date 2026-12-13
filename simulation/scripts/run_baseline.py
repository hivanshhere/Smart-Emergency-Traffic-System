import argparse
import csv
import json
import sys
from collections import Counter
from contextlib import ExitStack, contextmanager
from dataclasses import asdict
from pathlib import Path
from statistics import mean
from tempfile import mkdtemp
from xml.etree import ElementTree as ET

from emergency_priority import AMBULANCE, JUNCTION, NETWORK, EmergencyPriority, SignalPlan, observe_ambulance
from sumo_runtime import live_sumo, sumo_binary


SIMULATION = Path(__file__).resolve().parents[1]
CONFIG = SIMULATION / "config" / "single_junction.sumocfg"
MEASUREMENT_WINDOW_S = 420
SIGNAL_FIELDS = ("time_s", "signal_id", "program_id", "phase_index", "state", "next_switch_s")
POSITION_FIELDS = ("time_s", "vehicle_id", "edge_id", "lane_id", "x_m", "y_m", "speed_m_s")
VEHICLE_FIELDS = (
    "vehicle_id", "vehicle_type", "route_id", "route_edges", "status", "departure_s", "arrival_s",
    "travel_time_s", "elapsed_travel_s", "waiting_time_s", "time_loss_s",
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
            "time_loss_s": float(trip.get("timeLoss")),
        })
    return vehicles


def simulate(connection, folder, max_time_s, priority_settings=None, approach_distance_m=100.0, live=None):
    from traci.constants import VAR_LANE_ID, VAR_POSITION, VAR_ROAD_ID, VAR_SPEED

    simulation = connection.simulation
    if simulation.getDeltaT() != 1.0:
        raise ValueError("The fixed-time comparison expects one-second simulation steps.")
    vehicle = connection.vehicle
    signal_ids = connection.trafficlight.getIDList()
    if not signal_ids:
        raise ValueError("The scenario has no traffic lights.")
    plan = SignalPlan(connection.trafficlight) if priority_settings or live else None
    controller = EmergencyPriority(connection.trafficlight, plan, priority_settings) if priority_settings else None
    network = ET.parse(NETWORK).getroot()
    inbound = {link.get("from") for link in network.findall(f"./connection[@tl='{JUNCTION}']")}
    inserted = {}
    arrived = set()
    phase_changes = []
    last_signal = {}
    ambulance_edges = []
    red_stopped_steps = collision_vehicle_events = teleport_starts = 0
    approach_stopped_steps = 0
    queue_samples = []
    ambulance = None
    stopped = False

    with ExitStack() as stack:
        positions = csv_writer(stack, folder, "vehicle_positions.csv", POSITION_FIELDS)
        signals = csv_writer(stack, folder, "traffic_light_phases.csv", SIGNAL_FIELDS)
        time_s = simulation.getTime()
        minimum_expected = simulation.getMinExpectedNumber()
        while True:
            observations = list(signal_observations(connection, time_s, signal_ids))
            for observation in observations:
                signals.writerow(observation)
                signal_id = observation["signal_id"]
                phase = (observation["program_id"], observation["phase_index"], observation["state"])
                if phase != last_signal.get(signal_id):
                    phase_changes.append(observation)
                    last_signal[signal_id] = phase
            finished = minimum_expected == 0 or time_s >= max_time_s or bool(controller and controller.error)
            if live:
                stopped = live.stop.is_set()
                live.observe(time_s, observations, ambulance, plan, controller, AMBULANCE in arrived, finished or stopped)
            if finished or stopped:
                break
            if live and live.stop.wait(live.step_delay):
                stopped = True
                live.observe(time_s, observations, ambulance, plan, controller, AMBULANCE in arrived, True)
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
                vehicle.subscribe(vehicle_id, (VAR_ROAD_ID, VAR_SPEED, VAR_LANE_ID, VAR_POSITION))
            active_ids = vehicle.getIDList()
            samples = vehicle.getAllSubscriptionResults()
            occupied = 0
            queue = 0
            for vehicle_id in active_ids:
                sample = samples[vehicle_id]
                edge, speed = sample[VAR_ROAD_ID], sample[VAR_SPEED]
                positions.writerow(dict(zip(POSITION_FIELDS, (
                    time_s, vehicle_id, edge, sample[VAR_LANE_ID], *sample[VAR_POSITION], speed,
                ), strict=True)))
                queue += vehicle_id != AMBULANCE and edge in inbound and speed < 0.1
                occupied += plan is not None and edge in plan.internal_edges
            if time_s <= MEASUREMENT_WINDOW_S:
                queue_samples.append(queue)
            ambulance = observe_ambulance(vehicle, active_ids, inserted)
            if ambulance:
                if not ambulance_edges or ambulance_edges[-1] != ambulance.road:
                    ambulance_edges.append(ambulance.road)
                upcoming = ambulance.next_signal
                if upcoming and upcoming[0] == JUNCTION and ambulance.speed_m_s < 0.1:
                    red_stopped_steps += upcoming[3] == "r"
                    approach_stopped_steps += 0 <= upcoming[2] <= approach_distance_m
            if controller:
                controller.tick(time_s, ambulance, occupied)

    return {
        "simulation_time_s": time_s, "inserted": inserted, "arrived": arrived, "stopped_by_operator": stopped,
        "minimum_expected_remaining": minimum_expected, "collision_vehicle_events": collision_vehicle_events,
        "teleport_starts": teleport_starts, "traffic_light_ids": signal_ids, "phase_transitions": phase_changes,
        "ambulance_observed_edges": ambulance_edges, "ambulance_stopped_near_red_steps": red_stopped_steps,
        "ambulance_intersection_wait_s": approach_stopped_steps, "ambulance_wait_zone_m": approach_distance_m,
        "normal_queue_window_samples": len(queue_samples),
        "normal_avg_queue_vehicles": mean(queue_samples) if queue_samples else None,
        "normal_max_queue_vehicles": max(queue_samples, default=None),
        "priority": {
            "settings": asdict(priority_settings), "request_time_s": controller.request_s,
            "actual_green_time_s": controller.green_s, "junction_entry_s": controller.entry_s,
            "junction_exit_s": controller.exit_s, "request_to_green_s": (
                controller.green_s - controller.request_s if controller.green_s is not None else None
            ), "final_state": controller.stage, "error": controller.error, "events": controller.events,
        } if controller else None,
    }


@contextmanager
def baseline_connection(command):
    from traci import getConnection, start

    start(command, label="baseline", doSwitch=False)
    connection = getConnection("baseline")
    try:
        yield connection
    finally:
        connection.close()


def run_scenario(args, output=SIMULATION / "results", priority_settings=None, approach_distance_m=100.0, live=None):
    binary = sumo_binary("sumo-gui" if args.gui else "sumo")
    output.mkdir(parents=True, exist_ok=True)
    folder = Path(mkdtemp(prefix="priority-" if priority_settings else "baseline-", dir=output))
    tripinfo = folder / "tripinfo.xml"
    command = [
        binary, "-c", str(CONFIG), "--seed", str(args.seed), "--no-step-log", "true",
        "--duration-log.disable", "true", "--tripinfo-output", str(tripinfo),
        "--tripinfo-output.write-unfinished", "true",
    ]
    if args.gui:
        command.extend(("--start", "--quit-on-end", "--delay", str(args.gui_delay_ms)))
    launch = live_sumo(command, CONFIG.parent, args.gui) if live else baseline_connection(command)
    with launch as connection:
        version = connection.getVersion()
        gui_views = connection.gui.getIDList() if args.gui else ()
        if args.gui and not gui_views:
            raise ValueError("SUMO-GUI connected but did not open a view.")
        if live:
            if args.gui:
                junction = ET.parse(NETWORK).getroot().find(f"./junction[@id='{JUNCTION}']")
                view = gui_views[0]
                connection.gui.setOffset(view, float(junction.get("x")), float(junction.get("y")))
                connection.gui.setZoom(view, 220)
                live.gui_connected(view)
            live.listen()
        observations = simulate(connection, folder, args.max_time, priority_settings, approach_distance_m, live)

    inserted = observations.pop("inserted")
    arrived = observations.pop("arrived")
    if not arrived <= inserted.keys():
        raise ValueError("TraCI reported an arrival without a recorded insertion.")
    vehicles = vehicle_results(inserted, arrived, tripinfo)
    ambulance = next((row for row in vehicles if row["vehicle_id"] == AMBULANCE), None)
    remaining = len(inserted) - len(arrived)
    if (observations["collision_vehicle_events"] or observations["teleport_starts"]
            or (observations["priority"] and observations["priority"]["error"])):
        status = "invalid"
    elif observations["stopped_by_operator"]:
        status = "stopped"
    elif observations["minimum_expected_remaining"] or remaining:
        status = "time_limit"
    else:
        status = "completed" if ambulance and ambulance["status"] == "arrived" else "invalid"
    with ExitStack() as stack:
        writer = csv_writer(stack, folder, "vehicles.csv", VEHICLE_FIELDS)
        for row in vehicles:
            writer.writerow({**row, "route_edges": " ".join(row["route_edges"])})
    normal = [row for row in vehicles if row["vehicle_id"] != AMBULANCE and row["status"] == "arrived"]
    normal_at_window = sum(row["arrival_s"] < MEASUREMENT_WINDOW_S for row in normal)
    summary = {
        "scenario": CONFIG.stem, "mode": "gui" if args.gui else "headless", "seed": args.seed,
        "strategy": "emergency_priority" if priority_settings else "fixed_time",
        "sumo_version": version[1], "status": status, "gui_view_ids": gui_views, **observations,
        "vehicles_inserted": len(inserted), "vehicles_arrived": len(arrived), "vehicles_remaining": remaining,
        "arrivals_by_type": dict(Counter(row["vehicle_type"] for row in vehicles if row["status"] == "arrived")),
        "ambulance": ambulance, "vehicles": vehicles,
        "normal_traffic": {
            "mean_waiting_s": mean(row["waiting_time_s"] for row in normal) if normal else None,
            "mean_time_loss_s": mean(row["time_loss_s"] for row in normal) if normal else None,
            "mean_travel_s": mean(row["travel_time_s"] for row in normal) if normal else None,
            "max_queue_vehicles": observations["normal_max_queue_vehicles"],
            "mean_queue_vehicles": observations["normal_avg_queue_vehicles"],
            "queue_samples": observations["normal_queue_window_samples"],
            "arrived": len(normal), "remaining": remaining - int(ambulance is not None and ambulance["status"] == "remaining"),
            "arrivals_before_420_s": normal_at_window,
            "throughput_veh_h": normal_at_window * 3600 / MEASUREMENT_WINDOW_S
            if observations["simulation_time_s"] >= MEASUREMENT_WINDOW_S else None,
        },
    }
    with (folder / "summary.json").open("x", encoding="utf-8") as stream:
        json.dump(summary, stream, indent=2, allow_nan=False)
        stream.write("\n")
    print(f"{status}: {len(arrived)}/{len(inserted)} arrived after {summary['simulation_time_s']:.0f} s.")
    print(f"Results: {folder}")
    return folder, summary


def run(args, output=SIMULATION / "results"):
    _, summary = run_scenario(args, output)
    return summary["status"] == "completed"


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
