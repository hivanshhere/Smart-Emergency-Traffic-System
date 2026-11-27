# System architecture

Initial design drafted on 24 November 2026. Local prototype update on 27 November 2026. Neeche current data flow aur future architecture dono documented hain. Performance targets aur calibrated thresholds pilot measurements ke baad decide honge.

## Current local prototype

```mermaid
flowchart LR
    V[Local traffic video] --> P[Python CLI with OpenCV and YOLO26n]
    W[Local YOLO26n weights] --> P
    P --> O[Annotated MP4 and CSV reports]
    R[React dashboard] -->|API requests via Vite proxy| B[Local Express API]
    B -->|Health and empty traffic state| R
```

CLI har frame ka visible count aur count-based density proxy export karta hai. Tracking aur counting line future modules hain. Dashboard aur Express local status exchange karte hain. AI outputs abhi disk par save hote hain. Export import, Atlas, SUMO aur signal control future stages mein aayenge. [Module design](module_design.md).

## Planned architecture

Sections 1–12 document the intended system after the local prototype. Worker, tracking, calibration and control details in these sections are proposals for later evaluation.

## 1. System boundary and responsibilities

Hum pehle academic simulation prototype banayenge. Perception video ko observations mein convert karega; controller observations se signal decisions lega; SUMO decisions ka traffic effect simulate karega. Dashboard results explain karega. Real road signal hardware control is scope mein nahi hai.

| Module | Owns | Why this boundary helps |
| --- | --- | --- |
| frontend | React/Vite JavaScript views, filters, alerts, run controls | UI traffic algorithm se independent rahegi |
| backend | Express API, Python worker lifecycle, event validation, Mongoose persistence | Browser ko Python process aur database credentials se direct access nahi chahiye |
| ai-engine | OpenCV video input, YOLO26n baseline, tracking, ROI metrics, emergency evidence | AI experiments controller ko rewrite kiye bina compare ho sakenge |
| simulation | Python policy, corridor scheduler, sole TraCI client, scenario runner, metrics | Ek simulation owner signal updates aur clock ko consistent rakhega |
| docs | Decisions, research evidence, experiment protocol | Assumptions aur measured facts distinguish honge |

AI ka initial role perception hai. Signal policy pehle explainable rules par based hogi. Reinforcement learning research comparison ho sakta hai, mandatory implementation requirement nahi.

## 2. Simple architecture diagram

```mermaid
flowchart TD
    V[Approved video file or future camera] --> A[Python AI engine: OpenCV and YOLO26n]
    A --> T[Tracking, ROI metrics, emergency evidence]
    T -->|JSONL observations| B[Node.js and Express backend]
    B <-->|JSONL control and telemetry| C[Python simulation controller and corridor policy]
    C <-->|TraCI| S[SUMO traffic and signals]
    B <-->|Mongoose| D[(MongoDB Atlas)]
    B -->|REST polling results| R[React and Vite dashboard]
    R -->|Run and operator requests| B
    S -.->|State input only in simulation mode| C
```

Standalone source: [system_architecture.mmd](system_architecture.mmd). Diagram logical flow hai; all modes ek saath activate nahi honge.

## 3. Video entry and perception pipeline

