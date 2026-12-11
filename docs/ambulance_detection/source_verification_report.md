# Emergency vehicle source verification

The local inventory covers **13 MP4s**. Permission results are **0 VERIFIED, 13 UNVERIFIED, 0 RESTRICTED**. The **0** suitable videos figure refers to eligibility for the pilot under the permission rules. The inspection found candidate content for all three target classes. No footage was downloaded or sent to an external service.

The approved September 2026 `Major-Synopsis.docx` sections 3.2 and 4.2–4.4 specify Ambulance, Fire Truck and Police Vehicle, manual dataset quality checks, and separation of route input from priority authorization. Its class scope governs this stage. The earlier Stage 1 assessment is retained as the baseline inventory. [Stage 1 assessment](dataset_readiness_assessment.md)

## File and annotation inventory

| Collection | Video files | Images | Existing annotations |
| --- | ---: | ---: | --- |
| `dataset/` | 11 | 0 standalone | No paired emergency-vehicle labels or dataset split files. |
| `ai-engine/samples/` | 2 | 0 standalone | Same highway source in long and excerpted forms. |
| `ai-engine/datasets/` | 0 | 0 | Placeholder. |
| Highway validation output | 0 additional | 6 extracted images and 6 derived review views | Prior foreground pilot has 11 reviewed box rows (8 car, 3 truck). The pilot protocol records that these were visual estimates pending independent human confirmation. |
| Urban tracking review | 0 additional | 469 extracted images | Previous spot audit has 27 vehicle-center observations of four vehicles. The ambulance's 10 rows are appearances of the same vehicle. Independent trajectory and crossing CSVs have zero rows. |

**Emergency bounding-box totals found** are **0 Ambulance, 0 Fire Truck, 0 Police Vehicle**. The available road video counts by actual vehicle instance are unknown. Container frame counts below describe video length, and review frames come from their original videos. The independent review images, predictions and SUMO outputs are excluded from the pilot. [Highway review](../testing/vehicle_detection_validation.md) · [Urban spot-review CSV](../testing/urban_tracking_review.csv) · [Independent review workflow](../testing/independent_tracking_evaluation.md)

## Local footage and observations

Each container opened in the project's OpenCV environment. The inventory checked file hashes, resolution, frame rate, duration derived from frame count and FPS, and common embedded MP4 provenance fields. Visual review used sampled frames, with additional samples from the long emergency compilation and the motorcycle and junction clips. The observations represent footage review and do not establish identities for every vehicle or imply new annotations.

| ID | Filename | Resolution | Duration (s) | Container frames | Observed content |
| --- | --- | --- | ---: | ---: | --- |
| V01 | `3759222-hd_1920_1080_30fps.mp4` | 1920 × 1080 | 15.65 | 469 | Marked ambulance at about 11 s, with urban cars. Prior spot review includes a white minivan and bakery delivery van. |
| V02 | `3940427-hd_1920_1080_30fps.mp4` | 1920 × 1080 | 10.14 | 304 | Marked rear-view ambulance on an urban street, with parked and moving cars. |
| V03 | `6688264-hd_1920_1080_25fps.mp4` | 1920 × 1080 | 8.12 | 203 | Overhead white vehicle in snow. Vehicle category is uncertain from the sampled view. |
| V04 | `7409445-uhd_3840_2160_24fps.mp4` | 3840 × 2160 | 21.04 | 505 | Elevated urban traffic and distant vehicles. Possible emergency vehicle, with identity unresolved. |
| V05 | `9784626-uhd_2560_1440_24fps.mp4` | 2560 × 1440 | 29.61 | 710 | Fire apparatus in an aerial street scene. Yellow emergency-like vehicle remains uncertain. |
| V06 | `9784628-uhd_2560_1440_24fps.mp4` | 2560 × 1440 | 50.38 | 1,208 | Fire apparatus in a related aerial street scene. Group provisionally with V05. |
| V07 | `Ambulance copyright free video clip.mp4` | 854 × 480 | 11.64 | 291 | Marked ambulance at night, including front/rear views, glare and motion blur. |
| V08 | `Emergency Response in Philippines Compilation - 2023 Fire engine_Ambulance_Police bike.mp4` | 640 × 360 | 60.32 | 1,508 | Edited street response footage with visible watermarks and glare. Candidate vehicles need segment-level review. |
| V09 | `FASTEST AMBULANCE EVER.mp4` | 1280 × 720 | 27.16 | 814 | Emergency van at an elevated crossroads. Verify ambulance identity and provenance before annotation. |
| V10 | `Police bike.mp4` | 640 × 360 | 35.96 | 899 | Street scene with vehicles and motorcycles. Police-bike identity is uncertain. A marked response van appears at about 9 s. A section appears to overlap V08. |
| V11 | `Police Cars Fire Trucks And Ambulances Responding Compilation Part 12.mp4` | 640 × 360 | 703.47 | 21,083 | Ambulance around 11 s, fire engines around 93 s and 115 s, marked police SUV around 180 s. Candidate segment boundaries and original ownership need review. |
| V12 | `traffic-test-3s.mp4` | 3840 × 2160 | 3.00 | 75 | Three-second excerpt of V13. Ordinary cars and box trucks provide possible hard-negative material. |
| V13 | `vehicles.mp4` | 3840 × 2160 | 21.52 | 538 | Full highway recording containing V12. Ordinary cars and trucks appear in the clip and in the prior foreground pilot. |

