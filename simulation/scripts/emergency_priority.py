from dataclasses import dataclass
from enum import StrEnum
from pathlib import Path
from xml.etree import ElementTree as ET

from build_single_junction import JUNCTION, fixed_time_phases, junction_links


AMBULANCE = "ambulance_0"
AMBULANCE_TYPE = "ambulance"
NETWORK = Path(__file__).resolve().parents[1] / "networks" / "single_junction.net.xml"


class Stage(StrEnum):
    NORMAL = "NORMAL"
    REQUESTED = "REQUESTED"
    YELLOW_CLEARANCE = "YELLOW_CLEARANCE"
    ALL_RED_CLEARANCE = "ALL_RED_CLEARANCE"
    PRIORITY_GREEN = "PRIORITY_GREEN"
    RECOVERY_YELLOW = "RECOVERY_YELLOW"
    RECOVERY_ALL_RED = "RECOVERY_ALL_RED"
    RECOVERY_TO_NORMAL = "RECOVERY_TO_NORMAL"


class UnsafeTransition(ValueError):
    pass


@dataclass(frozen=True)
class PrioritySettings:
    approach_m: float = 100.0
    yellow_s: int = 3
    all_red_s: int = 5
    max_green_s: int = 40
    max_clearance_extension_s: int = 15

    def __post_init__(self):
        if not 0 < self.approach_m < float("inf") or self.yellow_s < 3 or self.all_red_s < 5:
            raise ValueError("Use a positive finite approach distance and at least 3 s yellow and 5 s all-red.")
        if self.max_green_s < 1 or self.max_clearance_extension_s < 0:
            raise ValueError("Maximum green must be positive and clearance extension must be nonnegative.")


@dataclass(frozen=True)
class AmbulanceObservation:
    vehicle_id: str
    road: str
    lane: str
    route: tuple[str, ...]
    route_index: int
    lane_position_m: float
    length_m: float
    position: tuple[float, float]
    heading_deg: float
    speed_m_s: float
    next_signal: tuple[str, int, float, str] | None


def observe_ambulance(vehicle, active_ids, inserted):
    """Read the predefined ID and type from SUMO. A future observation source can replace this adapter."""
    if AMBULANCE not in active_ids or inserted[AMBULANCE]["vehicle_type"] != AMBULANCE_TYPE:
        return None
    next_signal = vehicle.getNextTLS(AMBULANCE)
    return AmbulanceObservation(
        AMBULANCE, vehicle.getRoadID(AMBULANCE), vehicle.getLaneID(AMBULANCE),
        inserted[AMBULANCE]["route_edges"], vehicle.getRouteIndex(AMBULANCE),
        vehicle.getLanePosition(AMBULANCE), vehicle.getLength(AMBULANCE), vehicle.getPosition(AMBULANCE),
        vehicle.getAngle(AMBULANCE), vehicle.getSpeed(AMBULANCE), next_signal[0] if next_signal else None,
    )


@dataclass(frozen=True)
class Movement:
    link_index: int
    incoming_lane: str
    outgoing_lane: str
    incoming_edge: str
    outgoing_edge: str
    internal_lanes: tuple[str, ...]
    green_index: int


