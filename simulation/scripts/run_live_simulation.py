import argparse
import json
import math
import os
import sys
from contextlib import redirect_stdout
from dataclasses import asdict
from threading import Event, Thread
from xml.etree import ElementTree as ET

from emergency_priority import AMBULANCE, AMBULANCE_TYPE, JUNCTION, NETWORK, PrioritySettings, Stage
from run_baseline import CONFIG, SIMULATION, run_scenario
from sumo_runtime import sumo_binary


def control_input(read, stop):
    pending = b""
    try:
        while not stop.is_set():
            chunk = read(4096)
            if not chunk:
                break
            pending += chunk
            lines = pending.split(b"\n")
            pending = lines.pop()
            for line in lines:
                try:
                    if json.loads(line) == {"command": "stop"}:
                        return
                except (UnicodeError, ValueError):
                    pass
            if len(pending) > 4096:
                break
    finally:
        stop.set()


def geometry():
    root = ET.parse(NETWORK).getroot()

    def points(shape):
        return [[float(value) for value in point.split(",")] for point in shape.split()]

    return {
        "bounds": [float(value) for value in root.find("location").get("convBoundary").split(",")],
        "junction": points(root.find(f"./junction[@id='{JUNCTION}']").get("shape")),
        "lanes": [points(lane.get("shape")) for edge in root.findall("edge")
                  if not edge.get("function") for lane in edge.findall("lane")],
    }


class LiveReporter:
    def __init__(self, args, emit):
        self.args, self.emit = args, emit
        self.stop = Event()
        self.step_delay = args.step_delay_ms / 1000
        self.geometry = geometry()
        self.events = []
        self.priority_events_seen = 0
        self.normal_signal_phase = None
        self.seen = False
        self.arrived = False
        self.entry_s = self.exit_s = None
        self.movement = None
        self.incoming_index = None

    def listen(self):
        # On Windows, subprocess startup can inspect stdin while a CRT read holds its descriptor.
        fd = sys.stdin.fileno()
        Thread(target=control_input, args=(lambda size: os.read(fd, size), self.stop), daemon=True).start()

    def gui_connected(self, view):
        self.emit("gui", {"job_id": self.args.job_id, "view_id": view})

    def event(self, time_s, event, **details):
        self.events.append({"time_s": time_s, "event": event, **details})

    def observe(self, time_s, signals, ambulance, plan, controller, arrived, final):
        signal = next(item for item in signals if item["signal_id"] == JUNCTION)
        events_before = len(self.events)
        if not self.events:
            self.event(time_s, "simulation_started")
        if ambulance and not self.seen:
            self.seen = True
            self.event(time_s, "ambulance_observed", vehicle_id=ambulance.vehicle_id)
        if controller:
            self.events.extend(controller.events[self.priority_events_seen:])
            self.priority_events_seen = len(controller.events)
            if controller.entry_s is not None:
                self.entry_s = controller.entry_s
            if controller.exit_s is not None:
                self.exit_s = controller.exit_s
        if not controller or controller.stage == Stage.NORMAL:
            phase = (signal["phase_index"], signal["state"])
            if phase != self.normal_signal_phase:
                self.normal_signal_phase = phase
                self.event(time_s, "fixed_phase_observed", phase_index=phase[0], signal_state=phase[1])
        else:
            self.normal_signal_phase = None
        if ambulance:
            if ambulance.next_signal and ambulance.next_signal[0] == JUNCTION:
                movement = plan.movements.get(ambulance.next_signal[1])
                if movement and ambulance.lane == movement.incoming_lane:
                    self.movement = movement
                    self.incoming_index = ambulance.route_index
            if self.movement and self.entry_s is None and ambulance.lane in self.movement.internal_lanes:
                self.entry_s = time_s
                self.event(time_s, "junction_entry", lane=ambulance.lane)
            if (self.movement and self.entry_s is not None and self.exit_s is None
                    and ambulance.lane == self.movement.outgoing_lane
                    and ambulance.route_index == self.incoming_index + 1
                    and ambulance.lane_position_m >= ambulance.length_m):
                self.exit_s = time_s
                self.event(time_s, "junction_exit", lane=ambulance.lane)
        if arrived and not self.arrived:
            self.arrived = True
            self.event(time_s, "ambulance_arrived")

        if not final and time_s % self.args.snapshot_steps and len(self.events) == events_before:
            return
        stage = controller.stage if controller else Stage.NORMAL
        approaches = {}
        for index, movement in plan.movements.items():
            side = movement.incoming_edge.split("_", 1)[0]
            approaches.setdefault(side, []).append(signal["state"][index])
        vehicle = {
            "active": ambulance is not None, "vehicle_id": AMBULANCE, "vehicle_type": AMBULANCE_TYPE,
            "junction_status": "arrived" if arrived else "cleared" if self.exit_s is not None else
            "inside" if ambulance and self.entry_s is not None else "approaching" if ambulance else
            "unavailable" if self.seen else "not_departed",
        }
        if ambulance:
            vehicle.update(asdict(ambulance))
        self.emit("state", {
            "job_id": self.args.job_id, "mode": self.args.mode, "seed": self.args.seed, "time_s": time_s,
            "status": "stopping" if self.stop.is_set() else "running", "geometry": self.geometry,
            "ambulance": vehicle, "events": self.events,
            "signal": {**signal, "phase_name": plan.phases[signal["phase_index"]].name,
                       "remaining_s": max(0, signal["next_switch_s"] - time_s), "approaches": approaches,
                       "all_red": set(signal["state"]) == {"r"}, "yellow": "y" in signal["state"]},
            "priority": {
                "state": stage, "requested": bool(controller and controller.request_s is not None),
                "request_time_s": controller.request_s if controller else None,
                "green_applied": bool(controller and controller.green_s is not None),
                "green_time_s": controller.green_s if controller else None,
                "green_active": stage == Stage.PRIORITY_GREEN,
                "entry_time_s": self.entry_s, "exit_time_s": self.exit_s,
                "recovering": stage in (Stage.RECOVERY_YELLOW, Stage.RECOVERY_ALL_RED, Stage.RECOVERY_TO_NORMAL),
                "recovered": any(event["event"] == "fixed_cycle_resumed" for event in self.events),
            },
        })


