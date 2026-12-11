# Stage 1 · Ambulance dataset readiness assessment

- **Project:** AI-Based Smart Emergency Traffic Control System for Smart Cities
- **Assessment date:** 11 December 2026 IST
- **Workspace and branch:** `D:\Traffic-Control- System`, `codex/daily-development`, starting commit `27e2013`

## 1. Executive summary

**Outcome B · Existing data is partially useful, but additional labelled ambulance data is needed.** The workspace contains 13 original or excerpted MP4 files and one local YOLO26n checkpoint. Sampled frames confirm usable candidate material for future annotation, including visibly marked ambulances and ordinary truck and van lookalikes. The audit found **zero ambulance bounding-box labels** and no prepared training, validation or test dataset. The available pilot box labels cover cars and trucks in one highway scene. Footage rights for training and evaluation need source-level verification.

The local checkpoint loaded in Ultralytics 8.4.220 and processed one existing highway frame on CPU. Its 80-class vocabulary omits ambulance and van. The installed detector trainer can initialize a custom class vocabulary from existing weights. The current Windows environment is suitable for label checks, CPU inference and a future small training smoke test. A full training plan needs curated data and, preferably, access to an approved CUDA-capable environment.

## 2. Existing AI architecture

1. Express starts the existing Python video worker using the project `.venv` by default. The worker invokes `ai-engine/main.py` with a local input and output directory and enables tracking when a line configuration is supplied. The CLI resolves the existing local checkpoint at `ai-engine/models/yolo26n.pt`.
2. OpenCV reads the video sequentially, checks the first frame and frame rate, and processes every frame by default. The adapter predicts boxes, labels and confidence for car, motorcycle, bus and truck. The current application uses a confidence threshold of **0.25**, input size **640**, CPU, and a class filter of **2, 3, 5, 7**.
3. The one-frame probe resolved **IoU 0.50**, **300 maximum detections**, class-aware NMS, and rectangular preprocessing. The actual loaded model and prediction backend reported `end2end=False`. This checkpoint used the NMS path. The sampled 3840 × 2160 input was preprocessed to a 1 × 3 × 384 × 640 tensor and returned three generic vehicle boxes. This is an inference smoke check. The 0.50 prediction NMS threshold and an evaluator's 0.50 box-match threshold are separate settings.
4. ByteTrack associates detections across frames and gives them video-local IDs. The bundled `bytetrack.yaml` sets high, low and new-track confidence thresholds to 0.25, 0.10 and 0.25, with a 30-frame track buffer, match threshold 0.80 and score fusion enabled. The application supplies detector-filtered boxes, so its 0.25 detector threshold limits which boxes can reach the tracker even though the tracker has a lower threshold. The counter measures box-center crossings. Output includes an annotated MP4, peak-frame JPEG, run JSON, and frame/detection CSVs, plus track/crossing CSVs when tracking is enabled.
5. Existing AI tests cover video IO and output handling, runtime tracking over an empty frame, crossing and duplicate suppression, per-frame counts and validation metrics. Existing tests and the previous QA reports establish the baseline scope. This assessment ran the local checkpoint probe and media inventory. It did not rerun the regression suite.

Generic detection assigns a body-type label such as truck. An ambulance-specific detector requires an explicit ambulance class learned from labelled examples. ByteTrack maintains identity across predicted boxes. It has no ambulance classifier. An ambulance-shaped vehicle tagged as truck or car remains a generic prediction and cannot count as a recognised ambulance. The SUMO ambulance comes from the predefined simulation scenario.

[Detector adapter](../../ai-engine/src/detection/vehicle_detector.py) · [Video pipeline](../../ai-engine/src/detection/video_processor.py) · [Tracker](../../ai-engine/src/tracking/vehicle_tracker.py) · [Express worker](../../backend/src/services/videoWorker.js) · [AI tests](../../ai-engine/tests/)

## 3. Actual checkpoint classes and IDs

Read directly from the loaded checkpoint's `model.names`. The four classes enabled by the application are **2 car, 3 motorcycle, 5 bus and 7 truck**. There is no ID for ambulance or van. The file is 5,544,453 bytes with SHA-256 `9b09cc8bf347f0fc8a5f7657480587f25db09b34bf33b0652110fb03a8ad4fef`.