class SignalPlan:
    def __init__(self, lights, network=NETWORK):
        self.program = lights.getProgram(JUNCTION)
        programs = [logic for logic in lights.getAllProgramLogics(JUNCTION) if logic.programID == self.program]
        verified = fixed_time_phases(network)
        if len(programs) != 1 or [(p.duration, p.state, p.name) for p in programs[0].phases] != verified:
            raise UnsafeTransition("Active SUMO phases differ from the conflict-checked fixed-time network.")
        self.phases = programs[0].phases
        _, links = junction_links(network)
        network_links = [(l.getFromLane().getID(), l.getToLane().getID(), l.getViaLaneID()) for l in links]
        actual_links = tuple(tuple(group) for group in lights.getControlledLinks(JUNCTION))
        if actual_links != tuple((link,) for link in network_links):
            raise UnsafeTransition("SUMO controlled links differ from the generated network.")

        root = ET.parse(network).getroot()
        self.internal_edges = {edge.get("id") for edge in root.findall("edge") if edge.get("function") == "internal"}
        continuation = {
            (f"{c.get('from')}_{c.get('fromLane')}", c.get("to")): c.get("via")
            for c in root.findall("connection") if c.get("from") in self.internal_edges
        }
        self.movements = {}
        for index, (link, (incoming, outgoing, via)) in enumerate(zip(links, network_links, strict=True)):
            outgoing_edge = link.getTo().getID()
            chain = []
            while via:
                if via in chain:
                    raise UnsafeTransition("Internal lane chain is cyclic.")
                chain.append(via)
                via = continuation.get((via, outgoing_edge))
            green, = (i for i, phase in enumerate(self.phases) if phase.state[index] == "G")
            self.movements[index] = Movement(
                index, incoming, outgoing, link.getFrom().getID(), outgoing_edge, tuple(chain), green
            )

    def locate(self, observation, distance_m):
        if observation is None or observation.next_signal is None:
            return None
        signal, index, distance, _ = observation.next_signal
        if signal != JUNCTION or not 0 <= distance <= distance_m:
            return None
        movement = self.movements.get(index)
        if (movement is None or observation.lane != movement.incoming_lane or observation.route_index < 0
                or observation.road != movement.incoming_edge
                or tuple(observation.route[observation.route_index:observation.route_index + 2])
                != (movement.incoming_edge, movement.outgoing_edge)):
            raise UnsafeTransition("Approaching ambulance does not match a route- and lane-verified controlled link.")
        return movement


