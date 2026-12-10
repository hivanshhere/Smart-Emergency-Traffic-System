import csv
import json
import math
import sys
import unittest
from argparse import Namespace
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET


SIMULATION = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SIMULATION / "scripts"))
from build_single_junction import APPROACHES, build, fixed_time_phases
from run_baseline import run


NETWORK = SIMULATION / "networks" / "single_junction.net.xml"
DEMAND = SIMULATION / "routes" / "single_junction.rou.xml"


class NetworkTests(unittest.TestCase):
    def test_netconvert_reproduces_the_versioned_network(self):
        with TemporaryDirectory() as temp:
            output = Path(temp) / NETWORK.name
            build(output)
            self.assertEqual(NETWORK.read_text(encoding="utf-8"), output.read_text(encoding="utf-8"))

    def test_lane_assignments_and_every_configured_route(self):
        root = ET.parse(NETWORK).getroot()
        edges = [edge for edge in root.findall("edge") if not edge.get("function")]
        self.assertEqual(
            {edge.get("id"): len(edge.findall("lane")) for edge in edges},
            {f"{side}_{direction}": 2 for side in APPROACHES for direction in ("in", "out")},
        )
        links = root.findall("./connection[@tl='J0']")
        self.assertEqual(len(links), 12)
        for link in links:
            expected_lane = "1" if link.get("dir") == "l" else "0"
            self.assertEqual(link.get("fromLane"), expected_lane)
            self.assertEqual(link.get("toLane"), expected_lane)
        routes = ET.parse(DEMAND).getroot().findall("route")
        self.assertEqual({tuple(r.get("edges").split()) for r in routes},
                         {(c.get("from"), c.get("to")) for c in links})

    def test_generated_green_phases_are_free_of_foes_and_have_clearance(self):
        root = ET.parse(NETWORK).getroot()
        programs = root.findall("tlLogic")
        self.assertEqual([(p.get("id"), p.get("type"), p.get("programID")) for p in programs],
                         [("J0", "static", "0")])
        phases = [(int(p.get("duration")), p.get("state"), p.get("name")) for p in programs[0].findall("phase")]
        self.assertEqual(phases, fixed_time_phases(NETWORK))
        self.assertEqual([time for time, _, _ in phases], [20, 3, 5] * 4)
        self.assertEqual(sum(time for time, _, _ in phases), 112)


class BaselineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.output = Path(temp.name)
        args = Namespace(gui=False, seed=42, max_time=900)
        if not run(args, output=cls.output):
            raise RuntimeError("The headless baseline did not complete.")
        cls.folder, = cls.output.iterdir()
        cls.summary = json.loads((cls.folder / "summary.json").read_text(encoding="utf-8"))

    def test_all_scheduled_vehicles_traverse_without_collision_or_teleport(self):
        expected = Counter()
        routes = ET.parse(DEMAND).getroot()
        for flow in routes.findall("flow"):
            expected[flow.get("type")] += math.ceil(
                (float(flow.get("end")) - float(flow.get("begin"))) / float(flow.get("period"))
            )
        expected.update(vehicle.get("type") for vehicle in routes.findall("vehicle"))
        self.assertEqual(self.summary["arrivals_by_type"], expected)
        self.assertEqual(self.summary["vehicles_inserted"], expected.total())
        self.assertEqual(self.summary["vehicles_arrived"], expected.total())
        for key in ("vehicles_remaining", "minimum_expected_remaining", "collision_vehicle_events", "teleport_starts"):
            self.assertEqual(self.summary[key], 0)

    def test_ambulance_waits_for_red_and_follows_its_route(self):
        ambulance = self.summary["ambulance"]
        self.assertEqual(ambulance["vehicle_id"], "ambulance_0")
        self.assertEqual(ambulance["route_edges"], ["W_in", "E_out"])
        self.assertEqual(ambulance["status"], "arrived")
        self.assertEqual(ambulance["travel_time_s"], ambulance["arrival_s"] - ambulance["departure_s"])
        self.assertGreater(self.summary["ambulance_stopped_near_red_steps"], 0)
        self.assertEqual(self.summary["ambulance_observed_edges"][0], "W_in")
        self.assertEqual(self.summary["ambulance_observed_edges"][-1], "E_out")
        with (self.folder / "vehicle_positions.csv").open(newline="", encoding="utf-8") as stream:
            samples = [r for r in csv.DictReader(stream) if r["vehicle_id"] == "ambulance_0"]
        self.assertTrue(any(float(row["speed_m_s"]) > 0 for row in samples))
        self.assertGreater(len({(row["x_m"], row["y_m"]) for row in samples}), 2)

    def test_traci_samples_match_the_fixed_cycle_and_vehicle_csv(self):
        self.assertEqual(self.summary["traffic_light_ids"], ["J0"])
        transitions = self.summary["phase_transitions"]
        self.assertGreater(len(transitions), 12)
        phases = fixed_time_phases(NETWORK)
        for observed, transition in enumerate(transitions):
            cycle, index = divmod(observed, len(phases))
            self.assertEqual(transition["phase_index"], index)
            self.assertEqual(transition["program_id"], "0")
            self.assertEqual(transition["state"], phases[index][1])
            self.assertEqual(transition["next_switch_s"], 112 * cycle + sum(p[0] for p in phases[:index + 1]))
        with (self.folder / "traffic_light_phases.csv").open(newline="", encoding="utf-8") as stream:
            observations = list(csv.DictReader(stream))
        self.assertEqual(len(observations), self.summary["simulation_time_s"] + 1)
        with (self.folder / "vehicles.csv").open(newline="", encoding="utf-8") as stream:
            self.assertEqual(sum(1 for _ in csv.DictReader(stream)), self.summary["vehicles_inserted"])

    def test_time_limit_records_incomplete_run_and_flushes_tripinfo(self):
        args = Namespace(gui=False, seed=42, max_time=10)
        with TemporaryDirectory() as temp:
            self.assertFalse(run(args, output=Path(temp)))
            folder, = Path(temp).iterdir()
            result = json.loads((folder / "summary.json").read_text(encoding="utf-8"))
            self.assertEqual(result["status"], "time_limit")
            self.assertEqual(result["simulation_time_s"], 10)
            self.assertGreater(result["vehicles_remaining"], 0)
            self.assertIsNone(result["ambulance"])
