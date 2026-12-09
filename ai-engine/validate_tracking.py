import argparse
import csv
import math
from collections import defaultdict
from pathlib import Path
from tempfile import mkdtemp

from src.counting.line_counter import CountingLine
from src.detection.video_processor import local_file, open_video
from src.traffic_analysis.tracking_evaluation import Event, Observation, score_crossings, score_trajectories
from src.traffic_analysis.validation import BOX_COLUMNS, CLASSES, coordinates, csv_rows
from validate import read_json, write_json


OUTPUT_DIR = Path(__file__).resolve().parent / "outputs" / "tracking-evaluation"
FRAME_COLUMNS = ("frame_index", "timestamp_sec", "image", "boxes_reviewed", "crossings_reviewed", "reviewer")
TRAJECTORY_COLUMNS = (
    "frame_index", "timestamp_sec", "manual_vehicle_id", "class", *BOX_COLUMNS[2:],
    "direction", "entry_observed", "exit_observed", "notes",
)
CROSSING_COLUMNS = ("frame_index", "timestamp_sec", "manual_vehicle_id", "class", "direction", "notes")


def new_directory(parent, prefix):
    parent.mkdir(parents=True, exist_ok=True)
    return Path(mkdtemp(prefix=prefix, dir=parent.resolve()))


