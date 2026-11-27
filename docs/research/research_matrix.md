# Research matrix

Date: 24 November 2026. This is an evidence collection matrix, **not a completed literature survey**.

Status vocabulary: metadata verified; abstract screened; documentation checked; full text reviewed; reproduced. Last two statuses kisi entry ko abhi assign nahi hue. NR means not reviewed/recorded, not zero or not applicable.

## Verified seed studies

| ID | Study / year | Current evidence | Method or context visible in checked material | Relevance and open extraction work | Results in our project |
| --- | --- | --- | --- | --- | --- |
| [R01](references.md#r01) | ByteTrack / 2021 preprint, revised 2022 | Metadata and abstract screened | Associates detections, including lower-score boxes, with tracklets | Tracking baseline candidate; full-text traffic-domain assumptions and identity-failure cases still NR | Not run |
| [R02](references.md#r02) | Dynamic Prioritization ... VTL+EV / 2020 venue, 2021 arXiv | Metadata and abstract screened | Connected/cooperative vehicle information and decentralized intersection priority | Compare observation requirements with camera prototype; multi-junction/conflict details still NR | Not run |
| [R03](references.md#r03) | PressLight / 2019 | Conference abstract and author repository checked | Connects reinforcement learning signal control with max-pressure ideas | Coordination/background source; full experimental settings, simulator and applicability to emergency traffic still NR | Not run |
| [R04](references.md#r04) | Microscopic Traffic Simulation using SUMO / 2018 | Metadata verified from official project citation | SUMO reference publication | Cite simulator accurately; paper methods/full text still NR | Not run |
| [R05](references.md#r05) | A 360-degree Multi-camera System ... ABLDataset / 2026 | Preprint metadata and abstract screened | European emergency blue-light data, onboard multi-camera system, comparison including YOLOv8 | Camera placement/geography differ from our proposed fixed traffic camera; dataset access/license and class coverage still NR | Not run |

No published numerical scores copied into this matrix; full evaluation context is pending. "Relevance" is our project interpretation, not an author claim about our system.

## Coverage across required topics

| Topic | Initial anchors | Remaining evidence work |
| --- | --- | --- |
| YOLO vehicle detection | D01, D02, D03, R01 | Fixed-camera vehicle-specific studies and CPU deployment measurements |
| Emergency recognition | D02, R05 | Indian ambulance/fire/police classes, active-response labeling, reliable negatives and held-out validation |
| Intelligent signal management | R03, D05 | Full-text fixed-time/actuated/max-pressure comparator review |
| Green corridor systems | R02 | Verified corridor-wide ETA/preemption and recovery studies; R02 alone does not establish corridor coverage |
| Traffic density estimation | Project definitions only so far | Primary calibrated camera density/queue papers still to collect |
| SUMO simulation | R04, D04-D06 | Scenario realism, output definitions, failure and reproducibility protocol |
| Multi-intersection coordination | R03; R02 for priority context | Closest coordinated multi-emergency and downstream-spillback studies |

## Technical documentation checks

| IDs | Verified scope | What this does not establish |
| --- | --- | --- |
| D01-D03 | YOLOv8 availability, COCO label list, tracking interfaces | Emergency accuracy, dataset suitability or laptop FPS |
| D04-D06 | TraCI interface, signal programs, SUMO emergency behavior | Correctness of our future controller or real-world safety |
| D07 | Node child processes and I/O pipes | Reliability of a JSONL protocol we have not implemented |
| D08 | PyTorch install guidance and Windows Python range | Full dependency compatibility or GPU acceleration on this computer |
| D09-D10 | Atlas service and Mongoose schemas | Account availability, network connectivity or database configuration |

## Full-text extraction template

Copy this field structure for each future reviewed study; leave unknowns explicitly NR.

| Field | What to record |
| --- | --- |
| Identity | ID, exact title, authors, venue/year, DOI, URL, version and access date |
| Review status | Metadata / abstract / full text / reproduction; reader and date |
| Research question | Claimed problem and contribution in own words |
| Inputs and assumptions | Cameras, GPS/V2X, oracle simulator state, calibration, active-response signal |
| Dataset | Source, license, size, taxonomy, geographic/lighting mix and split method |
| Algorithm | Detector, tracker, confirmation, controller, coordination and recovery |
| Scenario | Network, number of junctions, demand, routes, emergency count and vehicle behavior flags |
| Comparators | Baselines, tuning budget and fairness of matched conditions |
| Evaluation | Metric definitions, seeds/runs, hardware, uncertainty and failure handling |
| Reported result | Exact value/unit/context plus page/section/table; never fill from memory |
| Limitations | Author-stated limitations separately from our inferred concerns |
| Reproducibility | Code/data availability, versions, config and missing details |
| Project relevance | What can transfer; what needs fresh validation |
| Gap evidence | Exact support or contradiction for a hypothesis in research_gap.md |

Research notes should preserve disagreements between sources; convenient positive results ko selectively collect nahi karna.
