import json
import sys
import unittest
from argparse import Namespace
from pathlib import Path
from threading import Event
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from emergency_priority import AmbulanceObservation, Stage
from run_live_simulation import LiveReporter, control_input


class LiveReportingTests(unittest.TestCase):
    def test_stop_and_pipe_close(self):
        for chunks in ([b"bad\n{\"command\":", b"\"stop\"}\n"], [b"bad\n", b""]):
            stop = Event()
            items = iter(chunks)
            control_input(lambda _: next(items), stop)
            self.assertTrue(stop.is_set())

    def test_reports_real_fields_and_separate_request_and_grant_timestamps(self):
        messages = []
        args = Namespace(job_id="job", mode="emergency_priority", seed=42, step_delay_ms=100, snapshot_steps=1)
        live = LiveReporter(args, lambda kind, data: messages.append(json.loads(json.dumps(data))))
        plan = SimpleNamespace(phases=[SimpleNamespace(name="W_green")], movements={
            0: SimpleNamespace(incoming_edge="W_in", incoming_lane="W_in_0", internal_lanes=()),
        })
        signal = {"signal_id": "J0", "phase_index": 0, "state": "G", "next_switch_s": 160}
        ambulance = AmbulanceObservation("ambulance_0", "W_in", "W_in_0", ("W_in", "E_out"),
                                         0, 92.0, 6.0, (92.0, 195.0), 90.0, 6.0, ("J0", 0, 95.0, "r"))
        control = SimpleNamespace(stage=Stage.YELLOW_CLEARANCE, request_s=129, green_s=None, entry_s=None,
                                  exit_s=None, events=[{"event": "request_received", "time_s": 129}])
        live.observe(129, [signal], ambulance, plan, control, False, False)
        self.assertEqual(messages[-1]["ambulance"]["position"], [92, 195])
        self.assertEqual(messages[-1]["signal"]["approaches"], {"W": ["G"]})
        self.assertTrue(messages[-1]["priority"]["requested"])
        self.assertFalse(messages[-1]["priority"]["green_applied"])
        control.stage, control.green_s = Stage.PRIORITY_GREEN, 137
        control.events.append({"event": "priority_green_activated", "time_s": 137})
        live.observe(137, [signal], ambulance, plan, control, False, False)
        self.assertEqual(messages[-1]["priority"]["green_time_s"], 137)
        self.assertEqual(messages[-1]["events"][-1]["event"], "priority_green_activated")