| ID and name | ID and name | ID and name | ID and name |
| --- | --- | --- | --- |
| 0 person | 20 elephant | 40 wine glass | 60 dining table |
| 1 bicycle | 21 bear | 41 cup | 61 toilet |
| **2 car** | 22 zebra | 42 fork | 62 tv |
| **3 motorcycle** | 23 giraffe | 43 knife | 63 laptop |
| 4 airplane | 24 backpack | 44 spoon | 64 mouse |
| **5 bus** | 25 umbrella | 45 bowl | 65 remote |
| 6 train | 26 handbag | 46 banana | 66 keyboard |
| **7 truck** | 27 tie | 47 apple | 67 cell phone |
| 8 boat | 28 suitcase | 48 sandwich | 68 microwave |
| 9 traffic light | 29 frisbee | 49 orange | 69 oven |
| 10 fire hydrant | 30 skis | 50 broccoli | 70 toaster |
| 11 stop sign | 31 snowboard | 51 carrot | 71 sink |
| 12 parking meter | 32 sports ball | 52 hot dog | 72 refrigerator |
| 13 bench | 33 kite | 53 pizza | 73 book |
| 14 bird | 34 baseball bat | 54 donut | 74 clock |
| 15 cat | 35 baseball glove | 55 cake | 75 vase |
| 16 dog | 36 skateboard | 56 chair | 76 scissors |
| 17 horse | 37 surfboard | 57 couch | 77 teddy bear |
| 18 sheep | 38 tennis racket | 58 potted plant | 78 hair drier |
| 19 cow | 39 bottle | 59 bed | 79 toothbrush |

## 4. Local dataset inventory

The inventory covered root data directories, media and annotation file extensions, the model folder, and the existing pilot and tracking review bundles. All 13 videos opened and yielded three sampled frames each. The visual observations below describe those samples. They do not establish class distribution across the complete footage. Generated previews, rendered QA images, test outputs, and installed library example YAMLs do not count as training data.

| Directory or set | Standalone source images | Video files | Annotations and suitability |
| --- | ---: | ---: | --- |
| `dataset/` | 0 | 11 | Raw MP4s without paired object labels. Scene review identifies ambulance and hard-negative candidates. File-level source and training rights are unverified. |
| `ai-engine/samples/` | 0 | 2 | Both are the same highway recording, including a 3-second excerpt. The repo names the Roboflow Supervision sample source. Training rights were not verified. Useful for reviewing cars and trucks after clearance. |
| `ai-engine/datasets/` | 0 | 0 | Placeholder only. |
| `ai-engine/models/` | 0 | 0 | One checkpoint, `yolo26n.pt`. Weights are a starting point for transfer learning. |
| Existing highway validation output | 6 extracted source frames, plus 6 derived review views of the same frames | 0 additional | One small foreground pilot. `reviewed_boxes.csv` has 11 pixel-coordinate box appearances (8 car and 3 truck). Motorcycle, bus, van and ambulance have no box rows. The README-linked validation protocol describes prior visual box estimates pending separate human confirmation. These are pilot references from one scene. |
| Existing urban tracking review | 469 extracted source frames | 0 additional | The independent trajectory and crossing CSVs have **zero annotation rows**. The frame manifest has 469 rows with review flags unset. The prior spot-review CSV has 27 center/ID observations spanning four visually tracked vehicles, including 10 observations of the same ambulance. The counts describe observations. No ambulance bounding boxes are available. |

[Highway pilot protocol](../testing/vehicle_detection_validation.md) · [Urban review protocol](../testing/independent_tracking_evaluation.md) · [Urban spot review](../testing/urban_tracking_review.csv) · [Project sample provenance](../../README.md)

No YOLO label set, custom detection dataset YAML, COCO object annotation JSON, image annotation XML, dataset archive, or split manifest was found in the source dataset directories. The versioned XML files describe the SUMO road network and routes. Prediction exports and simulated vehicle records are separate from image annotations. The dataset's actual ambulance, van and ordinary-vehicle instance distribution remains unknown. The verified box distribution is limited to the highway pilot above.

