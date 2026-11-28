import csv
from collections import Counter, defaultdict
from statistics import mean

from src.detection.vehicle_detector import VEHICLE_CLASSES


CLASSES = tuple(VEHICLE_CLASSES.values())
COUNT_COLUMNS = ("frame_index", "timestamp_sec", *CLASSES, "reviewer", "boxes_complete", "notes")
BOX_COLUMNS = ("frame_index", "class", "x1", "y1", "x2", "y2")


def csv_rows(path, required_columns):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if not set(required_columns) <= set(reader.fieldnames or ()):
            raise ValueError(f"{path.name} is missing required columns.")
        for row in reader:
            if None in row or any(row[key] is None for key in required_columns):
                raise ValueError(f"Malformed row {reader.line_num} in {path.name}.")
            yield row


def read_counts(path, selected_frames):
    truth = {}
    seen = set()
    for row in csv_rows(path, COUNT_COLUMNS):
        if not any(row[key].strip() for key in (*CLASSES, "frame_index")):
            continue
        frame = int(row["frame_index"])
        if frame not in selected_frames or frame in seen:
            raise ValueError(f"Frame {frame} was not selected or appears more than once.")
        seen.add(frame)
        box_flag = row["boxes_complete"].strip().lower()
        if box_flag not in ("", "yes", "no"):
            raise ValueError(f"Use yes or no for boxes_complete on frame {frame}.")
        values = [row[label].strip() for label in CLASSES]
        if not any(values) and box_flag != "yes":
            continue
        if not all(value.isdecimal() for value in values) or not row["reviewer"].strip():
            raise ValueError(f"Frame {frame} needs all four nonnegative counts and a reviewer.")
        truth[frame] = (dict(zip(CLASSES, map(int, values), strict=True)), box_flag == "yes")
    return truth


def in_region(box, roi):
    x1, y1, x2, y2 = box
    left, top, right, bottom = roi
    return left <= (x1 + x2) / 2 < right and top <= (y1 + y2) / 2 < bottom


def coordinates(row):
    return tuple(float(row[key]) for key in BOX_COLUMNS[2:])


def read_boxes(path, truth, roi, width, height):
    complete = {frame: counts for frame, (counts, boxes_complete) in truth.items() if boxes_complete}
    if complete and path is None:
        raise ValueError("Supply --boxes for frames marked boxes_complete=yes.")
    boxes = defaultdict(list)
    if path is not None:
        for row in csv_rows(path, BOX_COLUMNS):
            frame, label = int(row["frame_index"]), row["class"]
            box = coordinates(row)
            x1, y1, x2, y2 = box
            if frame not in complete or label not in CLASSES or not (
                0 <= x1 < x2 <= width and 0 <= y1 < y2 <= height and in_region(box, roi)
            ):
                raise ValueError(f"Invalid ground-truth box on frame {frame}. Check class, bounds and annotation scope.")
            boxes[frame].append((label, box))
    for frame, counts in complete.items():
        found = Counter(label for label, _ in boxes[frame])
        if any(found[label] != counts[label] for label in CLASSES):
            raise ValueError(f"Ground-truth box counts for frame {frame} do not match the manual counts.")
    return {frame: boxes[frame] for frame in complete}


def read_predictions(path, frames, roi):
    predictions = defaultdict(list)
    for row in csv_rows(path, (*BOX_COLUMNS, "confidence")):
        frame = int(row["frame_index"])
        if frame in frames:
            box = coordinates(row)
            if in_region(box, roi):
                predictions[frame].append((row["class"], float(row["confidence"]), box))
    return predictions


def intersection_over_union(first, second):
    x1, y1, x2, y2 = first
    left, top, right, bottom = second
    overlap = max(0, min(x2, right) - max(x1, left)) * max(0, min(y2, bottom) - max(y1, top))
    union = (x2 - x1) * (y2 - y1) + (right - left) * (bottom - top) - overlap
    return overlap / union if union > 0 else 0


def scores(tp, fp, fn):
    return {
        "tp": tp, "fp": fp, "fn": fn,
        "precision": tp / (tp + fp) if tp + fp else None,
        "recall": tp / (tp + fn) if tp + fn else None,
    }


def detection_scores(predictions, truth_boxes, threshold):
    if not truth_boxes:
        return None
    per_class = {}
    for label in CLASSES:
        tp = fp = fn = 0
        for frame, boxes in truth_boxes.items():
            expected = [box for actual_class, box in boxes if actual_class == label]
            predicted = sorted(
                ((confidence, box) for predicted_class, confidence, box in predictions.get(frame, ()) if predicted_class == label),
                key=lambda item: item[0], reverse=True,
            )
            for _, box in predicted:
                best_index, best_iou = max(
                    enumerate(intersection_over_union(box, target) for target in expected),
                    key=lambda candidate: candidate[1], default=(-1, 0),
                )
                if best_iou >= threshold:
                    tp += 1
                    expected.pop(best_index)
                else:
                    fp += 1
            fn += len(expected)
        per_class[label] = scores(tp, fp, fn)
    total = {key: sum(result[key] for result in per_class.values()) for key in ("tp", "fp", "fn")}
    return {
        "frames": len(truth_boxes), "iou": threshold, "overall": scores(**total), "per_class": per_class,
    }


def compare_counts(truth, predictions):
    comparisons = []
    for frame, (actual, _) in sorted(truth.items()):
        predicted = Counter(label for label, _, _ in predictions.get(frame, ()))
        comparisons.append({
            "frame_index": frame,
            "actual": actual,
            "predicted": {label: predicted[label] for label in CLASSES},
            "actual_total": sum(actual.values()),
            "predicted_total": predicted.total(),
            "absolute_error": abs(predicted.total() - sum(actual.values())),
            "per_class_error": {label: abs(predicted[label] - actual[label]) for label in CLASSES},
        })
    return {
        "frames_reviewed": len(comparisons),
        "mae": mean(row["absolute_error"] for row in comparisons) if len(comparisons) >= 2 else None,
        "per_class_mae": {
            label: mean(row["per_class_error"][label] for row in comparisons) for label in CLASSES
        } if len(comparisons) >= 2 else None,
        "comparisons": comparisons,
    }
