# Initial model selection

**Decision on 27 November 2026.** Use Ultralytics YOLO26n detection with local `yolo26n.pt` weights and a CPU-first baseline. It supersedes the YOLOv8 candidate in the original planning notes.

## Why YOLO26n

YOLO26n is the smallest standard YOLO26 detection variant. Ultralytics reports 2.4 million parameters for YOLO26n and 9.5 million for YOLO26s in its detection table. The smaller model is a practical starting point for checking the pipeline on CPU. The published speed uses specific inference backends and hardware. Project latency and accuracy remain to be measured on the selected video and environment. [Ultralytics YOLO26 detection benchmarks](https://docs.ultralytics.com/models/yolo26/#performance-metrics).

## Pretrained class coverage

The standard detection weights are trained on 80 COCO classes. This prototype filters to four of them.

| COCO ID used by Ultralytics | Class |
| --- | --- |
| 2 | Car |
| 3 | Motorcycle |
| 5 | Bus |
| 7 | Truck |

Ambulance, fire engine and police vehicle have no dedicated COCO labels. A vehicle with emergency markings may be returned as a generic class. Reliable emergency recognition needs a suitable annotated dataset, custom labels, fine-tuning and held-out evaluation with ordinary lookalikes. [Ultralytics COCO class list](https://docs.ultralytics.com/datasets/detect/coco/).

## Later comparison with YOLO26s

Ultralytics reports higher COCO detection mAP for YOLO26s along with higher compute requirements. Compare both variants on the same labelled traffic frames, with matching image size, confidence threshold and hardware. Measure per-class detection quality, frame-count error and inference latency. Use those results to decide whether YOLO26s improves the project's baseline enough to justify its cost. [Ultralytics detection benchmark table](https://docs.ultralytics.com/tasks/detect/#models).