| Target | Visual evidence | Rights-cleared pilot status |
| --- | --- | --- |
| **Ambulance** | Marked examples in V01, V02, V07 and V11. Urban side/rear views, an urban rear view and a low-light clip are available for source review. Other emergency-looking vehicles remain uncertain. | No approved boxes or clips. Additional independent views, local camera conditions and permissions needed. |
| **Fire Truck** | Fire apparatus in V05 and V06 and multiple scenes in V11. V05 and V06 likely show one incident. | No approved boxes or clips. Clear original segments and collect additional roadside examples including views with apparatus identifiable. |
| **Police Vehicle** | Clearly marked police SUV around 180 s in V11. The V10 title is a lead. Its sampled motorcycle is not confirmed as police. | No approved boxes or clips. Collect additional identifiable marked police vehicles outside the compilation. |
| **Hard negatives** | Ordinary box trucks and cars in V12/V13, taxi and vans in V01, and ordinary cars and motorcycles in street footage. Any candidate negative still needs full-frame screening. | No cleared negatives. Acquire rights-cleared ordinary vans, box trucks, buses, motorcycles and cars. Include non-target service vehicles and vehicle-like light or livery cues. |

## Permission decision for every file

| IDs | Evidence available locally | Permission decision |
| --- | --- | --- |
| V01–V06 | Numeric filenames, sampled content and container metadata. Original source URL, owner and licence are absent from the inspected records. | **UNVERIFIED** |
| V07 | “Copyright free” appears in the filename and the container records its encoder. The original upload, owner and licence terms are absent. | **UNVERIFIED** |
| V08, V10 | Watermark and likely overlap between clips. Branding provides a lead for provenance review. Written permission and original segment records are absent. | **UNVERIFIED** |
| V09 | Title and encoder metadata. Original publisher and permission record are absent. | **UNVERIFIED** |
| V11 | On-screen DR2/DemonRacer2 branding and compilation title. Neither establishes ownership or the reuse terms for each segment. | **UNVERIFIED** |
| V12, V13 | Project notes credit the Roboflow Supervision sample page and describe the excerpt relationship. The exact original rights holder, applicable terms, and reuse scope remain unverified. | **UNVERIFIED** |

The local metadata scan found no creator/licence record clearing training or evaluation. Record **VERIFIED** after the team identifies the original, preserves licence text or written permission, and confirms the proposed use. Use **RESTRICTED** when the terms explicitly rule out the intended use or impose conditions the team cannot satisfy. An unresolved or absent permission record stays **UNVERIFIED**. Public availability, watermarks and project notes alone do not establish reuse rights. [Recorded sample provenance in the project README](../../README.md)

## Evidence to obtain from the project team

1. Provide the exact original URL or own-recording reference, creator and rights holder for each candidate file or original segment.
2. Supply licence text or written permission covering frame extraction, manual annotation, ML training and evaluation. Separately record attribution, publication or redistribution limits, privacy conditions, and any deadline or withdrawal condition.
3. For V08/V10 and V11, identify original segments and reuse rights, and record parent relationships before proposing split assignments. For V05/V06, resolve whether they share an incident or camera session. Keep V12 and V13 together.
4. Add the evidence location, reviewer, decision date, allowed uses and the original capture group to the source manifest. Keep unresolved clips outside every dataset split.

**All three emergency classes currently have insufficient cleared and annotated data.** Pilot frames prepared **0**, manually annotated **0**, and frames admitted and awaiting annotation **0**. Source review has not qualified footage for frame preparation. [Source manifest](../../emergency_vehicle_detection_pilot/manifests/sources.json) · [Pilot plan](pilot_dataset_plan.md)