### Footage review by file

| Local video | Frames in container | Sample observations and potential use |
| --- | ---: | --- |
| `3759222-hd_1920_1080_30fps.mp4` | 469 | Urban mixed traffic. Marked ambulance seen side-on and moving away. The previous review also notes a minivan and a bakery delivery van. Candidate for occlusion and lookalike review. |
| `3940427-hd_1920_1080_30fps.mp4` | 304 | Clearly marked ambulance from the rear in urban traffic. Very little view variation across the samples. |
| `6688264-hd_1920_1080_25fps.mp4` | 203 | Snowy aerial view of a white vehicle with roof markings. Identity ambiguous from the sampled view. |
| `7409445-uhd_3840_2160_24fps.mp4` | 505 | High-angle urban traffic and small vehicles. Verify distant vehicle identity before using the footage for positives or negatives. |
| `9784626-uhd_2560_1440_24fps.mp4` | 710 | Aerial scene with a fire engine and a yellow emergency-vehicle candidate. Similar location and vehicles to the following clip. Keep them in the same provisional source group. |
| `9784628-uhd_2560_1440_24fps.mp4` | 1,208 | Related aerial scene containing a fire engine and yellow vehicles. Verify roles and provenance first. |
| `Ambulance copyright free video clip.mp4` | 291 | Marked ambulance seen from front and rear at night. Reflections and motion blur are useful evaluation challenges. The filename supplies no independently verified permission. |
| `Emergency Response in Philippines Compilation - 2023 Fire engine_Ambulance_Police bike.mp4` | 1,508 | Edited and watermarked mixed footage. Review original segments and ownership before using any clip. |
| `FASTEST AMBULANCE EVER.mp4` | 814 | Elevated roadside view with an ambulance candidate near the end. Review branding and source, then use selected frames if cleared. |
| `Police bike.mp4` | 899 | Watermarked mixed street scenes, flashing response vehicles and a white van candidate. Potential hard negatives after whole-frame review. |
| `Police Cars Fire Trucks And Ambulances Responding Compilation Part 12.mp4` | 21,083 | Fire engines and flashing lights seen in sampled scenes, including low light. Ambulance coverage and source rights require segment review. |
| `traffic-test-3s.mp4` | 75 | Cars and trucks on a fixed highway camera. Keep in the same group as the full source clip. |
| `vehicles.mp4` | 538 | Full highway sample. Car and truck evidence from the existing small foreground pilot. |

The video hashes differed across all 13 files. The shorter highway file and the full clip still share footage. Hashes alone cannot detect adjacent frames, re-encodes or clips republished inside compilations.

## 5. Dataset quality and missing evidence

- **Positive diversity is narrow.** The local sample spans some side and rear views, an intersection, aerial material and one low-light scene. Coverage of distinct ambulance designs, consistent front views, relevant fixed cameras, longer distances and routine traffic is unmeasured.
- **Negative evidence is useful but unlabelled.** White panel vans, box trucks, delivery vehicles, minibuses, emergency-service vehicles and flashing lights can mimic distinctive features of an ambulance. Include both clean negative scenes and negatives within positive scenes. This separates medical transport appearance from body shape, paint pattern or the presence of lights.
- **Class imbalance and completeness are unknown.** A long compilation and many sequential frames can inflate apparent coverage. Track counts by independent scene, vehicle appearance and labelled boxes per class. A blank template and a detector prediction both require separate quality review before use.
- **Image quality varies.** The samples range from 360p to 2160p. Wide shots, night blur, watermarks and edits may obscure vehicle identity or introduce shortcut features. Keep diverse quality slices and document exclusions.
- **Rights and duplication need review.** Do not count a title, watermark, re-encoded file or host name as permission or independent provenance. Resolve original source, permissions and relationships before approving any split.

## 6. Model, environment and hardware feasibility