1. Pehla input user-approved short local traffic video hoga. Future camera/RTSP support separate milestone hai.
2. Har source ko cameraId, approach mapping, frame rate, dimensions aur source-time metadata denge. File paths operator-controlled approved input area se resolve honge.
3. OpenCV frames decode karega. AI worker source timestamp preserve karke frames YOLO26n ko dega. Model worker start par ek baar load hoga.
4. Detector class, confidence aur bounding box return karega. Initial baseline `yolo26n.pt` hai. Future variants measured accuracy aur latency ke basis par compare honge. [Model selection](../decisions/model_selection.md).
5. Track association consecutive frames mein IDs maintain karega. Proposed first tracker ByteTrack hai, explicitly configured; library default par depend nahi karenge. Occlusion aur ID switches log honge. Tracking capability reference: [Ultralytics track documentation](https://docs.ultralytics.com/modes/track/).
6. Har camera ke manually reviewed lane/approach polygons, stop line aur counting line honge. Box ka bottom-center point ROI membership ke liye starting heuristic hoga; occlusion/perspective errors evaluate karenge.
7. Frame-level detections se timestamped summaries niklenge. Raw frames har event ke saath Node/database ko stream nahi honge. First dashboard counts aur alerts dikhayega; annotated preview later separate feature hai.

Track ID sirf camera/session ke andar meaningful hai. Same vehicle ko alag cameras par same identity assume nahi karenge. Multi-camera re-identification aur route association future research questions hain.

## 4. Traffic count, density, occupancy and queue

In terms ko mix nahi karna:

| Quantity | Proposed definition | Unit / limitation |
| --- | --- | --- |
| Instantaneous count N(t) | Timestamp t par ROI mein observed unique active tracks | Vehicles; same track ko frame ke andar once count karein |
| Flow q | Defined interval mein counting line cross karne wale unique tracks / interval | Vehicles/second or vehicles/hour; crossing direction record karein |
| Physical density k | N(t) / total observed lane length in km | Vehicles per lane-km; calibrated lengths required |
| Image coverage proxy | Area of union of vehicle boxes clipped to ROI / ROI pixel area | Dimensionless; overlap union avoids double area; actual road occupancy nahi |
| Queue count | Defined stop-line zone mein speed threshold se neeche dwell-time threshold tak observed tracks | Vehicles; thresholds and speed calibration documented honge |

Example: do lanes, each 100 m observed, total lane length 0.2 lane-km. Agar 12 vehicles visible hain, density estimate 12/0.2 = 60 vehicles/lane-km. Yeh explanatory example hai, measured result nahi.

Pixel displacement se m/s nikalne ke liye road-plane calibration/homography aur timestamps chahiye. Calibration absent ho toh count, pixel-motion queue proxy aur image coverage label use karenge; physical density/speed claim nahi karenge. Cross-camera raw pixel coverage compare nahi karna.

Only currently observed tracks instantaneous count mein count honge. Short missing-track estimates agar later add karein toh separate estimated count aur uncertainty flag denge. No frame received means missing/stale data, zero traffic nahi. Rolling smoothing source-time windows par hogi; low/medium/high bins validation data se select honge, arbitrary universal thresholds nahi.

## 5. Emergency vehicle identification

Vehicle type aur active emergency request different concepts hain. Ambulance parked ho sakti hai; police vehicle normal duty par ho sakta hai. Appearance alone active response authority establish nahi karti.

COCO class list includes general car/bus/truck categories but no separate ambulance, fire-engine or police-vehicle classes. Generic pretrained model ko ambulance detector label nahi denge. Source: [official COCO configuration](https://raw.githubusercontent.com/ultralytics/ultralytics/main/ultralytics/cfg/datasets/coco.yaml).

Proposed stages:

1. General vehicle detection baseline validate karein.
2. Emergency dataset availability, license, class definitions aur annotation quality audit karein. Ambulance/fire/police plus normal lookalikes and empty/negative scenes include honge.
3. Approved later work mein suitable model par custom emergency labels train/evaluate karein. Multi-frame evidence se one-frame false alerts reduce karne ka experiment hoga.
4. Per-track evidence state: unknown -> candidate -> confirmed -> cleared/expired. Confidence thresholds, minimum observed duration and expiry validation se tune honge; detection confidence calibrated probability assume nahi hogi.
5. Prototype mein confirmed appearance ke saath explicit simulated active-response flag ya operator confirmation priority trigger karega. Manual/synthetic confirmation ko dashboard aur results mein label karenge; yeh AI detection success nahi hai.

Light-color heuristic alone sufficient nahi. Siren audio, GPS aur authenticated dispatch integration future options hain; current approved stack/scope mein add nahi kiye gaye.

## 6. Priority decision and signal state machine

Python simulation controller policy ka single owner hoga. Node observation forward karega; browser direct phase command nahi bhejega. Har junction ke conflict map, permitted phases, yellow interval, all-red clearance, minimum green aur maximum emergency hold reviewed scenario configuration ka part honge.

Conceptual lifecycle:

```text
NORMAL -> REQUEST_VALIDATED -> CLEARANCE -> EMERGENCY_GREEN
       -> PASSAGE_CONFIRMED_OR_TIMEOUT -> RECOVERY -> NORMAL
```

Already compatible green ho toh reviewed rules ke under extension possible hai. Conflicting phase ko green se direct opposing green par switch nahi karenge. Controller required yellow/all-red sequence complete karega. Exact timing engineering assumptions hain; SUMO default programs ko automatically sufficient nahi maanenge. SUMO program/phase concepts: [Traffic Lights documentation](https://sumo.dlr.de/docs/Simulation/Traffic_Lights.html).

Decision inputs: event freshness, candidate confirmation, inbound lane/movement, route, estimated arrival, downstream queue/storage aur pending requests. Stale, duplicate, unknown-route or invalid-mapping requests reject/defer karke reason log honge.

Multiple requests ke liye proposed deterministic ordering: explicit scenario urgency if supplied, then earliest arrival, then oldest pending request, then stable event ID. Vehicle type se medical severity invent nahi karenge. Starvation prevent karne ke liye bounded holds, queue aging aur recovery service intervals define/test honge. Safety phase constraints always take precedence over priority rank.

Emergency passage observation or expiry request release karega. Lost vehicle indefinite green cause nahi karega. Every decision records inputs, reason, planned transition, actual transition, timeout/cancel reason and policy version.

## 7. Green corridor and multi-intersection coordination

Initial progression: one junction -> two/three connected junctions -> larger network only after validation. Pehla corridor route scenario mein explicitly supplied hoga. Local visual track se destination infer nahi karenge.

Scheduler ordered route ke upcoming junctions ke liye ETA windows estimate karega. Travel speed, queue discharge time aur clearance time include honge; simple ETA = remaining distance / speed sirf unobstructed starting approximation hai. Stopped vehicle, uncertain speed or blocked downstream link ke liye ETA unknown/deferred ho sakta hai.

All signals ko simultaneously green nahi dena. Each junction ko predicted arrival se pehle suitable clearance/queue preparation window milegi. Route change, passage, lost confirmation aur maximum reservation age par downstream reservations cancel/update honge. Normal queues ko recovery service milegi. Controllers cannot promise a clear corridor when downstream storage is exhausted.

## 8. SUMO and TraCI: simulation ownership and scientific validity

SUMO roads, vehicles aur signals simulate karega. Python TraCI client state read, phase changes and simulation steps manage karega through its documented client/server interface: [TraCI documentation](https://sumo.dlr.de/docs/TraCI/index.html).

Per run exactly one controller owns simulationStep and traffic-light writes. Har step: read state -> update inputs -> evaluate policy -> schedule permitted transition -> record actual state -> advance. Node workers ya dashboard independently SUMO time advance nahi karenge. Polling/display frequency simulation timestep se separate rahegi.

Three explicit modes:

| Mode | Input and feedback | Valid claim |
| --- | --- | --- |
| Video evaluation | Real prerecorded video -> AI -> manual-label comparison | Detection/tracking/count/latency quality on that video |
| Closed-loop simulation | SUMO state -> policy -> SUMO signals -> changed traffic state | Control-policy effect under declared simulator assumptions; AI accuracy claim nahi |
| Integration replay | Timestamped video events mapped to declared simulated approaches/vehicle IDs | Pipeline integration demonstration; recorded video cannot react to signal changes |

Fully camera-based closed-loop simulation would require a validated visual observation generator/digital twin. Day 1 mein such system available nahi hai. Arbitrary CCTV frames ko SUMO vehicles ka exact real-time state nahi maanenge.

Replay needs camera-to-approach mapping, explicit scenario association, playback speed and source-to-simulation time offset. Unmatched video track cannot silently become a known SUMO route. Simulation time in seconds, source video time in seconds, and wall-clock UTC timestamps separate fields honge. Offline runs may be faster/slower than wall clock.

SUMO emergency blue-light settings can change red-light and yielding behavior; compare policies with identical vehicle behavior settings. Prefer signal-obeying baseline first; blue-light behavior, if later enabled, becomes a separate declared experiment factor. See [SUMO emergency behavior](https://sumo.dlr.de/docs/Simulation/Emergency.html). Otherwise apparent benefit signal controller ke bajay behavior setting se aa sakta hai.

## 9. Node.js to Python communication

First local prototype ke liye proposed interface: Node child_process.spawn with explicit executable/argument arrays and shell disabled; long-lived AI and simulation workers; newline-delimited JSON (JSONL) over stdin/stdout. Yeh extra Python web framework introduce kiye bina preferred stack use karta hai. Node supports asynchronous spawned processes and standard I/O pipes: [Node 24 child-process documentation](https://nodejs.org/docs/latest-v24.x/api/child_process.html).

AI stdout observations -> Node validator -> simulation worker stdin. Simulation telemetry -> Node -> dashboard/storage. Diagnostics stderr par jayenge. Python unbuffered/explicit flush mode use karega. Chunk boundaries message boundaries nahi hote: parser complete newline-delimited records assemble karega.

| Message kind | Minimum proposed fields |
| --- | --- |
| Common envelope | schemaVersion, type, runId, eventId, sourceId, sequence, wallTimeUtc, sourceTimeSec or simTimeSec |
| Observation | cameraId, approachId, observedCount, densityMethod, optional densityValue/unit, emergency evidence, quality flags |
| Emergency request | requestId, vehicle/session identity, confirmationSource, movement, route reference, freshness deadline |
| Command | commandId, requested action, target run, effective simulation time, expiry |
| Acknowledgment/decision | commandId/requestId, accepted/rejected/applied/failed, reason, actual simTimeSec and phase |
| Health | worker state, heartbeat, backlog size, last successful observation/step |

Missing quantities null/unknown honge, misleading zero nahi. Units and time domain mandatory honge. Deduplication (runId,eventId), monotonic sequence checks, schema/range validation and stale-event rules define honge. Accepted command ka matlab applied phase nahi: dashboard applied acknowledgment show karega.

Queues bounded hongi. Superseded noncritical observation summaries coalesce ho sakti hain, with dropped-count metric. Emergency commands silently drop nahi honge; full queue par explicit rejection/fault state. Worker restart new session identity create karega; old commands automatically replay nahi honge.

Future independent-host scaling ke liye HTTP/message transport consider kar sakte hain, but new frameworks/brokers user discussion ke bina add nahi honge.

## 10. MongoDB and backend APIs

Atlas cloud database hoga; Node/Mongoose sole database writer. [Atlas documentation](https://www.mongodb.com/docs/atlas/) service context deta hai; [Mongoose schemas](https://mongoosejs.com/docs/guide.html) document structure define karte hain. Collections below project design proposals hain:

| Collection | Proposed information |
| --- | --- |
| runs | Mode, seed, scenario/config hashes, model/policy versions, start/end/status, environment versions |
| trafficSummaries | runId, approach, time domain/time, count/queue/density with units and quality |
| emergencyEvents | Evidence, confirmation source, request state, route and expiry |
| signalDecisions | Requested/actual phase, reason, transition timings and acknowledgment |
| runMetrics | Emergency travel time, ordinary delay, throughput, queue and failure metrics |
| configurations | Versioned camera mappings, phase programs and reviewed experiment parameters |

Plan unique run/event identifiers and indexes for runId + time/approach queries. Persistence frequency and retention approve before collecting data. Raw video local approved storage mein rahega; database mein provenance/reference only. URI/secrets server environment mein; React bundle, logs or research files mein nahi.

Planned Express REST endpoints run creation/status, observations, events and results expose karenge. Current REST routes health aur empty traffic state serve karte hain. Data ingestion ke baad React polling par evaluate karenge. Database schemas aur SSE/WebSocket future options hain.

## 11. Dashboard behavior and failures

React views: approach counts with method/unit, emergency evidence status, applied signal phase, corridor reservations, run mode/time, worker freshness and baseline comparisons. Operator controls validated run requests denge. Unknown/stale state visually explicit hoga; requested green ko actual green nahi dikhayenge.

| Failure | Proposed response |
| --- | --- |
| Video ends/disconnects | Mark input ended/stale; expire requests; no fabricated zero counts |
| AI crashes | Backend shows degraded state; controller times out priority and performs reviewed recovery |
| Node disconnects | Controller heartbeat timeout clears pending requests through valid transitions; completes or stops run according to run policy |
| TraCI/controller failure | Mark run invalid/failed and stop simulation; do not claim autonomous recovery by a crashed controller |
| Atlas outage | Bounded buffering with explicit persistence error; stop run if complete evidence cannot be preserved |
| Malformed/out-of-order event | Reject/quarantine, log reason, do not update signal state |
| Dashboard disconnects | Worker simulation remains governed by controller; reconnect fetches fresh snapshot |

Prototype traffic safety claims remain simulator-scoped. Recovery rules need tests; writing them in a document does not implement a guarantee.

## 12. Validation gates and open decisions

Future tests after each major feature:

- Perception: manual boxes/counts, emergency event recall/precision, false alerts per video-hour, track ID switches, p50/p95 latency; no arbitrary FPS promise.
- Metrics: known ROI crossings, missed frames, boundary crossings, overlap and camera restart cases.
- Interface: partial JSON chunks, duplicates, stale clocks, worker exit, backpressure and command acknowledgments.
- Signals: allowed phase sequences, conflicting requests, passage/timeout, stale input, downstream blockage and recovery.
- Evaluation: identical demand/route/seed across baseline policies, multiple seeds, all failures/non-arrivals included, no mixing video and oracle simulation performance.

Next validation gate mein approved setup, first video source aur CPU benchmark results chahiye. Future modules ke liye JSONL worker design, emergency class definitions, SUMO network/route, density calibration aur phase timings review honge. Accuracy targets aur timing thresholds pilot evidence aur supervisor review se decide honge.
