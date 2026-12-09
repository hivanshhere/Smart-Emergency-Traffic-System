import csv
import json
import unittest
from argparse import Namespace
from pathlib import Path
from tempfile import TemporaryDirectory

from src.traffic_analysis.tracking_evaluation import Event, Observation, assign, score_crossings, score_trajectories
from validate_tracking import CROSSING_COLUMNS, FRAME_COLUMNS, TRAJECTORY_COLUMNS, compare


BOX = (1, 2, 12, 13)
OTHER = (20, 10, 30, 20)


class MatchingTests(unittest.TestCase):
    def test_frame_assignment_prioritizes_number_of_valid_matches(self):
        self.assertEqual(assign([[1, 0.51], [0.52, 0]]), [(0, 1), (1, 0)])
        self.assertEqual(assign([[10, 2], [2, 0]], most_matches_first=False), [(0, 0)])
        self.assertEqual(assign([[0, 0]]), [])

    def test_switch_fragment_detector_miss_and_overlapping_id(self):
        manual = Observation("A", "car", BOX)
        truth = {index: [manual] for index in range(5)}
        detections = {index: [manual] for index in (0, 1, 2, 3)}
        tracks = {
            0: [Observation("1", "car", BOX)],
            1: [Observation("1", "car", BOX), Observation("2", "truck", (2, 2, 12, 13))],
            3: [Observation("3", "truck", BOX)],
        }
        report, evidence = score_trajectories(set(range(5)), truth, tracks, detections, 0.5)
        self.assertEqual(report["detector_observations"]["fn"], 1)
        self.assertEqual(report["tracker_observations"]["fn"], 2)
        self.assertEqual(report["tracker_observations"]["fp"], 1)
        self.assertEqual(report["id_switch_count"], 1)
        self.assertEqual(report["fragmentation_count"], 1)
        self.assertEqual(report["adjacent_continuity"], 0.25)
        self.assertEqual(report["matched_box_class_disagreements"], 1)
        self.assertEqual(report["incorrect_identity_associations"], 1)
        self.assertEqual(report["unique_ids"]["signed_error"], 2)
        self.assertEqual(report["unique_ids"]["manual_ids_with_multiple_predicted_ids"], {"A": ["1", "2", "3"]})
        self.assertEqual(evidence["2"], [(1, "A")])

    def test_visible_and_review_gaps_have_different_semantics(self):
        truth = {frame: [Observation("A", "car", BOX)] for frame in (0, 2, 4)}
        tracks = {frame: [Observation(str(frame), "car", BOX)] for frame in (0, 2, 4)}
        report, _ = score_trajectories({0, 1, 2, 4}, truth, tracks, {}, 0.5)
        self.assertEqual(report["id_switch_count"], 1)
        self.assertTrue(report["id_switches"][0]["after_visibility_gap"])
        self.assertEqual(report["fragmentation_count"], 0)
        self.assertIsNone(report["adjacent_continuity"])

    def test_track_assigned_to_two_manual_vehicles(self):
        truth = {0: [Observation("A", "car", BOX)], 1: [Observation("B", "car", OTHER)]}
        tracks = {0: [Observation("1", "car", BOX)], 1: [Observation("1", "car", OTHER)]}
        report, _ = score_trajectories({0, 1}, truth, tracks, {}, 0.5)
        self.assertEqual(report["multi_identity_tracks"], {"1": ["A", "B"]})
        self.assertEqual(report["incorrect_identity_associations"], 1)

    def test_crossing_matching_preserves_identity_and_detects_physical_duplicates(self):
        manual = [Event("A", "left", 10, 1), Event("B", "left", 20, 2)]
        predicted = [Event("1", "left", 10, 1), Event("2", "left", 11, 1.1), Event("3", "left", 20, 2)]
        evidence = {"1": [(10, "A")], "2": [(11, "A")], "3": [(20, "A"), (21, "B")]}
        report = score_crossings(manual, predicted, evidence, fps=10, tolerance=0.2)
        self.assertEqual((report["tp"], report["fp"], report["fn"]), (1, 2, 1))
        self.assertAlmostEqual(report["precision"], 1 / 3)
        self.assertEqual(report["recall"], 0.5)
        self.assertEqual(report["duplicate_track_direction_events"], 0)
        self.assertEqual(report["duplicate_physical_direction_events"], 1)
        self.assertEqual(report["predictions_without_resolved_manual_identity"], 1)


class EvaluationIntegrationTests(unittest.TestCase):
    @staticmethod
    def write_csv(path, columns, rows=()):
        with path.open("w", newline="", encoding="utf-8") as stream:
            writer = csv.writer(stream)
            writer.writerow(columns)
            writer.writerows(rows)

    def test_report_requires_review_then_supports_partial_and_full_crossing_coverage(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            review, run = root / "review", root / "run"
            review.mkdir()
            run.mkdir()
            source = dict(source="test.mp4", source_bytes=100, width=100, height=100, frames_read=2, fps=10.0)
            line = dict(orientation="vertical", position=0.5, deadband=0.005)
            (review / "review.json").write_text(json.dumps(dict(source, line=line)), encoding="utf-8")
            (run / "run.json").write_text(
                json.dumps(dict(source, tracking={"line": line}, frame_interval=1, frames_processed=2)), encoding="utf-8"
            )
            args = Namespace(review=review, run=run, output_dir=root / "reports", iou=0.5, time_tolerance=0.35)
            manifest = review / "frame_manifest.csv"
            self.write_csv(manifest, FRAME_COLUMNS, [(0, 0, "0.jpg", "", "", ""), (1, 0.1, "1.jpg", "", "", "")])
            with self.assertRaisesRegex(ValueError, "No independently reviewed frames"):
                compare(args)
            self.assertFalse(args.output_dir.exists())

            observations = [(0, "car", 52, 10, 64, 22), (1, "car", 38, 10, 50, 22)]
            columns = ("frame_index", "class", "x1", "y1", "x2", "y2")
            self.write_csv(run / "detections.csv", columns, observations)
            self.write_csv(run / "tracks.csv", (*columns, "track_id"), [(*r, "7") for r in observations])
            self.write_csv(run / "crossings.csv", ("frame_index", "timestamp_sec", "track_id", "direction"),
                           [(1, 0.1, "7", "left")])
            self.write_csv(review / "manual_trajectory_annotations.csv", TRAJECTORY_COLUMNS, [
                (f, f / 10, "A", label, *box, "left", "", "", "") for f, label, *box in observations
            ])
            self.write_csv(review / "crossing_ground_truth.csv", CROSSING_COLUMNS, [(1, 0.1, "A", "car", "left", "")])
            self.write_csv(manifest, FRAME_COLUMNS, [(0, 0, "0.jpg", "yes", "", "test"), (1, 0.1, "1.jpg", "yes", "", "test")])
            compare(args)
            partial = json.loads(next(args.output_dir.glob("*/report.json")).read_text())
            self.assertEqual(partial["crossings"]["status"], "awaiting_full_review")
            self.write_csv(manifest, FRAME_COLUMNS, [
                (0, 0, "0.jpg", "yes", "yes", "test"), (1, 0.1, "1.jpg", "yes", "yes", "test")
            ])
            compare(args)
            reports = [json.loads(path.read_text()) for path in args.output_dir.glob("*/report.json")]
            self.assertEqual(len(reports), 2)
            scored = next(report for report in reports if report["crossings"]["status"] == "scored")
            self.assertEqual(scored["crossings"]["tp"], 1)
            self.assertEqual(scored["trajectories"]["adjacent_continuity"], 1)
