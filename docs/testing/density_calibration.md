# Traffic density calibration

## What the current thresholds show

The current proxy classifies the number of YOLO vehicle detections visible anywhere in a frame. The reference highway camera is elevated and looks along two lanes in each direction on either side of a median. Lane widths and the lengths visible in each direction were not measured. The perspective makes vehicles near the horizon much smaller, and trucks can occlude other vehicles.

| Full-frame visible detections | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Frames in the 538-frame recording | 9 | 27 | 121 | 232 | 108 | 29 | 12 |

The current bands (Low 0–5, Medium 6–15, High 16+) assigned 526 frames to Low (97.8%), 12 to Medium (2.2%) and zero to High. The footage looks free-flowing, so a Low-heavy result is plausible. This clip does not establish how the current boundaries behave during heavy traffic.

## Camera-specific recommendation

For a **pilot on this exact full-frame view**, try `--low-max 3 --medium-max 6`: Low 0–3, Medium 4–6 and High 7+. The 538 frames would fall into 389 Low, 149 Medium and zero High. The lower boundary separates the busier part of the observed distribution. The High boundary is provisional because this clip never exceeded six visible detections. A sensitivity check with High at 6+ would already label 12 frames of this free-flow clip as High. The existing defaults remain the dashboard behavior.

Use the same camera framing and detection settings during comparison. Define a fixed road segment or per-direction ROI with known lane count and surveyed length before calibrating an operational density. Record normal, queued/heavy and mixed conditions from that view. Have reviewers assign traffic states using visible queues and movement as well as manual counts. Compare candidate cutoffs against those labels and verify on held-out clips. Recalibrate after changing zoom, resolution, ROI or camera angle.

## Limitations

- Full-frame counts and the foreground manual review describe different spatial regions. Apply each threshold only to the region and settings used to derive it.
- The frame count depends on camera field of view, lanes, occlusion, distant vehicles, and model threshold. Two cameras can report different counts for the same road conditions.
- Multiple frames can contain the same vehicles. The 538 frames are a single short, correlated sequence. Use independent clips to assess threshold stability.
- Physical traffic density describes vehicles per known road or lane length. Frame counts alone cannot establish that length, traffic flow, or whether a queue is forming. [FHWA traffic-flow definitions](https://ops.fhwa.dot.gov/freewaymgmt/publications/frwy_mgmt_handbook/chapter1_02.htm)
