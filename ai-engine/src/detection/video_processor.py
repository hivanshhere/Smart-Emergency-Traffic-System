import csv
import json
import math
from dataclasses import asdict
from pathlib import Path
from tempfile import mkdtemp

from src.counting.vehicle_counter import count_visible_vehicles
from src.detection.vehicle_detector import Detection, VEHICLE_CLASSES, VehicleDetector
from src.traffic_analysis.traffic_density import DensityThresholds


FRAME_COLUMNS = ("frame_index", "timestamp_sec", "visible_count", *VEHICLE_CLASSES.values(), "density")
DETECTION_COLUMNS = ("frame_index", "timestamp_sec", "class", "confidence", "x1", "y1", "x2", "y2")


def local_file(path: Path, label: str) -> Path:
    path = path.expanduser().resolve()
    if not path.is_file():
        raise ValueError(f"{label} must be an existing local file: {path}")
    return path


def open_video(cv2, video_path: Path):
    capture = cv2.VideoCapture(str(video_path))
    try:
        if not capture.isOpened():
            raise ValueError(f"Unable to open video: {video_path}")
        has_frame, frame = capture.read()
        if not has_frame or frame is None or frame.size == 0:
            raise ValueError(f"Video contains no readable frames: {video_path}")
        fps = capture.get(cv2.CAP_PROP_FPS)
        if not math.isfinite(fps) or fps <= 0:
            raise ValueError(f"Video has an invalid or missing frame rate: {video_path}")
        return capture, frame, fps
    except Exception:
        capture.release()
        raise


def detection_row(frame_index: int, timestamp_sec: float, detection: Detection) -> tuple:
    return (
        frame_index,
        f"{timestamp_sec:.6f}",
        detection.label,
        f"{detection.confidence:.6f}",
        *(f"{coordinate:.2f}" for coordinate in detection.xyxy),
    )


def annotate_frame(cv2, frame, detections: list[Detection], visible_count: int, density: str):
    font = cv2.FONT_HERSHEY_SIMPLEX
    color = (110, 230, 120)
    for detection in detections:
        x1, y1, x2, y2 = map(round, detection.xyxy)
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
        position = (x1, max(15, y1 - 6))
        label = f"{detection.label} {detection.confidence:.2f}"
        cv2.putText(frame, label, position, font, 0.5, (0, 0, 0), 3, cv2.LINE_AA)
        cv2.putText(frame, label, position, font, 0.5, color, 1, cv2.LINE_AA)

    summary = f"Visible: {visible_count} | Density proxy: {density}"
    cv2.putText(frame, summary, (10, 24), font, 0.6, (0, 0, 0), 4, cv2.LINE_AA)
    cv2.putText(frame, summary, (10, 24), font, 0.6, (255, 255, 255), 1, cv2.LINE_AA)


def process_video(
    video_path: Path,
    weights: Path,
    confidence: float,
    image_size: int,
    output_dir: Path,
    thresholds: DensityThresholds,
) -> Path:
    video_path = local_file(video_path, "Input video")
    weights = local_file(weights, "Model weights")
    if weights.suffix.lower() != ".pt":
        raise ValueError("Model weights must be a local .pt file.")

    import cv2

    capture, frame, fps = open_video(cv2, video_path)
    try:
        detector = VehicleDetector(weights, confidence, image_size)
        height, width = frame.shape[:2]
        output_dir = output_dir.expanduser().resolve()
        output_dir.mkdir(parents=True, exist_ok=True)
        run_dir = Path(mkdtemp(prefix="run-", dir=output_dir))
        output_video = run_dir / "annotated.mp4"
        codec = cv2.VideoWriter_fourcc(*"mp4v")
        writer = cv2.VideoWriter(str(output_video), codec, fps, (width, height))
        try:
            if not writer.isOpened():
                raise ValueError(f"Unable to create MP4 video in {run_dir}; check codec and write access.")
            with (
                (run_dir / "frames.csv").open("x", encoding="utf-8", newline="") as frame_file,
                (run_dir / "detections.csv").open("x", encoding="utf-8", newline="") as detection_file,
            ):
                frames = csv.writer(frame_file)
                detections = csv.writer(detection_file)
                frames.writerow(FRAME_COLUMNS)
                detections.writerow(DETECTION_COLUMNS)

                frame_index = 0
                has_frame = True
                while has_frame:
                    if frame is None or frame.size == 0 or frame.shape[:2] != (height, width):
                        raise ValueError(f"Unexpected frame data at frame {frame_index}.")
                    timestamp_sec = frame_index / fps
                    results = detector.detect(frame)
                    counts = count_visible_vehicles(results)
                    visible_count = sum(counts.values())
                    density = thresholds.classify(visible_count)
                    annotate_frame(cv2, frame, results, visible_count, density)
                    writer.write(frame)
                    frames.writerow((frame_index, f"{timestamp_sec:.6f}", visible_count, *counts.values(), density))
                    detections.writerows(detection_row(frame_index, timestamp_sec, result) for result in results)
                    frame_index += 1
                    has_frame, frame = capture.read()
        finally:
            writer.release()
    finally:
        capture.release()

    if not output_video.is_file() or output_video.stat().st_size == 0:
        raise ValueError(f"Video writer produced no output: {output_video}")

    metadata = {
        "source": video_path.name,
        "weights": weights.name,
        "fps": fps,
        "frames_processed": frame_index,
        "confidence_threshold": confidence,
        "image_size": image_size,
        "density_method": "visible_vehicle_count",
        "density_thresholds": asdict(thresholds),
    }
    temporary_metadata = run_dir / "run.json.partial"
    with temporary_metadata.open("x", encoding="utf-8") as run_file:
        json.dump(metadata, run_file, indent=2, allow_nan=False)
        run_file.write("\n")
    temporary_metadata.rename(run_dir / "run.json")
    return run_dir
