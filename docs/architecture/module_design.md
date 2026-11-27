# Local prototype module design

## AI engine

| File | Responsibility |
| --- | --- |
| `ai-engine/main.py` | CLI arguments, validation, exit status and output path |
| `ai-engine/src/detection/vehicle_detector.py` | Load a local COCO `.pt` file once and return vehicle labels, confidence and boxes |
| `ai-engine/src/detection/video_processor.py` | Decode local video, call inference, annotate frames and write reports |
| `ai-engine/src/counting/vehicle_counter.py` | Return frame-level counts for car, motorcycle, bus and truck |
| `ai-engine/src/traffic_analysis/traffic_density.py` | Classify a visible count with configurable inclusive cutoffs |

CLI local input aur model file verify karta hai. OpenCV input stream unreadable ho ya valid FPS available na ho toh run error deta hai. Frame processing sequential hai. Each run ke liye separate directory banti hai, so reruns aur parallel runs earlier outputs overwrite nahi karte.

### Run outputs

| File | Format |
| --- | --- |
| `annotated.mp4` | Output at reported source FPS with boxes, confidence labels and frame summary. Video uses OpenCV's `mp4v` writer. Source audio is omitted. |
| `frames.csv` | `frame_index,timestamp_sec,visible_count,car,motorcycle,bus,truck,density`. One row per processed frame, including zero detections. |
| `detections.csv` | `frame_index,timestamp_sec,class,confidence,x1,y1,x2,y2`. One row per detected vehicle box. Coordinates refer to input-frame pixels. |
| `run.json` | Input and weights filenames, reported FPS, frame count, inference settings and density cutoffs. Written after processing and closing outputs. |

`frame_index` zero se start hota hai. `timestamp_sec` frame index divided by reported FPS hai, so variable-frame-rate clips mein yeh approximate hai. First frame ke baad OpenCV unsuccessful read ko end of stream maanta hai. A failed run can leave partial files. Use a readable `run.json` to identify outputs from a completed processing loop.

### Count and density semantics

Visible count is the number of returned boxes in one frame for the supported classes. Frame totals summed across a clip count repeated appearances. Unique line-crossing counts will need tracked identities, a counting line and crossing direction.

`--low-max` and `--medium-max` set inclusive cutoffs with `0 <= low_max < medium_max`. With defaults, `0–5` is low, `6–15` is medium and `16+` is high. These bins are prototype settings for a full frame. Camera view and detection quality affect them. Physical density in vehicles per lane-km needs calibrated lane lengths.

## Backend and frontend

`backend/src/app.js` creates the Express app. `backend/src/server.js` reads the port and starts a loopback listener. The traffic router delegates to its controller and snapshot service. Mongoose models and the Atlas connection are planned for a later stage.

| Request | Response |
| --- | --- |
| `GET /api/health` | `200` with `{ "status": "ok" }` |
| `GET /api/traffic/latest` | `200` with `{ "status": "awaiting_data", "source": null, "observation": null }` |
| Unknown route | `404` with `{ "error": "Route not found" }` |

The React dashboard requests both endpoints through the Vite proxy. It shows API health and an explicit empty or unavailable observation state. Local AI exports are available for offline review. Dashboard import and Recharts plots will follow once there is a real observation source.

## Validation boundaries

Python unit tests exercise path validation, error handling, CSV formatting, count and density rules, and the export loop with mocks. An approved video and trusted YOLO26n weights are required to check actual inference and encode/decode behavior. Backend tests exercise both API routes once Express is available. See the root README for commands.
