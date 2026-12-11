# Manual emergency vehicle annotation

The approved synopsis identifies Ambulance, Fire Truck and Police Vehicle (sections 3.2 and 4.2). The class IDs below are fixed for the complete emergency dataset. Ordinary traffic serves as background and hard-negative material.

| Class ID | Class | Include when identifiable |
| ---: | --- | --- |
| **0** | **Ambulance** | Medical transport vehicle with clear EMS or ambulance markings, distinctive medical equipment or reliable human-reviewed evidence tied to that vehicle. Include a verified ambulance regardless of body style or visible light state. |
| **1** | **Fire Truck** | Identifiable fire apparatus such as an engine, ladder truck or pumper. Look for fire-service markings, hose/pump equipment, aerial ladder or other clear apparatus features. Route uncertain utility and command vehicles for review. A fire-service ambulance is class 0 when its medical transport role is clear. |
| **2** | **Police Vehicle** | Marked police car, SUV, van or motorcycle when markings or equally reliable evidence identify the vehicle as police. Unmarked cars with lights and ordinary motorcycles require separate review. |

Do not infer identity from colour, size, chassis, sirens or lights alone. Livery and equipment must be linked to the specific object. A vehicle category is separate from an active emergency or permission to request signal priority.

## Human review workflow

1. Work only with a frame admitted from a **VERIFIED** source with the relevant use rights. Open the unannotated image at source resolution and review the full scene before drawing any box. The project team assigns a reviewer.
2. Draw one tight axis-aligned box per visible, identifiable emergency vehicle. Use the boundaries of the visible vehicle body as consistently as possible. Include attached apparatus when it forms part of the vehicle silhouette. Exclude detached equipment, people, shadows, light halos and reflections.
3. Clip off-screen boxes to the image. For a partly occluded vehicle, enclose the visible extent and note the occlusion. An object fully obscured by another vehicle has no visible box. Inspect distant objects at native size. If identity or box extent cannot be assessed, record the frame as uncertain for adjudication.
4. Use one box each when multiple target vehicles share a frame. Count each separate physical vehicle once per frame even if its outline appears in multiple visible pieces. Retain all visible in-scope categories within a positive frame, including other emergency classes during an ambulance-first pilot.
5. Add no emergency box for ordinary cars, motorcycles, buses, vans, commercial trucks or other out-of-scope vehicles. Report confusing livery, cargo vans, reflective markings, tow trucks or other lookalikes using hard-negative metadata. A human reviewer must confirm the complete frame before it qualifies as a negative.
6. Record ambiguous images and specific candidate times for second review. Keep incomplete or uncertain frames out of ready train, validation and test splits. Unresolved cases may be retained as review records with no scored label.
7. A second reviewer checks class, boundaries, complete target coverage and source ID on all pilot frames before they are marked reviewed. Reconcile disagreements before release. Model detections and tracking IDs can be examined later for error analysis. They are excluded from the annotation process.

## YOLO representation and state

Every reviewed image has a same-stem `.txt` label file in its matching split and directory. A positive label line has five whitespace-separated fields.

```text
class_id x_center y_center width height
```

For a box `(x1, y1, x2, y2)` in image pixels, divide the horizontal center and width by image width. Divide the vertical center and height by image height. Use the approved IDs `0`, `1` and `2`, positive widths and heights, finite values, centers in range and implied corners within the image. [Dataset class map](../../emergency_vehicle_detection_pilot/dataset.yaml)

| Frame content | Manifest and label |
| --- | --- |
| **Positive** | At least one identified target and complete review across all three classes. Use one valid box row per visible target. |
| **Negative** | Full-frame human review confirms zero visible targets. Save a deliberate zero-byte label file, with the negative decision and reviewer in the manifest. |
| **Uncertain** | A likely target or box is unresolved. Set annotation status to `needs_review`. Do not place the image or label in a dataset split. |
| **Unreviewed** | Mark as `pending`, withhold export and leave the label absent. |

Record frame identity, reference timestamp, annotator, second reviewer, review status, hard-negative tags and ambiguity notes. Missing labels fail release validation. [Frame manifest template](../../emergency_vehicle_detection_pilot/manifests/frames.json) · [Pilot admission and validation](pilot_dataset_plan.md)
