from dataclasses import dataclass


@dataclass(frozen=True)
class DensityThresholds:
    low_max: int = 5
    medium_max: int = 15

    def __post_init__(self):
        if not 0 <= self.low_max < self.medium_max:
            raise ValueError("Density thresholds must satisfy 0 <= low max < medium max.")

    def classify(self, visible_count: int) -> str:
        if visible_count < 0:
            raise ValueError("Visible vehicle count cannot be negative.")
        if visible_count <= self.low_max:
            return "low"
        if visible_count <= self.medium_max:
            return "medium"
        return "high"
