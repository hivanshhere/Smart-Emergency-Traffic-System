# Research plan

Prepared: 24 November 2026. Stage: **initial source screening and research preparation**. Internet available tha; selected official documentation aur paper landing pages/abstracts verify kiye gaye. Systematic literature review, full-paper evaluation, datasets inspection aur experiments abhi complete nahi hain.

## 1. Main research question

Kya uncertain visual observations aur bounded signal priority ke saath ek small simulated corridor emergency travel delay reduce kar sakta hai, while ordinary traffic delay aur recovery behavior measurable limits mein rahein?

Yeh proposed question hai; positive outcome assume nahi kar rahe. Detector quality, integration correctness aur controller effectiveness independently measure honge.

## 2. Seven research topics

| Topic | Questions to investigate | Search queries to reuse | Evidence to collect |
| --- | --- | --- | --- |
| YOLO-based vehicle detection | YOLOv8 small variants CPU par hamare camera angle, occlusion aur mixed traffic mein kaise perform karte hain? | "YOLOv8 vehicle detection fixed traffic camera occlusion"; "vehicle tracking ByteTrack traffic counting" | Dataset/split, vehicle taxonomy, precision/recall, mAP definition, hardware and latency |
| Emergency vehicle detection | Ambulance/fire/police appearance versus active emergency kaise distinguish hota hai? Indian scenes par transfer issues kya hain? | "emergency vehicle detection YOLOv8 ambulance fire truck police dataset"; "emergency vehicle flashing lights detection false positives" | Label definition, negatives, geography, lighting, event false alarms, license and data leakage risks |
| Intelligent traffic signals | Fixed-time, actuated, queue-based and max-pressure baselines mein assumptions kya hain? | "traffic signal control max pressure baseline queue spillback"; "PressLight traffic signal control" | State observability, phase constraints, demand, comparator strength and ordinary delay |
| Emergency green corridors | ETA-based preemption aur recovery ka benefit kab milta hai? | "emergency vehicle preemption coordinated corridor recovery"; "emergency green corridor traffic signal ETA" | Arrival assumptions, route availability, reservation timeout, emergency and cross-traffic delays |
| Traffic density estimation | Count, flow, queue, physical density aur image occupancy ko studies kaise define karti hain? | "traffic density estimation monocular camera homography vehicles per kilometer"; "vision traffic queue length estimation perspective" | Units, calibration, ROI length, annotation error, count/queue MAE and occlusion |
| SUMO simulation | Reproducible scenarios aur realistic emergency behavior kaise configure hote hain? | "SUMO TraCI emergency vehicle traffic light preemption evaluation"; "SUMO blue light device red traffic lights" | SUMO version, demand/routes, seeds, vehicle behavior flags, collision/teleport handling and output definitions |
| Multi-intersection coordination | Multiple emergency requests, downstream storage and fairness kaise manage hote hain? | "multiple emergency vehicles coordinated intersections priority conflict"; "traffic signal coordination spillback emergency preemption" | Network topology, communication latency, conflict arbitration, queue recovery and multi-request tests |

Initial verified sources and exact reading status: [references](references.md). Screening entries: [research matrix](research_matrix.md).

## 3. Search and collection procedure

1. Primary material prefer karein: publisher/conference pages, author repositories, arXiv, official SUMO/Ultralytics docs. Scholar/IEEE/ACM search discovery ke liye use ho sakte hain; cited claim original source se verify hoga.
2. Initial coverage 2018-2026 plus relevant earlier foundational papers. Publication date aur access date separate record karein. Preprint ko peer-reviewed result label nahi karna.
3. Each topic ke liye initially 2-3 relevant primary studies collect karne ka target rakhein; yeh completed count nahi hai. Scope evidence quality par expand hoga.
4. Deduplicate DOI, arXiv version and title se. Title variants record karein; ek study ko multiple sources ki tarah count nahi karna.
5. Abstract screening ke baad methods/results full text padhein. Page/section/table locator ke saath extraction karein. Paywall ya unread section ko pending mark karein.
6. Inclusion: relevant vehicle perception, emergency control, traffic estimation or coordinated simulation with inspectable method. Exclusion: unverifiable citations, duplicates, unrelated domains; marketing/demo claims alone quantitative evidence nahi hain.
7. Record limitations as author-reported or our inferred question. Missing detail in an abstract ko paper ki proven weakness nahi bolna.

Har search log entry mein date, engine/source, exact query, screened IDs, inclusion/exclusion reason and follow-up record karna. Day 1 mein reproducible bulk database export or exhaustive hit count collect nahi hua; counts fabricate nahi kiye gaye.

