# Vehicle tracking

YOLO26n finds cars, motorcycles, buses, and trucks in each processed frame. ByteTrack associates the boxes with confirmed tracks using estimated motion and box overlap. Short detection gaps can retain the same ID if ByteTrack matches the vehicle when it reappears. The next video starts with a new tracker. [Ultralytics tracking guide](https://docs.ultralytics.com/modes/track/)

1. `vehicle_detector.py` predicts boxes once per frame. The same detector settings feed detection-only and tracking runs.
2. `vehicle_tracker.py` passes those boxes, including empty detections, to Ultralytics ByteTrack using the bundled `bytetrack.yaml`. The adapter uses ByteTrack's input indices to attach IDs to original detector boxes.
3. `line_counter.py` maintains crossing state by ID and calculates unique counts. The counter also estimates movement along the axis perpendicular to the line.
4. `video_processor.py` writes the annotated video, preview, detection metrics, and tracking exports. The Express worker relays the result to the dashboard.

Unconfirmed and unassociated detections still contribute to visible counts. Confirmed tracks carry IDs and contribute to distinct-ID counts. The dashboard describes which frame each count applies to. The baseline per-frame and detection CSV schemas are shared between both modes.

| Output | Tracking data |
| --- | --- |
| `annotated.mp4` and `preview.jpg` | Boxes, class, confidence, confirmed IDs, observed direction and line placement |
| `tracks.csv` | Source frame index, source time, per-frame class and confidence, detector box, track ID and movement direction if observed |
| `crossings.csv` | Track ID, class at confirmation, direction, confirming source frame and estimated crossing time |
| `run.json` | Line settings, distinct IDs by class, distinct IDs that crossed, crossing totals by class and direction, 20 latest confirmed crossings, last-frame tracks and mean ByteTrack association time |

The default confidence of 0.25 preserves the existing detector cutoff but means detections below 0.25 cannot help ByteTrack recover tracks. A lower CLI confidence exposes detections to ByteTrack's low-score matching pass and changes visible-count coverage, so compare modes using the same threshold. The track buffer is measured in processed frames. Large frame intervals can disrupt association.

The installed Ultralytics adapter imports `lap` for association. Setup disables Ultralytics automatic installation and online access. A tracking request reports a dependency error when the tracker is unavailable, and the API continues to accept detection-only requests.
