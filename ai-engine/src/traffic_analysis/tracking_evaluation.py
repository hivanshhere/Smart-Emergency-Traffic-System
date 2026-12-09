from collections import Counter, defaultdict
from dataclasses import asdict, dataclass

from src.traffic_analysis.validation import intersection_over_union, scores


@dataclass(frozen=True)
class Observation:
    identity: str
    label: str
    box: tuple[float, float, float, float]


@dataclass(frozen=True)
class Event:
    identity: str
    direction: str
    frame_index: int
    timestamp_sec: float


def assign(weights, *, most_matches_first=True):
    """Find a one-to-one assignment over positive rewards, with unmatched rows allowed."""
    if not weights or not weights[0]:
        return []
    import lap
    import numpy as np

    rewards = np.asarray(weights, dtype=np.float64)
    eligible = rewards > 0
    # Frame IoU and event rewards are unit bounded. The bonus prioritizes cardinality.
    bonus = min(rewards.shape) + 1 if most_matches_first else 0
    costs = np.where(eligible, -rewards - bonus, 1.0)
    columns, _ = lap.lapjv(costs, extend_cost=True, cost_limit=0, return_cost=False)
    return [(i, int(j)) for i, j in enumerate(columns) if j >= 0 and eligible[i, j]]


def overlaps(expected, predicted, threshold):
    values = [[intersection_over_union(a.box, b.box) for b in predicted] for a in expected]
    return [[value if value >= threshold else 0 for value in row] for row in values]


def continuity(trajectories):
    switches, fragments = [], []
    eligible_pairs = continuous_pairs = 0
    for manual_id, samples in trajectories.items():
        last_match = last_match_frame = previous_frame = previous_block = previous_id = None
        ever_matched_in_visible_streak = after_visibility_gap = False
        for frame, block, pred_id in samples:
            if previous_frame is None or frame != previous_frame + 1:
                ever_matched_in_visible_streak = False
                after_visibility_gap = True
            else:
                eligible_pairs += 1
                continuous_pairs += pred_id is not None and pred_id == previous_id
            if previous_frame is None or block != previous_block:
                last_match = None
                after_visibility_gap = False
            if pred_id is not None:
                if last_match is not None and last_match != pred_id:
                    switches.append({
                        "manual_id": manual_id, "from_id": last_match, "to_id": pred_id,
                        "previous_match_frame": last_match_frame, "frame_index": frame,
                        "after_visibility_gap": after_visibility_gap,
                    })
                if ever_matched_in_visible_streak and previous_id is None:
                    fragments.append({"manual_id": manual_id, "frame_index": frame, "new_id": pred_id})
                ever_matched_in_visible_streak = True
                after_visibility_gap = False
                last_match, last_match_frame = pred_id, frame
            previous_frame, previous_block, previous_id = frame, block, pred_id
    return {
        "id_switch_count": len(switches), "id_switches": switches,
        "fragmentation_count": len(fragments), "fragmentations": fragments,
        "adjacent_visible_pairs": eligible_pairs, "adjacent_same_id_pairs": continuous_pairs,
        "adjacent_continuity": continuous_pairs / eligible_pairs if eligible_pairs else None,
    }


