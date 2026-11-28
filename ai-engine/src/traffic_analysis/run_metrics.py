from collections import Counter
from os import cpu_count

from src.detection.vehicle_detector import VEHICLE_CLASSES


class RunMetrics:
    def __init__(self):
        self.class_counts = Counter(dict.fromkeys(VEHICLE_CLASSES.values(), 0))
        self.visible_counts = Counter()
        self.density_counts = Counter(low=0, medium=0, high=0)
        self.confidence_bins = [0, 0, 0, 0]
        self.confidence_total = 0.0
        self.confidence_min = None
        self.confidence_max = None

    def record(self, detections, counts, visible_count, density):
        self.class_counts.update(counts)
        self.visible_counts[visible_count] += 1
        self.density_counts[density] += 1
        for detection in detections:
            confidence = detection.confidence
            self.confidence_bins[min(3, int(confidence * 4))] += 1
            self.confidence_total += confidence
            self.confidence_min = confidence if self.confidence_min is None else min(self.confidence_min, confidence)
            self.confidence_max = confidence if self.confidence_max is None else max(self.confidence_max, confidence)

    def summarize(self, frames_processed, elapsed, cpu_seconds, setup_seconds):
        total = self.class_counts.total()
        logical_cpus = cpu_count()
        return {
            "performance": {
                "elapsed_sec": elapsed,
                "processing_fps": frames_processed / elapsed,
                "mean_frame_ms": 1000 * elapsed / frames_processed,
                "model_setup_sec": setup_seconds,
                "cpu_seconds": cpu_seconds,
                "logical_cpus": logical_cpus,
                "process_cpu_percent_of_host": 100 * cpu_seconds / (elapsed * logical_cpus) if logical_cpus else None,
            },
            "detections": {
                "total": total,
                "class_counts": dict(self.class_counts),
                "confidence": {
                    "min": self.confidence_min,
                    "mean": self.confidence_total / total if total else None,
                    "max": self.confidence_max,
                    "bins": dict(zip(
                        ("0–<0.25", "0.25–<0.50", "0.50–<0.75", "0.75–1.00"),
                        self.confidence_bins,
                        strict=True,
                    )),
                },
            },
            "visible_count_histogram": dict(sorted(self.visible_counts.items())),
            "density_frame_counts": dict(self.density_counts),
        }