| Check | Verified result and implication |
| --- | --- |
| Local installed runtime | Windows 11 build 26320, CPython 3.14.3 AMD64, Ultralytics 8.4.220, PyTorch 2.15.0+cpu, torchvision 0.29.2, OpenCV 4.14.0.94, NumPy 2.5.5 and lap 0.5.14. `pip check` reported no broken requirements. |
| YOLO26 model and training API | The existing checkpoint loads as a detection model. The loaded `train(trainer=None, **kwargs)` method maps detection to the installed `DetectionTrainer`. Source inspection confirms the trainer builds a detection model with the dataset's class count and loads compatible pretrained weights. This establishes compatibility in principle. A training run and learned ambulance performance remain untested. |
| Annotation format | The installed detector expects image/label pairings, with a `labels` counterpart of the same stem for each `images` path. Each YOLO box row uses zero-based `class_id x_center y_center width height`, normalized to image width and height. A future dataset YAML should define the local root, `train`, `val`, `test` and `names`. |
| CPU, RAM and storage | AMD Ryzen 7 5825U, 8 cores and 16 logical CPUs. Around 15.34 GiB RAM visible and approximately 236.5 GiB free on the project D: drive at inspection time. Actual training memory and storage depend on image size, batching, cache and checkpoints. |
| GPU and CUDA | Windows reported AMD Radeon(TM) Graphics. The active PyTorch build reported no CUDA runtime and zero accessible CUDA devices. This environment uses CPU for the current YOLO workflow. |
| Practical training | CPU is reasonable for inspecting labels and a later small smoke run. Iterative experiments at production image sizes will likely take substantially longer on CPU, especially with validation and repeats. A CUDA-capable lab workstation or an approved separate compute environment is preferable for full experiments. Keep the existing application environment for CPU inference tests. |
| Missing prerequisites | Rights-cleared, independently labelled footage and source-grouped splits are the primary blockers. No missing package was identified for the inspected local inference and trainer imports. A separate GPU environment and its dependencies would need its own compatibility check and approval. |

The current adapter validates the COCO IDs explicitly. A future custom checkpoint with a new label map would need separate evaluation and a later integration change. Training should operate on a separately versioned copy or initialization path so the working checkpoint remains the baseline. For a future approved offline run, verify dataset paths and assets up front. The installed package includes optional auto-download paths.

## 7. Recommended class structure

Start the first research dataset with **class 0 · ambulance**. Mark the vehicle as an ambulance when its function is visually identifiable through markings, design or source context reviewed by a human. Record active lights only as optional review metadata. Detection of an ambulance and evidence of an active emergency response are separate project questions. Use ordinary vans, trucks, cars, motorcycles, buses and other marked response vehicles as background examples. Track their visual categories in the review metadata so confusion can be broken down by vehicle type.

The proposed six-class vocabulary is suitable for later comparison if the team wants one model to recognise all six classes and can label each consistently. It adds the cost of complete annotation across all six classes and needs an explicit van versus truck boundary. Write that rule around body shape and function. For example, a cargo/passenger van uses a van-shaped body, while a truck includes a cab with a separate bed or box. Give verified ambulances the ambulance class regardless of chassis so one physical box gets one class. Define how non-ambulance marked service vehicles map to the vocabulary before importing any labels. Choose the six-class expansion only after reviewing class balance and inter-reviewer agreement.

## 8. Train, validation and independent test strategy

1. Record original capture, camera, location/time window, source owner, license status, clip lineage and segment boundaries. Group excerpts, adjacent frames, overlapping views of one incident, re-encodes and known compilations of the same original in a single source group.
2. Assign groups before extracting and annotating train, validation and test samples. An initial target is approximately **70% training, 15% validation and 15% independent test by source group**. Keep enough positive and hard-negative groups in every split. If several groups dominate a slice, collect more independent sources before fixing the ratios.
3. Use training for learning. Use validation for model and confidence-threshold decisions. Freeze the independent test before iteration and use it only for final evaluation. Keep the two local highway files and the existing extracted review images with their parent group. Keep the related aerial clips together until provenance shows they are independent.
4. Check exact hashes and near-duplicate scene content across splits. Adjacent frames often share the same vehicle, background and viewpoint. Random frame splitting would let the detector see nearly identical examples during learning and evaluation, which can inflate the apparent performance.
5. Report source groups, distinct ambulance appearances, images, boxes per class, reviewed negative images and traffic/lighting slices for each split. Save the split assignment and review decisions for reproducibility.