## 4. Day 1 search log

| Date | Search / source access | Outcome |
| --- | --- | --- |
| 2026-11-24 | Official Ultralytics YOLOv8, tracking and COCO pages/configuration | D01-D03 checked for capability and class boundary |
| 2026-11-24 | "site:arxiv.org emergency vehicle traffic signal preemption green corridor" | R02 selected for abstract screening; other search hits not treated as reviewed evidence |
| 2026-11-24 | "emergency vehicle" "detection" YOLO site:arxiv.org | R05 selected; metadata/abstract checked, no data downloaded |
| 2026-11-24 | "PressLight" "2019" traffic signal | R03 conference abstract and author repository checked |
| 2026-11-24 | Direct arXiv ByteTrack page; SUMO publications and technical docs | R01 abstract, R04 bibliographic entry and D04-D06 docs checked |

## 5. Dataset audit before any download/training

- Record source owner, URL, license, size, classes, annotation format, camera placement, weather/day-night mix and geographic coverage.
- Check normal vans, buses, decorative lights, parked emergency vehicles and no-emergency clips as hard negatives.
- Separate appearance class from active-response label; unknown state remains unknown.
- Split by source video/camera/location/session where possible; adjacent frames from one clip must not leak across train/validation/test.
- Keep test set untouched during threshold selection. Small class counts and uncertainty report karna.
- Permission before large download or training. Day 1 mein datasets/models download nahi hue.

## 6. Planned experiments

| Experiment | Comparison | Required outcome records |
| --- | --- | --- |
| E1: Video perception | YOLOv8 baseline vs approved custom emergency model later | Per-class detection metrics, event recall, false alerts/video-hour, CPU latency and failure examples |
| E2: Lane estimates | Vision count/queue estimates vs manual annotations | MAE, bias, missing-frame rate, calibrated/uncalibrated status |
| E3: Single junction | Fixed-time; queue-adaptive without emergency priority; local emergency preemption | Emergency trip/wait time, ordinary delay, queue, throughput, signal transitions |
| E4: Small corridor | Local preemption vs coordinated priority with same underlying normal controller | Emergency journey time, downstream blockage, cross-traffic delay and recovery time |
| E5: Robustness | Perfect observations vs injected missed/false/delayed inputs; temporal confirmation on/off | Trade-off between missed emergencies, false activations, delay and failures |

Simulation observations can be oracle state or controlled noisy state. Neither is measured real-video AI performance. Video replay is integration evidence and cannot prove that recorded vehicles respond to our signals.

## 7. Fair comparison and metrics

Freeze network, routes, demand, emergency departure, vehicle behavior, warm-up and evaluation horizon within each comparison. Start with light/medium/heavy demand, one/two conflicting emergencies, blocked exit, night/occlusion video cases, stale input and process failures. Same route departure schedule and seed go into paired policy runs.

Provisional plan: at least five seeds per selected simulation scenario, then inspect variability and extend if needed. Seed count is a planning choice, not a guarantee of statistical adequacy. Report per-seed outcomes and mean/median, spread and confidence intervals where justified. Keep policy tuning scenarios separate from evaluation scenarios.

Metrics definitions must be frozen before final comparisons:

- Emergency travel time: simulated arrival minus departure; also report waiting time separately.
- Ordinary traffic: mean/p95 delay relative to a documented reference, throughput and maximum waiting/queue.
- Queue: speed threshold, region and time basis declared; distinguish count in vehicles from length in metres.
- Recovery: time until declared queue/phase recovery criterion is satisfied.
- Safety diagnostics: invalid phase transitions, collisions, teleports, non-arrivals and timeout counts.
- Perception: class-wise precision/recall, mAP IoU definition, event false alerts per hour, count MAE and tracking identity errors.
- Runtime: model-only inference and capture-to-decision latency separately, p50/p95 and processed FPS on recorded hardware.

Do not silently drop vehicles still in the network at run end. Log unfinished trips and simulation failures; their exclusion can make a bad controller look artificially fast. Percentage improvement formula only apply when comparable nonzero baseline exists: 100 * (baseline - proposed) / baseline. No result values exist yet.

## 8. Research completion gate

Before claiming a research gap: full-text comparison of closest prior studies, evidence locations for each limitation, credible baseline choices and a scoped testable hypothesis. Before implementing: architecture review. Before setup/download/training: explicit permission. Current next activity is reviewing this foundation, not running experiments.
