import argparse
import sys
from pathlib import Path

from src.detection.video_processor import process_video
from src.traffic_analysis.traffic_density import DensityThresholds


ENGINE_DIR = Path(__file__).resolve().parent


def main() -> int:
    parser = argparse.ArgumentParser(description="Detect and count visible vehicles in a local video.")
    parser.add_argument("--input", type=Path, required=True, help="Local traffic video file")
    parser.add_argument("--weights", type=Path, default=ENGINE_DIR / "models" / "yolo26n.pt",
                        help="Existing local COCO .pt weights (default: ai-engine/models/yolo26n.pt)")
    parser.add_argument("--confidence", type=float, default=0.25, help="Confidence threshold (default: 0.25)")
    parser.add_argument("--imgsz", type=int, default=640, help="Inference image size (default: 640)")
    parser.add_argument("--output-dir", type=Path, default=ENGINE_DIR / "outputs", help="Parent directory for runs")
    parser.add_argument("--low-max", type=int, default=5, help="Inclusive low-density count cutoff (default: 5)")
    parser.add_argument("--medium-max", type=int, default=15, help="Inclusive medium-density count cutoff (default: 15)")
    args = parser.parse_args()
    if not 0 <= args.confidence <= 1:
        parser.error("--confidence must be between 0 and 1.")
    if args.imgsz <= 0:
        parser.error("--imgsz must be positive.")
    try:
        thresholds = DensityThresholds(args.low_max, args.medium_max)
        run_dir = process_video(args.input, args.weights, args.confidence, args.imgsz, args.output_dir, thresholds)
    except ModuleNotFoundError as error:
        print(f"Missing Python dependency ({error.name}). See README.md for setup.", file=sys.stderr)
        return 1
    except Exception as error:
        print(f"Video processing failed: {error}", file=sys.stderr)
        return 1

    print(f"Run complete. Outputs saved to {run_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
