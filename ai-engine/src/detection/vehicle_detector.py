import os
from dataclasses import dataclass
from pathlib import Path


VEHICLE_CLASSES = {2: "car", 3: "motorcycle", 5: "bus", 7: "truck"}
RUNTIME_DIR = Path(__file__).resolve().parents[2] / "outputs" / ".runtime"


@dataclass(frozen=True)
class Detection:
    label: str
    confidence: float
    xyxy: tuple[float, float, float, float]


def load_yolo_class():
    os.environ["YOLO_AUTOINSTALL"] = "false"
    os.environ["YOLO_OFFLINE"] = "true"
    RUNTIME_DIR.mkdir(parents=True, exist_ok=True)
    os.environ.setdefault("YOLO_CONFIG_DIR", str(RUNTIME_DIR))
    os.environ.setdefault("MPLCONFIGDIR", str(RUNTIME_DIR))
    from ultralytics import YOLO

    return YOLO


class VehicleDetector:
    def __init__(self, weights: Path, confidence: float, image_size: int):
        if weights.suffix.lower() != ".pt" or not weights.is_file():
            raise ValueError(f"An existing local .pt weights file is required: {weights}")

        YOLO = load_yolo_class()
        self.model = YOLO(str(weights.resolve()), task="detect")
        if any(self.model.names.get(class_id) != name for class_id, name in VEHICLE_CLASSES.items()):
            raise ValueError("The model must provide the standard COCO vehicle class IDs.")
        self.confidence = confidence
        self.image_size = image_size

    def predict_boxes(self, frame):
        result = self.model.predict(
            source=frame,
            conf=self.confidence,
            imgsz=self.image_size,
            classes=list(VEHICLE_CLASSES),
            device="cpu",
            save=False,
            verbose=False,
        )[0]
        return result.boxes

    def detect(self, frame) -> list[Detection]:
        return detections_from_boxes(self.predict_boxes(frame))


def detections_from_boxes(boxes) -> list[Detection]:
    if boxes is None:
        return []
    return [
        Detection(VEHICLE_CLASSES[int(class_id)], confidence, tuple(coordinates))
        for class_id, confidence, coordinates in zip(
            boxes.cls.tolist(), boxes.conf.tolist(), boxes.xyxy.tolist(), strict=True
        )
    ]
