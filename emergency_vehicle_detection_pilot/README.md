# Emergency vehicle annotation pilot

This isolated Stage 2 workspace uses **0 Ambulance, 1 Fire Truck, 2 Police Vehicle**. There are currently zero permission-cleared videos and zero prepared or manually annotated frames. `dataset.yaml` describes the planned YOLO directory layout and class map. The placeholders carry no dataset records and are unavailable for training.

| Location | Purpose |
| --- | --- |
| `images/` | Future manually selected, permission-cleared image copies, organized by assigned split. |
| `labels/` | Future human-reviewed YOLO box labels with matching relative paths. |
| `manifests/sources.json` | Source IDs, measured video metadata, permission evidence and observational notes. |
| `manifests/frames.json` | Empty frame manifest with required fields and allowed status values. |
| `dataset.yaml` | Three-class design and proposed train, validation and test paths relative to this folder. |

Review permissions before frame extraction. Assign complete original source groups to splits once enough independent groups exist. Only export positive and deliberately reviewed negative frames. Keep unclear or pending cases in the review manifest outside the split folders. Ordinary vehicles remain background and are recorded as hard-negative tags where relevant.

[Source verification](../docs/ambulance_detection/source_verification_report.md) · [Annotation guidelines](../docs/ambulance_detection/annotation_guidelines.md) · [Pilot plan and checks](../docs/ambulance_detection/pilot_dataset_plan.md) · [Model assessment](../docs/ambulance_detection/model_architecture_assessment.md)