## 9. Evaluation plan

| Metric | Reporting scope |
| --- | --- |
| Precision, recall and F1 | Ambulance box metrics on held-out sources at a documented confidence and match IoU. Pick the confidence threshold on validation and freeze it before assessing the test split. State the box matching method and count denominators. |
| mAP50 and mAP50–95 | Report ambulance AP at IoU 0.50 and its mean across 0.50 to 0.95. For any later six-class detector, report per-class AP and macro mAP. |
| Confusion and error review | Count false ambulance positives and missed ambulances. Tag truck-to-ambulance and van-to-ambulance false positives, and report denominators for reviewed truck and van instances or negative scenes. For a one-class model use ambulance/background detection results and human error tags. An explicit multiclass confusion matrix becomes possible with fully labelled six-class data. |
| Sequence behaviour | On held-out clips, measure false ambulance alerts per video-hour, missed ambulance passages, time to first valid alert and continuity across frames. Review night, distance, occlusion and camera-angle slices. |
| Runtime | Record hardware, backend, image size, warm-up and batch size. Report inference latency/FPS and separate end-to-end decode, inference and tracking performance for the intended application workflow. |

The existing generic checkpoint supplies a body-type and speed comparison. Because its output vocabulary omits ambulance, it supplies no meaningful ambulance-class precision, recall or AP baseline. Relabelling its truck predictions would misidentify ordinary trucks and obscure the real errors.

## 10. Acquisition, annotation and Stage 2 decision

1. **Clear sources first.** For footage already in the workspace, obtain the original source, owner or uploader, license text or written permission, reuse and redistribution limits, attribution details and any privacy requirements. A creator name or filename alone is insufficient. Prefer approved recordings from representative roadside views. Research notes list ABLDataset as a prior emergency blue-light lead. Its availability, licensing and suitability for ambulance bounding boxes remain unverified. [Existing research notes](../research/references.md#r05)
2. **Build a diverse small pilot plan.** Aim initially for roughly **20–30 independent positive source sequences** and a comparable pool of negative source sequences as planning targets. Cover several ambulance designs and colours, front/rear/side views, fixed and elevated cameras, near/far views, daylight and low light, highway and crowded urban settings, and partial occlusion. Select a few hundred sufficiently varied positive frames with comparable hard-negative coverage, adding sources when adjacent frames dominate a category. Use independently reviewed negatives with ordinary trucks, delivery and passenger vans, minibuses, cars, reflective markings or flashing lights, and non-ambulance emergency vehicles.
3. **Review and annotate consistently.** Use a tight box around the visible portion of each identifiable ambulance, clipped to image edges when required. Tag truncation, occlusion and blur. Route uncertain identity or tiny objects for second review, and exclude unresolved candidates from supervised positives, confirmed negatives and the scored test set. Do not count a fully occluded ambulance as a visible box. A confirmed empty-label frame needs human review of the full frame. In a later six-class version, label every visible in-scope target category with a mutually exclusive class.
4. **Independently verify the pilot.** Have a second person check a representative sample and the test labels. Resolve ambiguous examples, run checks for out-of-bounds boxes and missing labels, and record class and source counts per split. Use the six highway pilot frames and urban center observations only as review references if their source is cleared.
5. **Stage 2 recommendation.** Begin with a source-and-rights manifest and a small manually annotated **ambulance-only** pilot with hard negatives and an independent test split. Approve that annotated dataset and the exact training environment before training. This assessment ends at the recommendation.

## 11. Scope and preservation

The checkpoint and footage were inspected locally, and the existing checkpoint ran one CPU frame with automatic installs and online access disabled. No training, model or data download, package change, integration, or deployment was performed. At assessment completion, Git showed no staged changes, five pre-existing modified tracked files and six pre-existing untracked QA documents; those paths were preserved. This assessment was added as an untracked file at that snapshot.
