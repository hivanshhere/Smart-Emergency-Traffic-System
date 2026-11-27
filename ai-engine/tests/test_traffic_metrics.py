import unittest

from src.counting.vehicle_counter import count_visible_vehicles
from src.detection.vehicle_detector import Detection
from src.traffic_analysis.traffic_density import DensityThresholds


class TrafficMetricsTests(unittest.TestCase):
    def test_counts_each_class_in_one_frame(self):
        detections = [Detection(label, 0.8, (1, 2, 3, 4)) for label in ("car", "bus", "car")]
        self.assertEqual(count_visible_vehicles(detections), {"car": 2, "motorcycle": 0, "bus": 1, "truck": 0})

    def test_empty_frame_has_zero_detections_for_every_class(self):
        self.assertEqual(count_visible_vehicles([]), {"car": 0, "motorcycle": 0, "bus": 0, "truck": 0})

    def test_density_boundaries(self):
        thresholds = DensityThresholds()
        for count, expected in ((0, "low"), (5, "low"), (6, "medium"), (15, "medium"), (16, "high")):
            with self.subTest(count=count):
                self.assertEqual(thresholds.classify(count), expected)

    def test_density_accepts_custom_cutoffs(self):
        thresholds = DensityThresholds(low_max=0, medium_max=2)
        self.assertEqual([thresholds.classify(count) for count in (0, 1, 2, 3)], ["low", "medium", "medium", "high"])

    def test_density_rejects_invalid_values(self):
        with self.assertRaises(ValueError):
            DensityThresholds(low_max=5, medium_max=5)
        with self.assertRaises(ValueError):
            DensityThresholds().classify(-1)
