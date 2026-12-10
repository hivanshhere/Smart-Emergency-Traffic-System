import sys
import unittest
from argparse import Namespace
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace


SIMULATION = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SIMULATION / "scripts"))
from build_single_junction import fixed_time_phases, junction_links
from emergency_priority import (
    AMBULANCE, JUNCTION, NETWORK, AmbulanceObservation, EmergencyPriority,
    PrioritySettings, SignalPlan, Stage, UnsafeTransition,
)
from run_baseline import run_scenario
from run_experiments import paired_result


class TestLights:
    def __init__(self):
        self.phases = [
            SimpleNamespace(duration=duration, state=state, name=name)
            for duration, state, name in fixed_time_phases(NETWORK)
        ]
        _, links = junction_links(NETWORK)
        self.links = [((l.getFromLane().getID(), l.getToLane().getID(), l.getViaLaneID()),) for l in links]
        self.phase = 0
        self.writes = []

    def getProgram(self, _):
        return "0"

    def getAllProgramLogics(self, _):
        return [SimpleNamespace(programID="0", phases=self.phases)]

    def getControlledLinks(self, _):
        return self.links

    def getPhase(self, _):
        return self.phase

    def getRedYellowGreenState(self, _):
        return self.phases[self.phase].state

    def setPhase(self, _, phase):
        self.phase = phase
        self.writes.append(phase)

    def setPhaseDuration(self, _, seconds):
        self.duration = seconds