def availability():
    installed = {}
    for name in ("sumo", "sumo-gui"):
        try:
            sumo_binary(name)
            installed[name] = True
        except OSError:
            installed[name] = False
    try:
        import traci
        import sumolib

        scenario = ET.parse(CONFIG).getroot()
        controller = all((CONFIG.parent / scenario.find(f"./input/{key}").get("value")).is_file()
                         for key in ("net-file", "route-files"))
    except (ImportError, OSError, ET.ParseError, AttributeError):
        controller = False
    return {"sumo": installed["sumo"], "gui": installed["sumo-gui"], "controller": controller,
            "ready": installed["sumo"] and controller}


def main():
    parser = argparse.ArgumentParser(description="Publish live SUMO state to the local dashboard.")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--job-id")
    parser.add_argument("--mode", choices=("fixed_time", "emergency_priority"), default="fixed_time")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--gui", action="store_true")
    parser.add_argument("--snapshot-steps", type=int, default=3)
    parser.add_argument("--step-delay-ms", type=float, default=100)
    args = parser.parse_args()
    args.max_time, args.gui_delay_ms = 900, 0
    wire = sys.stdout

    def emit(kind, payload):
        print(json.dumps({"type": kind, "data": payload}, allow_nan=False), file=wire, flush=True)

    if args.check:
        emit("health", availability())
        return 0
    if (not args.job_id or args.snapshot_steps < 1 or args.seed < 0
            or not math.isfinite(args.step_delay_ms) or args.step_delay_ms < 0):
        parser.error("Provide a job ID and valid seed, snapshot interval and step delay.")
    try:
        live = LiveReporter(args, emit)
        settings = PrioritySettings() if args.mode == "emergency_priority" else None
        with redirect_stdout(sys.stderr):
            folder, report = run_scenario(args, SIMULATION / "results" / "dashboard", settings, live=live)
        result = {key: report[key] for key in (
            "sumo_version", "status", "simulation_time_s", "vehicles_inserted", "vehicles_arrived", "vehicles_remaining",
            "ambulance", "normal_traffic", "collision_vehicle_events", "teleport_starts", "gui_view_ids",
        )}
        emit("result", {**result, "job_id": args.job_id, "artifact_dir": folder.name, "configuration": {
            "scenario": report["scenario"], "max_time_s": args.max_time, "step_delay_ms": args.step_delay_ms,
            "priority_settings": asdict(settings) if settings else None,
        }})
        return 0 if report["status"] in ("completed", "stopped") else 1
    except Exception as error:
        print(f"SUMO live worker: {error}", file=sys.stderr)
        mode = "SUMO-GUI" if args.gui else "Headless SUMO"
        details = " ".join(str(error).split())[:350] or type(error).__name__
        emit("failure", {"job_id": args.job_id, "message": f"{mode}: {details}"})
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