def prepare(args):
    import cv2

    video = local_file(args.video, "Source video")
    line = CountingLine(args.line_orientation, args.line_position)
    capture, frame, fps = open_video(cv2, video)
    try:
        height, width = frame.shape[:2]
        expected_frames = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
        folder = new_directory(args.output_dir, "review-")
        (folder / "frames").mkdir()
        count = 0
        with (folder / "frame_manifest.csv").open("x", encoding="utf-8", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(FRAME_COLUMNS)
            while frame is not None:
                if frame.shape[:2] != (height, width):
                    raise ValueError(f"Frame dimensions changed at {count}.")
                filename = f"frames/frame-{count:06d}.jpg"
                encoded, image = cv2.imencode(".jpg", frame)
                if not encoded:
                    raise ValueError(f"Could not encode frame {count}.")
                (folder / filename).write_bytes(image.tobytes())
                writer.writerow((count, f"{count / fps:.6f}", filename, "", "", ""))
                count += 1
                ok, frame = capture.read()
                if not ok:
                    break
        if expected_frames > 0 and count != expected_frames:
            raise ValueError(f"Decoded {count} of {expected_frames} frames. Incomplete draft left in {folder}.")
    finally:
        capture.release()
    for filename, header in (
        ("manual_trajectory_annotations.csv", TRAJECTORY_COLUMNS),
        ("crossing_ground_truth.csv", CROSSING_COLUMNS),
    ):
        with (folder / filename).open("x", encoding="utf-8", newline="") as stream:
            csv.writer(stream).writerow(header)
    write_json(folder / "review.json", {
        "source": video.name, "source_bytes": video.stat().st_size, "frames_read": count,
        "fps": fps, "width": width, "height": height,
        "line": {"orientation": line.orientation, "position": line.position, "deadband": line.deadband},
    })
    print(f"Prepared {count} raw frames and blank annotation CSVs in {folder}")


def flag(row, key):
    value = row[key].strip().lower()
    if value not in ("", "yes", "no"):
        raise ValueError(f"Use yes or no for {key} at frame {row['frame_index']}.")
    return value == "yes"


def reviewed_frames(folder, review):
    box_frames, crossing_frames, seen = set(), set(), set()
    fps = review["fps"]
    for row in csv_rows(folder / "frame_manifest.csv", FRAME_COLUMNS):
        index = int(row["frame_index"])
        if index in seen or not 0 <= index < review["frames_read"]:
            raise ValueError(f"Unexpected or duplicate frame {index} in the manifest.")
        seen.add(index)
        if not math.isclose(float(row["timestamp_sec"]), index / fps, rel_tol=0, abs_tol=1e-5):
            raise ValueError(f"Manifest time at frame {index} differs from the video time.")
        boxes = flag(row, "boxes_reviewed")
        crossings = flag(row, "crossings_reviewed")
        if (boxes or crossings) and not row["reviewer"].strip():
            raise ValueError(f"Frame {index} needs a reviewer.")
        if crossings and not boxes:
            raise ValueError(f"Crossing review requires completed box review at frame {index}.")
        if boxes:
            box_frames.add(index)
        if crossings:
            crossing_frames.add(index)
    if len(seen) != review["frames_read"]:
        raise ValueError("The manifest must retain all of its original frame rows.")
    if not box_frames:
        raise ValueError("No independently reviewed frames. Fill the CSVs before comparing.")
    return box_frames, crossing_frames


def read_observations(path, reviewed, review, *, identity_column=None, manual=False):
    required = TRAJECTORY_COLUMNS if manual else BOX_COLUMNS
    if identity_column and not manual:
        required = (*required, identity_column)
    directions = CountingLine(**review["line"]).directions if manual else ()
    data = defaultdict(list)
    identities, per_frame_ids = {}, set()
    for row in csv_rows(path, required):
        index = int(row["frame_index"])
        if index not in reviewed:
            if manual:
                raise ValueError(f"Manual box on frame {index} needs boxes_reviewed=yes.")
            continue
        x1, y1, x2, y2 = coordinates(row)
        label = row["class"].strip().lower()
        if label not in CLASSES or not (0 <= x1 < x2 <= review["width"] and 0 <= y1 < y2 <= review["height"]):
            raise ValueError(f"Invalid class or bounds in {path.name} at frame {index}.")
        identity = row[identity_column].strip() if identity_column else ""
        if identity_column:
            if not identity or (index, identity) in per_frame_ids:
                raise ValueError(f"Missing or duplicate ID in {path.name} at frame {index}.")
            per_frame_ids.add((index, identity))
        if manual:
            if not math.isclose(float(row["timestamp_sec"]), index / review["fps"], rel_tol=0, abs_tol=1e-5):
                raise ValueError(f"Trajectory time at frame {index} differs from manifest time.")
            if row["direction"].strip().lower() not in ("", "unknown", "stationary", *directions):
                raise ValueError(f"Invalid trajectory direction at frame {index}.")
            flag(row, "entry_observed")
            flag(row, "exit_observed")
            if identities.setdefault(identity, label) != label:
                raise ValueError(f"Manual ID {identity} changes class.")
        data[index].append(Observation(identity, label, (x1, y1, x2, y2)))
    return data, identities


def read_events(path, review, identities=None):
    manual = identities is not None
    required = CROSSING_COLUMNS if manual else ("frame_index", "timestamp_sec", "track_id", "direction")
    line = CountingLine(**review["line"])
    seen = set()
    events = []
    fps = review["fps"]
    for row in csv_rows(path, required):
        index = int(row["frame_index"])
        timestamp = float(row["timestamp_sec"])
        identity = row["manual_vehicle_id" if manual else "track_id"].strip()
        direction = row["direction"].strip().lower()
        if not (identity and direction in line.directions and 0 <= index < review["frames_read"]
                and 0 <= timestamp <= (review["frames_read"] - 1) / fps + 1e-5):
            raise ValueError(f"Invalid crossing in {path.name} at frame {index}.")
        if manual and (
            identities.get(identity) != row["class"].strip().lower()
            or (identity, direction) in seen
            or abs(timestamp - index / fps) > 1 / fps + 1e-5
        ):
            raise ValueError(f"Check manual crossing ID, class, timestamp or repeated direction at frame {index}.")
        seen.add((identity, direction))
        events.append(Event(identity, direction, index, timestamp))
    return events


def compare(args):
    if not 0 < args.iou <= 1 or not math.isfinite(args.time_tolerance) or args.time_tolerance <= 0:
        raise ValueError("Specify IoU in (0, 1] and a finite positive time tolerance.")
    folder, run_dir = args.review.resolve(), args.run.resolve()
    review = read_json(folder / "review.json")
    run = read_json(run_dir / "run.json")
    if (any(run[key] != review[key] for key in ("source", "source_bytes", "width", "height", "frames_read"))
            or abs(run["fps"] - review["fps"]) > 1e-5
            or (run.get("tracking") or {}).get("line") != review["line"]
            or run["frame_interval"] != 1 or run["frames_processed"] != review["frames_read"]):
        raise ValueError("Use a complete interval-1 tracking run of the same source and counting line.")
    frames, crossing_frames = reviewed_frames(folder, review)
    truth, identities = read_observations(
        folder / "manual_trajectory_annotations.csv", frames, review, identity_column="manual_vehicle_id", manual=True
    )
    if not identities:
        raise ValueError("No manual vehicle boxes found. Scoring requires actual trajectory annotations.")
    tracks, _ = read_observations(run_dir / "tracks.csv", frames, review, identity_column="track_id")
    detections, _ = read_observations(run_dir / "detections.csv", frames, review)
    trajectories, evidence = score_trajectories(frames, truth, tracks, detections, args.iou)
    crossing = {"status": "awaiting_full_review", "frames_reviewed": len(crossing_frames)}
    if len(crossing_frames) == review["frames_read"]:
        events = read_events(folder / "crossing_ground_truth.csv", review, identities)
        predicted = read_events(run_dir / "crossings.csv", review)
        crossing = {"status": "scored", **score_crossings(events, predicted, evidence, review["fps"], args.time_tolerance)}
    destination = new_directory(args.output_dir, "report-") / "report.json"
    write_json(destination, {
        "source": review["source"], "source_frames": review["frames_read"], "line": review["line"],
        "review_directory": str(folder), "run_directory": str(run_dir),
        "trajectories": trajectories, "crossings": crossing,
    })
    print(f"Scored {len(frames)} reviewed frames. Report saved to {destination}")


def main():
    parser = argparse.ArgumentParser(description="Prepare raw tracking review frames or score completed human annotations.")
    commands = parser.add_subparsers(dest="command", required=True)
    preparer = commands.add_parser("prepare")
    preparer.add_argument("--video", type=Path, required=True)
    preparer.add_argument("--line-orientation", choices=("horizontal", "vertical"), required=True)
    preparer.add_argument("--line-position", type=float, required=True)
    comparer = commands.add_parser("compare")
    comparer.add_argument("--review", type=Path, required=True)
    comparer.add_argument("--run", type=Path, required=True)
    comparer.add_argument("--iou", type=float, default=0.50)
    comparer.add_argument("--time-tolerance", type=float, default=0.35)
    for command in (preparer, comparer):
        command.add_argument("--output-dir", type=Path, default=OUTPUT_DIR)
    args = parser.parse_args()
    try:
        (prepare if args.command == "prepare" else compare)(args)
    except (ImportError, OSError, ValueError, KeyError) as error:
        parser.exit(1, f"Tracking evaluation failed: {error}\n")


if __name__ == "__main__":
    main()
