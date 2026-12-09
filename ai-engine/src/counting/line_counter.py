from collections import Counter, deque
from dataclasses import asdict, dataclass, field

from src.detection.vehicle_detector import VEHICLE_CLASSES
from src.tracking.vehicle_tracker import TrackedVehicle


@dataclass(frozen=True)
class CountingLine:
    orientation: str = "horizontal"
    position: float = 0.5
    deadband: float = 0.005

    def __post_init__(self):
        if self.orientation not in ("horizontal", "vertical"):
            raise ValueError("Line orientation must be horizontal or vertical.")
        if not 0 < self.position < 1:
            raise ValueError("Line position must be strictly between 0 and 1.")
        if not 0 <= self.deadband < self.position < 1 - self.deadband:
            raise ValueError("The counting line deadband must fit inside the frame.")

    @property
    def directions(self) -> tuple[str, str]:
        return ("up", "down") if self.orientation == "horizontal" else ("left", "right")

    def offset(self, vehicle: TrackedVehicle, width: int, height: int) -> float:
        x1, y1, x2, y2 = vehicle.detection.xyxy
        center = (y1 + y2) / (2 * height) if self.orientation == "horizontal" else (x1 + x2) / (2 * width)
        return center - self.position


@dataclass(frozen=True)
class Crossing:
    track_id: int
    vehicle_class: str
    direction: str
    frame_index: int
    timestamp_sec: float


@dataclass
class TrackState:
    classes: Counter = field(default_factory=Counter)
    crossed: set[str] = field(default_factory=set)
    stable_sample: tuple[float, float] | None = None
    last_step: int | None = None
    last_offset: float | None = None

    @property
    def vehicle_class(self) -> str:
        return self.classes.most_common(1)[0][0]


class LineCounter:
    def __init__(self, line: CountingLine, max_gap: int = 30):
        self.line = line
        self.max_gap = max_gap
        self.tracks: dict[int, TrackState] = {}
        self.recent_events: deque[Crossing] = deque(maxlen=20)
        self.crossing_counts = Counter(dict.fromkeys(line.directions, 0))
        self.crossing_class_counts = Counter(dict.fromkeys(VEHICLE_CLASSES.values(), 0))

    def observe(
        self, vehicle: TrackedVehicle, step: int, frame_index: int, timestamp: float, width: int, height: int
    ) -> tuple[str | None, Crossing | None]:
        state = self.tracks.get(vehicle.track_id)
        if state is None:
            state = self.tracks[vehicle.track_id] = TrackState()
        state.classes[vehicle.detection.label] += 1
        offset = self.line.offset(vehicle, width, height)
        direction = None
        if state.last_step is not None:
            if step - state.last_step - 1 > self.max_gap:
                state.stable_sample = None
            else:
                delta = offset - state.last_offset
                if abs(delta) > 0.001:
                    direction = self.line.directions[int(delta > 0)]
        state.last_step = step
        state.last_offset = offset

        if abs(offset) <= self.line.deadband:
            return direction, None
        previous = state.stable_sample
        state.stable_sample = offset, timestamp
        if previous is None or previous[0] * offset >= 0:
            return direction, None
        direction = self.line.directions[int(offset > 0)]
        if direction in state.crossed:
            return direction, None
        state.crossed.add(direction)
        previous_offset, previous_time = previous
        fraction = abs(previous_offset) / (abs(previous_offset) + abs(offset))
        crossing_time = previous_time + fraction * (timestamp - previous_time)
        event = Crossing(vehicle.track_id, state.vehicle_class, direction, frame_index, crossing_time)
        self.recent_events.append(event)
        self.crossing_counts[direction] += 1
        self.crossing_class_counts[event.vehicle_class] += 1
        return direction, event

    def summary(self) -> dict:
        unique = Counter(state.vehicle_class for state in self.tracks.values())
        return {
            "line": asdict(self.line),
            "unique_count": len(self.tracks),
            "unique_class_counts": {label: unique[label] for label in VEHICLE_CLASSES.values()},
            "unique_crossing_count": sum(bool(state.crossed) for state in self.tracks.values()),
            "crossing_count": self.crossing_counts.total(),
            "crossing_direction_counts": dict(self.crossing_counts),
            "crossing_class_counts": dict(self.crossing_class_counts),
            "recent_crossings": [asdict(event) for event in self.recent_events],
        }
