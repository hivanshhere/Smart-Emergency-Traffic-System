# AI-Based Smart Emergency Traffic Control System for Smart Cities

Final-year B.Tech CSE major project. Hum computer vision se traffic observe karke emergency vehicles ke liye simulated signal priority aur coordinated green corridor investigate karenge.

**Status: Day 1 foundation prepared on 24 November 2026. Architecture review pending. Application implementation start nahi hui hai.**

## Problem statement

Congestion aur unsuitable signal timings emergency journeys mein delay add kar sakte hain. Sirf ek junction ko green dena sufficient nahi ho sakta: aage queue, conflicting traffic aur multiple emergency requests bhi consider karne honge. Hum measurable simulation experiments se evaluate karenge ki proposed policy emergency delay ko kitna change karti hai aur normal traffic par kya effect padta hai. Abhi koi performance improvement claim nahi hai.

## Objectives

1. Videos mein vehicles detect aur track karna.
2. Ambulance, fire brigade aur police vehicles identify karne ki reliability evaluate karna.
3. Lane/approach-wise vehicle count, queue aur density estimate karna.
4. Confirmed emergency requests ko bounded signal priority dena.
5. Multiple intersections par arrival time ke hisaab se green corridor coordinate karna.
6. SUMO aur TraCI mein reproducible comparisons run karna.
7. React dashboard mein observations, decisions aur experiment results dikhana.

## Proposed solution

OpenCV video frames read karega; YOLOv8 detections aur tracker IDs se structured observations banengi. Python simulation controller traffic policy apply karega aur TraCI se SUMO signals control karega. Node.js/Express worker communication, APIs aur MongoDB Atlas persistence handle karega. React frontend backend se results lega.

Standard COCO-pretrained YOLO classes mein ambulance, fire engine aur police vehicle separate labels nahi hain. Isliye general vehicle baseline aur custom emergency recognition ko separate milestones rakha hai. Source: [Ultralytics COCO class definition](https://raw.githubusercontent.com/ultralytics/ultralytics/main/ultralytics/cfg/datasets/coco.yaml).

Recorded video evaluation, SUMO closed-loop control, aur video-event replay demo alag experiment modes honge. Inke results ko interchangeable evidence nahi maana jayega.

## Technology stack

| Layer | Preferred technology | Intended role |
| --- | --- | --- |
| Frontend | React.js, Vite, JavaScript | Monitoring dashboard; TypeScript use nahi karna |
| Backend | Node.js, Express.js | API, worker lifecycle, event validation |
| Database | MongoDB Atlas, Mongoose | Run history, traffic summaries, emergency events, decisions |
| AI | Python, YOLOv8, OpenCV | Video decoding, detection, tracking, observation estimates |
| Simulation | SUMO, TraCI | Road network, traffic movement, signal control and evaluation |
| Development | Git, GitHub, VS Code | Future version control, collaboration, editing |

PyTorch aur NumPy AI stack ki supporting dependencies hongi. Exact compatible versions approval ke baad select honge. Preferred stack change nahi kiya gaya hai.

## Major modules and initial folder structure

```text
Traffic-Control- System/
|-- README.md
|-- frontend/                         # Empty: future dashboard
|-- backend/                          # Empty: future Express API and persistence
|-- ai-engine/                        # Empty: future video perception worker
|-- simulation/                       # Empty: future controller and SUMO scenarios
`-- docs/
    |-- system_inspection.md
    |-- architecture/
    |   |-- system_architecture.md
    |   `-- system_architecture.mmd
    `-- research/
        |-- research_plan.md
        |-- research_matrix.md
        |-- research_gap.md
        `-- references.md
```

Code directories intentionally empty hain; abhi package manifests, environments ya start scripts nahi hain. Future Git setup mein empty directories preserve karne ke liye module files ya placeholders add kar sakte hain. Git initialize/push nahi kiya gaya.

## Read first

- [System inspection](docs/system_inspection.md): installed tools, missing packages and inspection limitations.
- [System architecture](docs/architecture/system_architecture.md): responsibilities, interfaces, formulas, control rules and testing gates.
- [Architecture diagram source](docs/architecture/system_architecture.mmd): same diagram in standalone Mermaid format.
- [Research plan](docs/research/research_plan.md): seven research themes, search queries and evaluation approach.
- [Research matrix](docs/research/research_matrix.md): source screening and evidence collection.
- [Candidate research gaps](docs/research/research_gap.md): hypotheses requiring literature validation.
- [References](docs/research/references.md): verified links with explicit reading status.

## Future development roadmap

Calendar deadline fix nahi hai; har stage evidence aur review ke baad progress karega.

| Stage | Work | Exit evidence |
| --- | --- | --- |
| 0: Foundation | Inspection, architecture, research framework | Student reviews and approves design |
| 1: Environment plan | Version compatibility, CPU baseline, minimal dependency list | Exact setup actions approved before any install |
| 2: General vehicle baseline | One approved short video, YOLOv8, tracking and ROI counts | Manual-label comparison, latency and failure notes |
| 3: Emergency recognition | Dataset audit, custom classes, temporal confirmation | Held-out precision/recall, false alerts and missed events |
| 4: Single intersection | SUMO fixed-time baseline, then priority state machine | Repeatable runs, clearance and timeout checks |
| 5: Coordination | Small corridor, conflicting requests, downstream queues | Paired comparisons and normal-traffic delay analysis |
| 6: Dashboard and persistence | React/Express/Mongoose integration | Event validation, reconnect and failure tests |
| 7: Evaluation and report | Ablations, repeated seeds, limitations, demonstration | Reproducible results and evidence-backed conclusions |

## Current boundaries

Day 1 mein sirf folders aur documentation create hui. Koi dependency install, model/dataset download, training, application scaffolding, Atlas setup, credential handling, deployment ya GitHub push nahi hua. Real traffic hardware is project stage ka part nahi hai. Architecture approval application development ki prerequisite hai; installations aur critical setup ke liye separate permission chahiye.
