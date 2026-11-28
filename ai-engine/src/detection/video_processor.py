import csv
import json
import math
from dataclasses import asdict
from pathlib import Path
from tempfile import mkdtemp
from time import perf_counter, process_time

from src.counting.vehicle_counter import count_visible_vehicles
from src.detection.vehicle_detector import Detection, VEHICLE_CLASSES, VehicleDetector
from src.traffic_analysis.run_metrics import RunMetrics
from src.traffic_analysis.traffic_density import DensityThresholds


FRAME_COLUMNS = ("frame_index", "timestamp_sec", "visible_count", *VEHICLE_CLASSES.values(), "density")
DETECTION_COLUMNS = ("frame_index", "timestamp_sec", "class", "confidence", "x1", "y1", "x2", "y2")


class VideoInputError(ValueError):
    pass


def local_file(path: Path, label: str) -> Path:
    path = path.expanduser().resolve()
    if not path.is_file():
        raise ValueError(f"{label} must be an existing local file: {path}")
    return path


def open_video(cv2, video_path: Path):
    capture = cv2.VideoCapture(str(video_path))
    try:
        if not capture.isOpened():
            raise VideoInputError("Unable to open video. Check that the file is a supported, intact video.")
        has_frame, frame = capture.read()
        if not has_frame or frame is None or frame.size == 0:
            raise VideoInputError("Video contains no readable frames.")
        fps = capture.get(cv2.CAP_PROP_FPS)
        if not math.isfinite(fps) or fps <= 0:
            raise VideoInputError("Video has an invalid or missing frame rate.")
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
    height, width = frame.shape[:2]
    scale = max(1.0, width / 800, height / 600)
    text_thickness = round(scale)
    for detection in detections:
        x1, y1, x2, y2 = map(round, detection.xyxy)
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2 * text_thickness)
        label = f"{detection.label} {detection.confidence:.2f}"
        (label_width, _), _ = cv2.getTextSize(label, font, 0.5 * scale, text_thickness)
        position = (min(x1, max(0, width - label_width - 1)), max(round(15 * scale), y1 - round(6 * scale)))
        cv2.putText(frame, label, position, font, 0.5 * scale, (0, 0, 0), 3 * text_thickness, cv2.LINE_AA)
        cv2.putText(frame, label, position, font, 0.5 * scale, color, text_thickness, cv2.LINE_AA)

    summary = f"Visible: {visible_count} | Density proxy: {density}"
    summary_position = (round(10 * scale), round(24 * scale))
    cv2.putText(frame, summary, summary_position, font, 0.6 * scale, (0, 0, 0), 4 * text_thickness, cv2.LINE_AA)
    cv2.putText(frame, summary, summary_position, font, 0.6 * scale, (255, 255, 255), text_thickness, cv2.LINE_AA)


def process_video(
    video_path: Path,
    weights: Path,
    confidence: float,
    image_size: int,
    output_dir: Path,
    thresholds: DensityThresholds,
    frame_interval: int = 1,
) -> Path:
    if frame_interval < 1:
        raise ValueError("Frame interval must be a positive integer.")
    video_path = local_file(video_path, "Input video")
    weights = local_file(weights, "Model weights")
    if weights.suffix.lower() != ".pt":
        raise ValueError("Model weights must be a local .pt file.")

    import cv2

    capture, frame, fps = open_video(cv2, video_path)
    try:
        setup_start = perf_counter()
        detector = VehicleDetector(weights, confidence, image_size)
        setup_seconds = perf_counter() - setup_start
        processing_start, cpu_start = perf_counter(), process_time()
        metrics = RunMetrics()
        height, width = frame.shape[:2]
        output_dir = output_dir.expanduser().resolve()
        output_dir.mkdir(parents=True, exist_ok=True)
        run_dir = Path(mkdtemp(prefix="run-", dir=output_dir))
        output_video = run_dir / "annotated.mp4"
        preview_path = run_dir / "preview.jpg"
        preview = None
        observation = None
        codec = cv2.VideoWriter_fourcc(*"mp4v")
        output_fps = fps / frame_interval
        pad_width, pad_height = width % 2, height % 2
        writer = cv2.VideoWriter(
            str(output_video), codec, output_fps, (width + pad_width, height + pad_height)
        )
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

                frame_index = frames_processed = 0
                has_frame = True
                while has_frame:
                    if frame is None or frame.size == 0 or frame.shape[:2] != (height, width):
                        raise VideoInputError(f"Unexpected frame data at frame {frame_index}.")
                    if frame_index % frame_interval == 0:
                        timestamp_sec = frame_index / fps
                        results = detector.detect(frame)
                        counts = count_visible_vehicles(results)
                        visible_count = sum(counts.values())
                        density = thresholds.classify(visible_count)
                        metrics.record(results, counts, visible_count, density)
                        annotate_frame(cv2, frame, results, visible_count, density)
                        if observation is None or visible_count > observation["visible_count"]:
                            preview = frame.copy()
                            observation = {
                                "frame_index": frame_index,
                                "timestamp_sec": timestamp_sec,
                                "visible_count": visible_count,
                                "counts": counts,
                                "density": density,
                            }
                        if pad_width or pad_height:
                            frame = cv2.copyMakeBorder(frame, 0, pad_height, 0, pad_width, cv2.BORDER_REPLICATE)
                        writer.write(frame)
                        frames.writerow((frame_index, f"{timestamp_sec:.6f}", visible_count, *counts.values(), density))
                        detections.writerows(detection_row(frame_index, timestamp_sec, result) for result in results)
                        frames_processed += 1
                    frame_index += 1
                    has_frame, frame = capture.read()
        finally:
            writer.release()
    finally:
        capture.release()

    if not output_video.is_file() or output_video.stat().st_size == 0:
        raise ValueError(f"Video writer produced no output: {output_video}")
    if not cv2.imwrite(str(preview_path), preview):
        raise ValueError("Unable to save the annotated preview.")

    metadata = {
        "source": video_path.name,
        "source_bytes": video_path.stat().st_size,
        "weights": weights.name,
        "fps": fps,
        "output_fps": output_fps,
        "width": width,
        "height": height,
        "frames_read": frame_index,
        "frames_processed": frames_processed,
        "frame_interval": frame_interval,
        "confidence_threshold": confidence,
        "image_size": image_size,
        "density_method": "visible_vehicle_count",
        "density_thresholds": asdict(thresholds),
        "observation": observation,
        "metrics": metrics.summarize(
            frames_processed, perf_counter() - processing_start, process_time() - cpu_start, setup_seconds
        ),
    }
    temporary_metadata = run_dir / "run.json.partial"
    with temporary_metadata.open("x", encoding="utf-8") as run_file:
        json.dump(metadata, run_file, indent=2, allow_nan=False)
        run_file.write("\n")
    temporary_metadata.rename(run_dir / "run.json")
    return run_dir
