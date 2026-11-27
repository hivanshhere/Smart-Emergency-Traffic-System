from collections import Counter
from collections.abc import Iterable

from src.detection.vehicle_detector import Detection, VEHICLE_CLASSES


def count_visible_vehicles(detections: Iterable[Detection]) -> dict[str, int]:
    """Count detections in one frame, grouped by vehicle class."""
    counts = Counter(detection.label for detection in detections)
    return {label: counts[label] for label in VEHICLE_CLASSES.values()}
