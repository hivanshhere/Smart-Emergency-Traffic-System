import csv
import json
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

from src.detection.vehicle_detector import Detection
from src.detection.video_processor import detection_row, local_file, open_video, process_video
from src.traffic_analysis.traffic_density import DensityThresholds


class VideoProcessorTests(unittest.TestCase):
    def test_local_file_accepts_spaces_and_rejects_missing_or_directory(self):
        with TemporaryDirectory() as directory:
            folder = Path(directory)
            video = folder / "traffic clip.mp4"
            video.touch()
            self.assertEqual(local_file(video, "Input video"), video.resolve())
            for invalid in (folder, folder / "missing.mp4", Path("https://example.invalid/video.mp4")):
                with self.subTest(path=invalid), self.assertRaisesRegex(ValueError, "existing local file"):
                    local_file(invalid, "Input video")

    def test_unopenable_video_releases_capture(self):
        cv2 = Mock()
        capture = cv2.VideoCapture.return_value
        capture.isOpened.return_value = False
        with self.assertRaisesRegex(ValueError, "Unable to open video"):
            open_video(cv2, Path("corrupt.mp4"))
        capture.release.assert_called_once_with()

    def test_video_without_readable_frames_releases_capture(self):
        cv2 = Mock()
        capture = cv2.VideoCapture.return_value
        capture.isOpened.return_value = True
        capture.read.return_value = (False, None)
        with self.assertRaisesRegex(ValueError, "no readable frames"):
            open_video(cv2, Path("empty.mp4"))
        capture.release.assert_called_once_with()

    def test_video_with_invalid_fps_releases_capture(self):
        cv2 = Mock()
        capture = cv2.VideoCapture.return_value
        capture.read.return_value = (True, Mock(size=100))
        capture.get.return_value = float("nan")
        with self.assertRaisesRegex(ValueError, "invalid or missing frame rate"):
            open_video(cv2, Path("no-fps.mp4"))
        capture.release.assert_called_once_with()

    def test_detection_csv_row(self):
        detection = Detection("truck", 0.8123456, (10.25, 20, 120.5, 250))
        self.assertEqual(
            detection_row(6, 0.24, detection),
            (6, "0.240000", "truck", "0.812346", "10.25", "20.00", "120.50", "250.00"),
        )

    def test_cli_rejects_missing_weights_before_loading_dependencies(self):
        with TemporaryDirectory() as directory:
            video = Path(directory) / "input.mp4"
            video.touch()
            missing_weights = Path(directory) / "yolo26n.pt"
            entrypoint = Path(__file__).resolve().parents[1] / "main.py"
            completed = subprocess.run(
                [sys.executable, "-B", str(entrypoint), "--input", str(video), "--weights", str(missing_weights)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(completed.returncode, 1)
            self.assertIn("Model weights must be an existing local file", completed.stderr)

    def test_pipeline_writes_frame_and_detection_rows_with_mock_adapters(self):
        cv2 = Mock()
        capture = cv2.VideoCapture.return_value
        writer = cv2.VideoWriter.return_value
        frame = Mock(size=400, shape=(10, 40, 3))
        cv2.getTextSize.return_value = ((12, 8), 3)
        capture.read.side_effect = [(True, frame), (True, frame), (True, frame), (False, None)]
        capture.get.return_value = 25.0

        def mock_video_writer(path, _codec, _fps, _size):
            Path(path).write_bytes(b"mock video content")
            return writer

        cv2.VideoWriter.side_effect = mock_video_writer

        with TemporaryDirectory() as directory:
            folder = Path(directory)
            video = folder / "input.mp4"
            weights = folder / "yolo26n.pt"
            video.touch()
            weights.touch()
            with patch.dict(sys.modules, {"cv2": cv2}), patch(
                "src.detection.video_processor.VehicleDetector"
            ) as detector:
                detector.return_value.detect.side_effect = [[], [Detection("car", 0.8, (1, 2, 3, 4))]]
                run = process_video(video, weights, 0.25, 640, folder / "outputs", DensityThresholds(), 2)

            with (run / "frames.csv").open(newline="", encoding="utf-8") as stream:
                rows = list(csv.DictReader(stream))
            self.assertEqual([row["visible_count"] for row in rows], ["0", "1"])
            self.assertEqual([row["timestamp_sec"] for row in rows], ["0.000000", "0.080000"])
            self.assertEqual([row["density"] for row in rows], ["low", "low"])
            with (run / "detections.csv").open(newline="", encoding="utf-8") as stream:
                detections = list(csv.DictReader(stream))
            self.assertEqual([(row["frame_index"], row["class"]) for row in detections], [("2", "car")])
            report = json.loads((run / "run.json").read_text(encoding="utf-8"))
            self.assertEqual(report["frames_processed"], 2)
            self.assertEqual(report["frames_read"], 3)
            self.assertEqual(report["output_fps"], 12.5)
            self.assertEqual(report["observation"]["frame_index"], 2)
            self.assertEqual(report["observation"]["counts"]["car"], 1)
            self.assertEqual(report["metrics"]["detections"]["class_counts"]["car"], 1)
            self.assertEqual(report["metrics"]["detections"]["confidence"]["bins"]["0.75–1.00"], 1)
            self.assertEqual(report["metrics"]["visible_count_histogram"], {"0": 1, "1": 1})
            self.assertEqual(report["metrics"]["density_frame_counts"]["low"], 2)
            self.assertGreater(report["metrics"]["performance"]["processing_fps"], 0)
            cv2.rectangle.assert_called_once()
            cv2.imwrite.assert_called_once_with(str(run / "preview.jpg"), frame.copy.return_value)
            self.assertEqual(writer.write.call_count, 2)
            writer.release.assert_called_once_with()
            capture.release.assert_called_once_with()