class EmergencyPriority:
    def __init__(self, lights, plan: SignalPlan, settings: PrioritySettings):
        self.lights, self.plan, self.settings = lights, plan, settings
        self.stage = Stage.NORMAL
        self.handled = set()
        self.events = []
        self.error = None
        self.movement = None
        self.request_s = self.green_s = self.entry_s = self.exit_s = None
        self.incoming_route_index = self.resume_index = self.held_index = self.deadline = None

    def log(self, now, event, **details):
        self.events.append({
            "time_s": now, "event": event, "controller_state": self.stage,
            "vehicle_id": AMBULANCE, "signal_id": JUNCTION, **details,
        })

    def actual_phase(self):
        phase = self.lights.getPhase(JUNCTION)
        state = self.lights.getRedYellowGreenState(JUNCTION)
        if (self.lights.getProgram(JUNCTION) != self.plan.program or not 0 <= phase < len(self.plan.phases)
                or self.plan.phases[phase].state != state):
            raise UnsafeTransition("Current signal state does not match the validated program.")
        return phase, state

    def transition(self, now, stage, target, seconds=None):
        previous, state = self.actual_phase()
        new_state = self.plan.phases[target].state
        if target != previous and new_state != state:
            if "G" in state:
                allowed = new_state == state.replace("G", "y")
            elif "y" in state:
                allowed = set(new_state) == {"r"}
            else:
                allowed = set(state) == {"r"} and "G" in new_state
            if not allowed:
                raise UnsafeTransition(f"Refused phase change {previous} → {target}.")
        if previous != target:
            self.lights.setPhase(JUNCTION, target)
        if seconds is not None:
            # Keep SUMO from automatically advancing before the next one-second controller decision.
            self.lights.setPhaseDuration(JUNCTION, seconds + 1)
        if self.actual_phase() != (target, new_state):
            raise UnsafeTransition("SUMO did not acknowledge the requested phase.")
        self.stage, self.held_index = stage, target
        self.deadline = now + seconds if seconds is not None else None
        self.log(now, "phase_applied", previous_phase=previous, phase_index=target, signal_state=new_state,
                 scheduled_hold_s=seconds)

    def request(self, now, observation, movement):
        index, state = self.actual_phase()
        self.handled.add(observation.vehicle_id)
        self.stage, self.movement = Stage.REQUESTED, movement
        self.request_s, self.incoming_route_index = now, observation.route_index
        base_green = (index // 3) * 3  # The network verifier checks each green/yellow/all-red triple.
        phase_count = len(self.plan.phases)
        self.resume_index = base_green if "G" in state and base_green != movement.green_index else (
            base_green + 3
        ) % phase_count
        self.log(
            now, "request_received", incoming_edge=movement.incoming_edge, incoming_lane=movement.incoming_lane,
            outgoing_edge=movement.outgoing_edge, link_index=movement.link_index, distance_m=observation.next_signal[2],
            x_m=observation.position[0], y_m=observation.position[1], heading_deg=observation.heading_deg,
        )
        if state[movement.link_index] == "G":
            self.grant(now)
        elif "G" in state or "y" in state:
            self.transition(now, Stage.YELLOW_CLEARANCE, base_green + 1, self.settings.yellow_s)
        else:
            self.transition(now, Stage.ALL_RED_CLEARANCE, base_green + 2, self.settings.all_red_s)

    def grant(self, now):
        self.transition(now, Stage.PRIORITY_GREEN, self.movement.green_index, self.settings.max_green_s)
        self.green_s = now
        self.log(now, "priority_green_activated", link_index=self.movement.link_index,
                 request_to_green_s=now - self.request_s)

    def track_passage(self, now, observation):
        if observation is None or self.exit_s is not None:
            return
        if self.entry_s is None and observation.lane in self.movement.internal_lanes:
            self.entry_s = now
            self.log(now, "junction_entry", lane=observation.lane, x_m=observation.position[0],
                     y_m=observation.position[1])
        if (self.entry_s is not None and observation.lane == self.movement.outgoing_lane
                and observation.road == self.movement.outgoing_edge
                and observation.route_index == self.incoming_route_index + 1
                and observation.lane_position_m >= observation.length_m):
            self.exit_s = now
            self.log(now, "junction_exit", lane=observation.lane, lane_position_m=observation.lane_position_m)

    def recover(self, now):
        if self.green_s is not None and self.resume_index == self.movement.green_index:
            self.resume_index = (self.resume_index + 3) % len(self.plan.phases)
        self.transition(now, Stage.RECOVERY_TO_NORMAL, self.resume_index)
        self.stage = Stage.NORMAL
        self.log(now, "fixed_cycle_resumed", phase_index=self.resume_index)

    def advance(self, now, observation, occupied):
        if self.stage == Stage.NORMAL:
            if observation is None or observation.vehicle_id in self.handled:
                return
            try:
                movement = self.plan.locate(observation, self.settings.approach_m)
            except UnsafeTransition as error:
                self.handled.add(observation.vehicle_id)
                self.log(now, "request_rejected", reason=str(error))
                self.error = str(error)
                return
            if movement is not None:
                self.request(now, observation, movement)
            return

        if self.actual_phase()[0] != self.held_index:
            raise UnsafeTransition("The held phase changed before the controller released it.")
        self.track_passage(now, observation)
        if self.stage == Stage.PRIORITY_GREEN:
            if self.exit_s is None and observation is not None and now < self.deadline:
                return
            event = "passage_confirmed" if self.exit_s is not None else (
                "priority_timeout" if now >= self.deadline else "ambulance_lost"
            )
            self.log(now, event)
            self.transition(now, Stage.RECOVERY_YELLOW, self.movement.green_index + 1, self.settings.yellow_s)
        elif now >= self.deadline:
            if self.stage in (Stage.YELLOW_CLEARANCE, Stage.RECOVERY_YELLOW):
                stage = Stage.ALL_RED_CLEARANCE if self.stage == Stage.YELLOW_CLEARANCE else Stage.RECOVERY_ALL_RED
                self.transition(now, stage, self.held_index + 1, self.settings.all_red_s)
            elif occupied:
                if now - self.deadline >= self.settings.max_clearance_extension_s:
                    raise UnsafeTransition("Junction stayed occupied beyond the all-red clearance limit.")
                self.lights.setPhaseDuration(JUNCTION, 2)
                self.log(now, "clearance_extended", occupied_vehicles=occupied)
            elif self.stage == Stage.RECOVERY_ALL_RED:
                self.recover(now)
            elif self.exit_s is None and self.plan.locate(observation, float("inf")) == self.movement:
                self.grant(now)
            else:
                self.log(now, "priority_cancelled", reason="Ambulance no longer matches the pending movement.")
                self.recover(now)

    def tick(self, now, observation, occupied):
        try:
            self.advance(now, observation, occupied)
        except UnsafeTransition as error:
            self.error = str(error)
            self.log(now, "safety_abort", reason=self.error)
