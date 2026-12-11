# Emergency vehicle pilot dataset plan

The isolated workspace is [emergency_vehicle_detection_pilot](../../emergency_vehicle_detection_pilot/README.md). The image and label folders are empty placeholders. The source manifest records observations and permissions for all 13 local files. The frame manifest has a defined schema and zero entries. Current counts are **0 frames prepared, 0 manually annotated, 0 admitted and awaiting annotation**. No split can be assigned or evaluated with zero cleared groups. [Current permission evidence](source_verification_report.md)

## Admission and selection

1. Resolve provenance and mark a source or individual compilation segment VERIFIED only after obtaining and reviewing rights for its intended use. Give it a stable source ID, an original capture group, any parent segment lineage, and a record of permitted uses.
2. Choose representative moments by examining cleared footage before extracting images. Sample changes in view and context rather than consecutive frames. Prefer varied vehicle designs, front/rear/side views, distance, camera elevation, lighting, crowding, markings and partial occlusion. Select ordinary lookalikes such as vans, box trucks and other traffic, and have a human scan each negative frame for all target classes.
3. Record the video ID, filename, zero-based frame index, source timestamp, frame filename, current permission status, intended target class IDs, annotation status and review records. Save separate copies of cleared frames in this workspace when a split is approved, with original videos and past experiments staying in place.
4. Aim for a varied pilot with quality and verified rights guiding its size. If ambulance sources clear first, use those to test annotation consistency. Keep the three class IDs fixed and record missing Fire Truck and Police Vehicle coverage. Any image used for training or scoring in a later stage still needs complete review for all three target categories.
5. Lock source membership and obtain a second human review after annotation. Keep the approval gate ahead of dataset export or any model run. This stage prepares the workspace and plan.

## Source-level splitting

- Use independent original recordings, cameras or incidents as groups. Assign each group wholly to one split. Keep adjacent frames, excerpts, re-encodes, compilations of the same footage and synchronized views of one incident together. Check SHA-256 and review near duplicates across parent captures.
- Keep V12/V13 together. Group V05/V06 and V08/V10 provisionally until source relationships are resolved. Treat V11 as one group unless original segments and their independence are established. Apply the same source groups to hard negatives.
- When enough rights-cleared independent groups exist, target roughly 70/15/15 train, validation and independent test by group. Check support for each class and negatives across splits. Put aside the test groups before iteration and avoid using them for threshold selection.
- Record both group and frame totals and all intentional gaps. With the current zero eligible groups, the split is unassigned. A single permission-cleared source may support annotation training for reviewers. Independent validation needs additional captures.

## Release checks

| Check | Reject or withhold when |
| --- | --- |
| Class IDs and category | ID outside `0–2`, ambiguous or incorrect category, duplicated physical vehicle annotation, or an ordinary vehicle marked as a target. |
| Images and labels | Missing pair, corrupt image, positive frame with no boxes, empty label on an unreviewed frame, incorrect filename stem or disagreement with manifest. |
| Bounding boxes | Non-finite or malformed values, non-positive width or height, out-of-image edges or boxes omitting essential visible vehicle extent. |
| Duplicate frames and split leakage | Exact or near-duplicate frame across splits, adjacent or same-incident material split across groups, or reused compilation footage with unclear parentage. |
| Uncertain records | Any unresolved object identity, incomplete scene review, overlap ambiguity, or pending decision in a released split. |
| Manifest integrity | Missing video ID or filename, mismatched source filename or hash, mismatched dimensions, timestamp/index outside the source, duplicated frame ID or conflicting split assignment. |
| Permission | Missing verified source or segment record, mismatch between source and frame permission status, uses outside the recorded scope, or absent required attribution or privacy treatment. |

Review positives, explicit negatives and withheld uncertain records separately. Once the dataset is ready for a future evaluation, report per-class precision, recall, F1, AP50 and AP50–95 alongside hard-negative false positives and sequence-level event errors. No scores are available yet. [Annotation guidelines](annotation_guidelines.md) · [Architecture decision proposal](model_architecture_assessment.md)