class EmergencyPriorityTests(unittest.TestCase):
    def setUp(self):
        self.lights = TestLights()
        self.plan = SignalPlan(self.lights)
        self.controller = EmergencyPriority(self.lights, self.plan, PrioritySettings(max_green_s=10))
        self.straight = next(m for m in self.plan.movements.values()
                             if (m.incoming_edge, m.outgoing_edge) == ("W_in", "E_out"))
        self.ambulance = self.approach(self.straight)

    @staticmethod
    def approach(movement, distance=95):
        return AmbulanceObservation(
            AMBULANCE, movement.incoming_edge, movement.incoming_lane,
            (movement.incoming_edge, movement.outgoing_edge), 0, 90.0, 6.0,
            (90.0, 195.0), 90.0, 0.1, (JUNCTION, movement.link_index, distance, "r"),
        )

    def test_request_requires_distance_and_valid_movement_from_every_approach(self):
        for movement in self.plan.movements.values():
            self.assertEqual(self.plan.locate(self.approach(movement), 100), movement)
            self.assertEqual(self.plan.phases[movement.green_index].state[movement.link_index], "G")
        self.controller.tick(10, self.approach(self.straight, distance=101), 0)
        self.assertEqual(self.controller.stage, Stage.NORMAL)
        self.controller.tick(11, replace(self.ambulance, lane="W_in_1"), 0)
        self.assertTrue(self.controller.error)
        self.assertEqual(self.controller.events[-1]["event"], "request_rejected")
        self.assertEqual(self.lights.writes, [])

    def test_fail_closed_on_conflicting_green_or_unverified_plan(self):
        with self.assertRaisesRegex(UnsafeTransition, "Refused phase change"):
            self.controller.transition(10, Stage.PRIORITY_GREEN, self.straight.green_index, 10)
        fake = TestLights()
        fake.phases[0].state = "G" * len(fake.links)
        with self.assertRaisesRegex(UnsafeTransition, "conflict-checked"):
            SignalPlan(fake)

    def test_clearance_passage_and_recovery(self):
        ctrl = self.controller
        ctrl.tick(10, self.ambulance, 0)
        self.assertEqual(ctrl.stage, Stage.YELLOW_CLEARANCE)
        ctrl.tick(12, self.ambulance, 0)
        self.assertEqual(ctrl.stage, Stage.YELLOW_CLEARANCE)
        ctrl.tick(13, self.ambulance, 0)
        self.assertEqual(ctrl.stage, Stage.ALL_RED_CLEARANCE)
        self.assertEqual(set(self.lights.getRedYellowGreenState(JUNCTION)), {"r"})
        ctrl.tick(17, self.ambulance, 0)
        self.assertEqual(ctrl.stage, Stage.ALL_RED_CLEARANCE)
        ctrl.tick(18, self.ambulance, 0)
        self.assertEqual(ctrl.stage, Stage.PRIORITY_GREEN)
        self.assertEqual(ctrl.green_s - ctrl.request_s, 8)
        ctrl.tick(19, replace(self.ambulance, lane=self.straight.internal_lanes[0], next_signal=None), 1)
        outgoing = replace(self.ambulance, lane=self.straight.outgoing_lane, road="E_out",
                           route_index=1, lane_position_m=2, next_signal=None)
        ctrl.tick(20, outgoing, 0)
        self.assertIsNone(ctrl.exit_s)
        ctrl.tick(21, replace(outgoing, lane_position_m=6.1), 0)
        self.assertEqual((ctrl.stage, ctrl.entry_s, ctrl.exit_s), (Stage.RECOVERY_YELLOW, 19, 21))
        ctrl.tick(24, outgoing, 0)
        self.assertEqual(ctrl.stage, Stage.RECOVERY_ALL_RED)
        ctrl.tick(29, outgoing, 0)
        self.assertEqual((ctrl.stage, self.lights.phase), (Stage.NORMAL, 0))
        ctrl.tick(30, self.ambulance, 0)
        self.assertEqual(sum(e["event"] == "request_received" for e in ctrl.events), 1)

    def test_occupied_all_red_is_extended_then_aborted_without_green(self):
        ctrl = self.controller
        ctrl.tick(10, self.ambulance, 0)
        ctrl.tick(13, self.ambulance, 0)
        ctrl.tick(18, self.ambulance, 1)
        self.assertEqual(ctrl.events[-1]["event"], "clearance_extended")
        for t in range(19, 34):
            ctrl.tick(t, self.ambulance, 1)
        self.assertIn("occupied", ctrl.error)
        self.assertIsNone(ctrl.green_s)
        self.assertEqual(set(self.lights.getRedYellowGreenState(JUNCTION)), {"r"})

    def test_timeout_and_missing_observation_do_not_confirm_passage(self):
        ctrl = self.controller
        self.lights.phase = self.straight.green_index
        ctrl.tick(10, self.ambulance, 0)
        self.assertEqual((ctrl.request_s, ctrl.green_s), (10, 10))
        ctrl.tick(20, self.ambulance, 0)
        self.assertEqual(ctrl.stage, Stage.RECOVERY_YELLOW)
        self.assertTrue(any(e["event"] == "priority_timeout" for e in ctrl.events))
        ctrl.tick(23, None, 0)
        ctrl.tick(28, None, 0)
        self.assertEqual(ctrl.stage, Stage.NORMAL)
        self.assertIsNone(ctrl.exit_s)
        ctrl = EmergencyPriority(self.lights, self.plan, PrioritySettings())
        self.lights.phase = self.straight.green_index
        ctrl.tick(50, self.ambulance, 0)
        ctrl.tick(51, None, 0)
        self.assertEqual(ctrl.stage, Stage.RECOVERY_YELLOW)
        self.assertTrue(any(e["event"] == "ambulance_lost" for e in ctrl.events))
        self.assertIsNone(ctrl.exit_s)

    def test_cancelled_request_resumes_the_original_next_phase(self):
        self.lights.phase = self.straight.green_index - 1
        self.controller.tick(10, self.ambulance, 0)
        self.assertEqual(self.controller.stage, Stage.ALL_RED_CLEARANCE)
        self.controller.tick(15, None, 0)
        self.assertIsNone(self.controller.green_s)
        self.assertEqual(self.controller.stage, Stage.NORMAL)
        self.assertEqual(self.lights.phase, self.straight.green_index)


class ActualSumoPairTests(unittest.TestCase):
    def test_seed_42_pair_reproduces_signal_history_counts_and_metrics(self):
        results = []
        with TemporaryDirectory() as temp:
            args = Namespace(gui=False, seed=42, max_time=900)
            for _ in range(2):
                _, baseline = run_scenario(args, Path(temp))
                _, priority = run_scenario(args, Path(temp), PrioritySettings())
                result = paired_result(42, baseline, priority)
                self.assertTrue(result["comparable"])
                self.assertTrue(result["priority_passage_and_recovery_verified"])
                self.assertEqual(baseline["vehicles_arrived"], priority["vehicles_arrived"])
                for report in (baseline, priority):
                    self.assertEqual(report["collision_vehicle_events"], 0)
                    self.assertEqual(report["teleport_starts"], 0)
                self.assertEqual(priority["priority"]["request_to_green_s"], 8)
                self.assertEqual(priority["priority"]["final_state"], Stage.NORMAL)
                results.append((result, baseline["phase_transitions"], priority["phase_transitions"]))
        self.assertEqual(results[0], results[1])
