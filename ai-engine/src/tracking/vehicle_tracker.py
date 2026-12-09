from dataclasses import dataclass
from importlib import metadata

from src.detection.vehicle_detector import Detection, load_yolo_class


@dataclass(frozen=True)
class TrackedVehicle:
    track_id: int
    detection: Detection


class TrackingUnavailable(RuntimeError):
    pass


class VehicleTracker:
    """Associate YOLO detection indices with run-local ByteTrack IDs."""

    def __init__(self):
        try:
            from packaging.version import Version

            if Version(metadata.version("lap")) < Version("0.5.12"):
                raise TrackingUnavailable("ByteTrack requires lap >= 0.5.12 in the local Python environment.")
            load_yolo_class()  # Set offline mode before importing Ultralytics trackers.
            from ultralytics.trackers.byte_tracker import BYTETracker
            from ultralytics.utils import ROOT, IterableSimpleNamespace, YAML

            settings = IterableSimpleNamespace(**YAML.load(ROOT / "cfg" / "trackers" / "bytetrack.yaml"))
            self.tracker = BYTETracker(settings)
            self.max_gap = settings.track_buffer
        except metadata.PackageNotFoundError as error:
            raise TrackingUnavailable("ByteTrack requires lap >= 0.5.12 in the local Python environment.") from error
        except (ImportError, AttributeError, OSError) as error:
            raise TrackingUnavailable("The local Ultralytics ByteTrack runtime could not be loaded.") from error

    def update(self, boxes, detections: list[Detection]) -> list[TrackedVehicle]:
        if boxes is None:
            from numpy import empty
            from ultralytics.engine.results import Boxes

            boxes = Boxes(empty((0, 6), dtype="float32"), (0, 0))
        # Update even on empty frames so that ByteTrack can age lost tracks.
        rows = self.tracker.update(boxes.cpu().numpy())
        return [TrackedVehicle(int(row[4]), detections[int(row[-1])]) for row in rows]
