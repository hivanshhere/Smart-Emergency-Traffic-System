import argparse
import csv
import json
from datetime import datetime, timezone
from pathlib import Path
from tempfile import mkdtemp
from uuid import uuid4

from src.detection.video_processor import open_video
from src.traffic_analysis.validation import (
    BOX_COLUMNS, COUNT_COLUMNS, compare_counts, detection_scores,
    read_boxes, read_counts, read_predictions,
)


OUTPUT_DIR = Path(__file__).resolve().parent / "outputs" / "validation"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, data):
    with path.open("x", encoding="utf-8") as stream:
        json.dump(data, stream, indent=2, allow_nan=False)
        stream.write("\n")


def prepare(args):
    import cv2

    run_dir = args.run.resolve()
    run = read_json(run_dir / "run.json")
    video = args.video.resolve()
    source_bytes = video.stat().st_size
    if video.name != run["source"] or source_bytes != run.get("source_bytes", source_bytes):
        raise ValueError("Use the original source video from the supplied detection run.")

    processed = run["frames_processed"]
    if processed < 1:
        raise ValueError("The run has no processed frames to review.")
    sample_count = min(args.samples, processed)
    interval = run.get("frame_interval", 1)
    selected = [(2 * i + 1) * processed // (2 * sample_count) * interval for i in range(sample_count)]
    capture, frame, fps = open_video(cv2, video)
    try:
        height, width = frame.shape[:2]
        if abs(fps - run["fps"]) > 0.001 or (width, height) != (run.get("width", width), run.get("height", height)):
            raise ValueError("Source frame size or FPS differs from the detection run.")
        roi = args.roi or [0, 0, width, height]
        left, top, right, bottom = roi
        if not (0 <= left < right <= width and 0 <= top < bottom <= height):
            raise ValueError("ROI must be a nonempty rectangle inside the original image.")

        args.output_dir.mkdir(parents=True, exist_ok=True)
        sample_dir = Path(mkdtemp(prefix="sample-", dir=args.output_dir.resolve()))
        images = sample_dir / "frames"
        images.mkdir()
        current = 0
        for index in selected:
            if index != current:
                for _ in range(index - current - 1):
                    if not capture.grab():
                        raise ValueError(f"Source ended before selected frame {index}.")
                ok, frame = capture.read()
                if not ok:
                    raise ValueError(f"Cannot decode selected frame {index}.")
                current = index
            # Encode first so Windows paths with spaces or Unicode use Python's file handling.
            written, image = cv2.imencode(".jpg", frame)
            if not written:
                raise ValueError(f"Cannot encode selected frame {index}.")
            (images / f"frame-{index:06d}.jpg").write_bytes(image.tobytes())
    finally:
        capture.release()

    with (sample_dir / "ground_truth_counts.csv").open("x", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(COUNT_COLUMNS)
        writer.writerows((index, f"{index / fps:.6f}", "", "", "", "", "", "", "") for index in selected)
    with (sample_dir / "ground_truth_boxes.csv").open("x", encoding="utf-8", newline="") as stream:
        csv.writer(stream).writerow(BOX_COLUMNS)
    write_json(sample_dir / "sample.json", {
        "source": run["source"], "detection_run": str(run_dir), "condition": args.condition,
        "camera": args.camera, "width": width, "height": height, "roi_xyxy": roi, "frames": selected,
    })
    print(f"Prepared {sample_count} unannotated frames in {sample_dir}")


def compare(args):
    sample_dir = args.sample.resolve()
    sample = read_json(sample_dir / "sample.json")
    run_dir = Path(sample["detection_run"])
    run = read_json(run_dir / "run.json")
    truth = read_counts(args.counts or sample_dir / "ground_truth_counts.csv", set(sample["frames"]))
    if not truth:
        raise ValueError("No reviewed frames found. Fill all four count columns and reviewer for at least one frame.")
    roi = sample["roi_xyxy"]
    truth_boxes = read_boxes(args.boxes, truth, roi, sample["width"], sample["height"])
    predictions = read_predictions(run_dir / "detections.csv", truth, roi)
    report = {
        "status": "ready",
        "source": sample["source"], "condition": sample["condition"], "camera": sample["camera"],
        "roi_xyxy": roi, "width": sample["width"], "height": sample["height"],
        "frames_processed": run["frames_processed"], "confidence_threshold": run["confidence_threshold"],
        "peak_visible_count": run["observation"]["visible_count"],
        "density_thresholds": run["density_thresholds"], "metrics": run.get("metrics"),
        "counts": compare_counts(truth, predictions),
        "boxes": detection_scores(predictions, truth_boxes, args.iou),
    }
    reports = sample_dir.parent / "reports"
    reports.mkdir(exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    destination = reports / f"report-{stamp}-{uuid4().hex}.json"
    pending = destination.with_suffix(".partial")
    write_json(pending, report)
    pending.rename(destination)
    print(f"Compared {len(truth)} reviewed frames. Report saved to {destination}")


def main():
    parser = argparse.ArgumentParser(description="Prepare raw frames and compare local ground truth with YOLO exports.")
    subcommands = parser.add_subparsers(dest="command", required=True)
    prepare_parser = subcommands.add_parser("prepare")
    prepare_parser.add_argument("--video", type=Path, required=True)
    prepare_parser.add_argument("--run", type=Path, required=True, help="Directory of an existing successful CLI run")
    prepare_parser.add_argument("--condition", choices=("normal", "heavy", "mixed"), required=True)
    prepare_parser.add_argument("--camera", required=True)
    prepare_parser.add_argument("--samples", type=int, default=6)
    prepare_parser.add_argument("--roi", type=int, nargs=4, metavar=("LEFT", "TOP", "RIGHT", "BOTTOM"))
    prepare_parser.add_argument("--output-dir", type=Path, default=OUTPUT_DIR)
    compare_parser = subcommands.add_parser("compare")
    compare_parser.add_argument("--sample", type=Path, required=True)
    compare_parser.add_argument("--counts", type=Path, help="Reviewed CSV (defaults to the one in the sample folder)")
    compare_parser.add_argument("--boxes", type=Path, help="Bounding-box CSV for rows marked boxes_complete=yes")
    compare_parser.add_argument("--iou", type=float, default=0.5)
    args = parser.parse_args()
    try:
        if args.command == "prepare":
            if args.samples < 1 or not args.camera.strip():
                raise ValueError("Sample count must be positive and camera must be named.")
            prepare(args)
        else:
            if not 0 < args.iou <= 1:
                raise ValueError("IoU must be greater than 0 and at most 1.")
            compare(args)
    except (OSError, ValueError, KeyError) as error:
        parser.exit(1, f"Validation failed: {error}\n")


if __name__ == "__main__":
    main()