def score_trajectories(reviewed, truth, tracks, detections, threshold):
    support = Counter()
    candidates = defaultdict(set)
    evidence = defaultdict(list)
    timelines = defaultdict(list)
    duplicate_overlaps = []
    pred_classes = defaultdict(Counter)
    truth_classes = {}
    matched = detector_matches = class_errors = total_truth = total_tracks = total_detections = 0
    previous, block = -2, 0
    for frame in sorted(reviewed):
        if frame != previous + 1:
            block += 1
        previous = frame
        expected, predicted, detected = (data.get(frame, []) for data in (truth, tracks, detections))
        total_truth += len(expected)
        total_tracks += len(predicted)
        total_detections += len(detected)
        for row in predicted:
            pred_classes[row.identity][row.label] += 1
        for row in expected:
            truth_classes[row.identity] = row.label
        detector_matches += len(assign(overlaps(expected, detected, threshold)))
        weights = overlaps(expected, predicted, threshold)
        pairs = dict(assign(weights))
        used = set(pairs.values())
        matched += len(pairs)
        for i, manual in enumerate(expected):
            pred_id = None
            if i in pairs:
                actual = predicted[pairs[i]]
                pred_id = actual.identity
                support[manual.identity, pred_id] += 1
                candidates[manual.identity].add(pred_id)
                evidence[pred_id].append((frame, manual.identity))
                class_errors += manual.label != actual.label
            timelines[manual.identity].append((frame, block, pred_id))
        for j, actual in enumerate(predicted):
            if j in used:
                continue
            possible = [i for i, row in enumerate(weights) if row[j] > 0]
            if len(possible) == 1 and possible[0] in pairs:
                manual_id = expected[possible[0]].identity
                duplicate_overlaps.append({
                    "frame_index": frame, "manual_id": manual_id, "extra_track_id": actual.identity,
                    "iou": weights[possible[0]][j],
                })
                candidates[manual_id].add(actual.identity)
                evidence[actual.identity].append((frame, manual_id))

    manual_ids, predicted_ids = sorted(truth_classes), sorted(pred_classes)
    identity_pairs = assign([[support[m, p] for p in predicted_ids] for m in manual_ids], most_matches_first=False)
    consistent = sum(support[manual_ids[i], predicted_ids[j]] for i, j in identity_pairs)
    joins = defaultdict(set)
    for manual_id, pred_id in support:
        joins[pred_id].add(manual_id)
    by_class_truth = Counter(truth_classes.values())
    by_class_pred = Counter(votes.most_common(1)[0][0] for votes in pred_classes.values())
    classes = sorted(set(by_class_truth) | set(by_class_pred))
    return {
        "reviewed_frames": len(reviewed), "iou_threshold": threshold,
        "detector_observations": scores(detector_matches, total_detections - detector_matches, total_truth - detector_matches),
        "tracker_observations": scores(matched, total_tracks - matched, total_truth - matched),
        "matched_box_class_disagreements": class_errors,
        "incorrect_identity_associations": matched - consistent,
        "multi_identity_tracks": {p: sorted(ids) for p, ids in sorted(joins.items()) if len(ids) > 1},
        **continuity(timelines),
        "unique_ids": {
            "manual": len(manual_ids), "predicted": len(predicted_ids),
            "signed_error": len(predicted_ids) - len(manual_ids),
            "absolute_error": abs(len(predicted_ids) - len(manual_ids)),
            "by_class": {
                label: {"manual": by_class_truth[label], "predicted": by_class_pred[label],
                        "signed_error": by_class_pred[label] - by_class_truth[label]}
                for label in classes
            },
            "manual_ids_with_multiple_predicted_ids": {
                m: sorted(ids) for m, ids in sorted(candidates.items()) if len(ids) > 1
            },
            "overlapping_extra_track_observations": duplicate_overlaps,
        },
    }, evidence


def score_crossings(truth, predicted, evidence, fps, tolerance):
    identities = []
    for event in predicted:
        nearby = {
            manual_id for frame, manual_id in evidence.get(event.identity, ())
            if frame == event.frame_index or abs(frame / fps - event.timestamp_sec) <= tolerance
        }
        identities.append(next(iter(nearby)) if len(nearby) == 1 else None)

    def reward(manual, event, manual_id):
        error = abs(manual.timestamp_sec - event.timestamp_sec)
        if manual.identity == manual_id and manual.direction == event.direction and error <= tolerance:
            return 1 / (1 + error)
        return 0

    pairs = assign([[reward(m, p, i) for p, i in zip(predicted, identities, strict=True)] for m in truth])
    matched_truth = {i for i, _ in pairs}
    matched_predictions = {j for _, j in pairs}
    predicted_records = [
        {**asdict(event), "manual_id": manual_id}
        for event, manual_id in zip(predicted, identities, strict=True)
    ]
    known = Counter((manual_id, event.direction) for event, manual_id in zip(predicted, identities, strict=True)
                    if manual_id is not None)
    raw_pairs = Counter((event.identity, event.direction) for event in predicted)
    return {
        **scores(len(pairs), len(predicted) - len(pairs), len(truth) - len(pairs)),
        "time_tolerance_sec": tolerance,
        "matches": [{"manual": asdict(truth[i]), "predicted": predicted_records[j]} for i, j in pairs],
        "false_positives": [r for j, r in enumerate(predicted_records) if j not in matched_predictions],
        "false_negatives": [asdict(e) for i, e in enumerate(truth) if i not in matched_truth],
        "predictions_without_resolved_manual_identity": identities.count(None),
        "duplicate_track_direction_events": sum(count - 1 for count in raw_pairs.values()),
        "duplicate_physical_direction_events": sum(count - 1 for count in known.values()),
        "physical_duplicate_groups": [
            {"manual_id": i, "direction": d, "predicted_events": count}
            for (i, d), count in sorted(known.items()) if count > 1
        ],
    }
