import tempfile
import unittest
from pathlib import Path

from src.traffic_analysis.validation import CLASSES, compare_counts, detection_scores, in_region, read_boxes, read_counts


class ValidationTests(unittest.TestCase):
    def test_count_match_can_hide_class_errors(self):
        truth = {3: (dict.fromkeys(CLASSES, 0) | {"truck": 1}, False)}
        predictions = {3: [("car", 0.8, (0, 0, 10, 10))]}
        result = compare_counts(truth, predictions)
        self.assertIsNone(result["mae"])
        row = result["comparisons"][0]
        self.assertEqual(row["absolute_error"], 0)
        self.assertEqual(row["per_class_error"], {"car": 1, "motorcycle": 0, "bus": 0, "truck": 1})
        self.assertIsNone(detection_scores(predictions, {}, 0.5))

    def test_counts_and_scores_use_distinct_denominators(self):
        empty = dict.fromkeys(CLASSES, 0)
        truth = {3: (empty | {"car": 1}, True), 6: (empty | {"truck": 1}, True)}
        box = (0, 0, 10, 10)
        predictions = {3: [("car", .9, box), ("car", .8, box)], 6: [("car", .95, box)]}
        result = compare_counts(truth, predictions)
        self.assertEqual(result["mae"], .5)
        self.assertEqual(result["per_class_mae"]["truck"], .5)
        boxes = {3: [("car", box)], 6: [("truck", box)]}
        result = detection_scores(predictions, boxes, 0.5)
        self.assertEqual(result["overall"], {"tp": 1, "fp": 2, "fn": 1, "precision": 1 / 3, "recall": .5})
        self.assertIsNone(result["per_class"]["bus"]["recall"])

    def test_missing_ground_truth_rows_and_box_coverage(self):
        with tempfile.TemporaryDirectory() as directory:
            counts = Path(directory) / "counts.csv"
            counts.write_text(
                "frame_index,timestamp_sec,car,motorcycle,bus,truck,reviewer,boxes_complete,notes\n"
                "3,0.12,1,0,0,0,Reviewer,yes,\n6,0.24,,,,,,,\n",
                encoding="utf-8",
            )
            truth = read_counts(counts, {3, 6})
            self.assertEqual(list(truth), [3])
            with self.assertRaisesRegex(ValueError, "Supply --boxes"):
                read_boxes(None, truth, (0, 0, 30, 30), 30, 30)
            boxes = Path(directory) / "boxes.csv"
            boxes.write_text("frame_index,class,x1,y1,x2,y2\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "do not match"):
                read_boxes(boxes, truth, (0, 0, 30, 30), 30, 30)

    def test_region_uses_the_box_center_and_exclusive_right_edge(self):
        self.assertTrue(in_region((5, 4, 15, 14), (10, 0, 20, 20)))
        self.assertFalse(in_region((15, 4, 25, 14), (10, 0, 20, 20)))
