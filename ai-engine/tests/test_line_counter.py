import unittest

from src.counting.line_counter import CountingLine, LineCounter
from src.detection.vehicle_detector import Detection
from src.tracking.vehicle_tracker import TrackedVehicle, TrackingUnavailable, VehicleTracker


def vehicle(track_id, x, y, label="car"):
    return TrackedVehicle(track_id, Detection(label, 0.9, (x - 1, y - 1, x + 1, y + 1)))


class LineCounterTests(unittest.TestCase):
    def observe(self, counter, step, x, y, track_id=1, label="car"):
        return counter.observe(vehicle(track_id, x, y, label), step, step * 2, step / 10, 100, 100)

    def test_horizontal_crossing_and_duplicate_suppression_in_each_direction(self):
        counter = LineCounter(CountingLine())
        events = [
            event for step, y in enumerate([40, 49.8, 50.2, 60, 40, 60, 40])
            if (event := self.observe(counter, step, 50, y)[1]) is not None
        ]
        self.assertEqual([event.direction for event in events], ["down", "up"])
        self.assertEqual([(event.track_id, event.frame_index) for event in events], [(1, 6), (1, 8)])
        self.assertAlmostEqual(events[0].timestamp_sec, 0.15)
        self.assertEqual(counter.summary()["unique_count"], 1)
        self.assertEqual(counter.summary()["unique_crossing_count"], 1)
        self.assertEqual(counter.summary()["crossing_count"], 2)

    def test_vertical_line_and_distinct_track_ids_by_class(self):
        counter = LineCounter(CountingLine("vertical", 0.7))
        for track_id, label in enumerate(["car", "motorcycle", "bus", "truck"], 1):
            self.observe(counter, 0, 80, 25, track_id, label)
            direction, event = self.observe(counter, 1, 60, 75, track_id, label)
            self.assertEqual((direction, event.vehicle_class), ("left", label))
        _, event = self.observe(counter, 2, 85, 75, 1)
        self.assertEqual(event.direction, "right")
        summary = counter.summary()
        self.assertEqual(summary["unique_class_counts"], {"car": 1, "motorcycle": 1, "bus": 1, "truck": 1})
        self.assertEqual(summary["crossing_direction_counts"], {"left": 4, "right": 1})

    def test_short_gap_keeps_same_id_and_long_gap_does_not_infer_crossing(self):
        for steps, crossed in [((0, 3), True), ((0, 4), False)]:
            with self.subTest(steps=steps):
                counter = LineCounter(CountingLine(), max_gap=2)
                self.observe(counter, steps[0], 20, 30)
                _, event = self.observe(counter, steps[1], 20, 70)
                self.assertEqual(event is not None, crossed)
                self.assertEqual(counter.summary()["unique_count"], 1)

    def test_new_id_does_not_inherit_crossing_history_and_class_flicker_counts_once(self):
        counter = LineCounter(CountingLine())
        self.observe(counter, 0, 20, 30, label="bus")
        self.observe(counter, 1, 20, 35, label="bus")
        self.observe(counter, 2, 20, 40, label="truck")
        self.assertIsNone(self.observe(counter, 3, 20, 70, track_id=2)[1])
        summary = counter.summary()
        self.assertEqual(summary["unique_class_counts"], {"car": 1, "motorcycle": 0, "bus": 1, "truck": 0})
        self.assertEqual(summary["crossing_count"], 0)

    def test_deadband_and_first_sample_do_not_emit_crossings(self):
        counter = LineCounter(CountingLine())
        for step, y in enumerate([50, 50.3, 49.6, 60, 55, 50]):
            self.assertIsNone(self.observe(counter, step, 20, y)[1])
        self.assertEqual(counter.summary()["unique_count"], 1)

    def test_invalid_line_configs(self):
        for orientation, position in [("diagonal", 0.5), ("vertical", float("nan")), ("horizontal", 0.999)]:
            with self.subTest(orientation=orientation, position=position), self.assertRaises(ValueError):
                CountingLine(orientation, position)


class ByteTrackRuntimeTests(unittest.TestCase):
    def test_tracker_keeps_id_across_motion_and_one_empty_frame(self):
        try:
            tracker = VehicleTracker()
        except (TrackingUnavailable, ModuleNotFoundError) as error:
            self.skipTest(str(error))
        import numpy as np
        from ultralytics.engine.results import Boxes

        from src.detection.vehicle_detector import detections_from_boxes

        def track(rows):
            boxes = Boxes(np.array(rows, dtype=np.float32).reshape(-1, 6), (100, 100))
            return tracker.update(boxes, detections_from_boxes(boxes))

        first, = track([[10, 20, 30, 40, 0.9, 2]])
        second, = track([[11, 21, 31, 41, 0.9, 2]])
        self.assertEqual(track([]), [])
        recovered, = track([[12, 22, 32, 42, 0.9, 2]])
        self.assertEqual([second.track_id, recovered.track_id], [first.track_id, first.track_id])
