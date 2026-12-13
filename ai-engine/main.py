import argparse
import json
import sys
from pathlib import Path

from src.counting.line_counter import CountingLine
from src.detection.vehicle_detector import VehicleDetector
from src.detection.video_processor import VideoInputError, process_video
from src.tracking.vehicle_tracker import TrackingUnavailable, VehicleTracker
from src.traffic_analysis.traffic_density import DensityThresholds


ENGINE_DIR = Path(__file__).resolve().parent


def main() -> int:
    parser = argparse.ArgumentParser(description="Detect vehicles and optionally track and count line crossings.")
    parser.add_argument("--input", type=Path, help="Local traffic video file (required for processing)")
    parser.add_argument("--weights", type=Path, default=ENGINE_DIR / "models" / "yolo26n.pt",
                        help="Existing local COCO .pt weights (default: ai-engine/models/yolo26n.pt)")
    parser.add_argument("--confidence", type=float, default=0.25, help="Confidence threshold (default: 0.25)")
    parser.add_argument("--imgsz", type=int, default=640, help="Inference image size (default: 640)")
    parser.add_argument("--output-dir", type=Path, default=ENGINE_DIR / "outputs", help="Parent directory for runs")
    parser.add_argument("--low-max", type=int, default=5, help="Inclusive low-density count cutoff (default: 5)")
    parser.add_argument("--medium-max", type=int, default=15, help="Inclusive medium-density count cutoff (default: 15)")
    parser.add_argument("--frame-interval", type=int, default=1, help="Process every Nth source frame (default: 1)")
    parser.add_argument("--track", action="store_true", help="Enable ByteTrack and directional line counting")
    parser.add_argument("--browser-preview", action="store_true", help="Also write a WebM for dashboard playback")
    parser.add_argument("--line-orientation", choices=("horizontal", "vertical"), default="horizontal")
    parser.add_argument("--line-position", type=float, default=0.5,
                        help="Line coordinate as a fraction of frame height or width (default: 0.5)")
    parser.add_argument("--check", action="store_true", help="Check the runtime and load the local model without a video")
    parser.add_argument("--json-report", action="store_true", help="Emit a final machine-readable status line")
    args = parser.parse_args()
    if not args.check and args.input is None:
        parser.error("--input is required for processing.")
    if not 0 <= args.confidence <= 1:
        parser.error("--confidence must be between 0 and 1.")
    if args.imgsz <= 0:
        parser.error("--imgsz must be positive.")
    if args.frame_interval <= 0:
        parser.error("--frame-interval must be positive.")
    try:
        line = CountingLine(args.line_orientation, args.line_position) if args.track else None
    except ValueError as error:
        parser.error(str(error))
    if args.check and not args.weights.is_file():
        error_message = "YOLO26n weights are missing. Place yolo26n.pt in ai-engine/models."
        print(error_message, file=sys.stderr)
        if args.json_report:
            print(json.dumps({"error": error_message}))
        return 1

    try:
        thresholds = DensityThresholds(args.low_max, args.medium_max)
        if args.check:
            VehicleDetector(args.weights, args.confidence, args.imgsz)
            try:
                VehicleTracker()
                tracking = {"status": "ready"}
            except TrackingUnavailable as error:
                tracking = {"status": "unavailable", "error": str(error)}
                if args.track:
                    raise
            message = tracking.get("error", "ByteTrack initialized successfully.")
            print(json.dumps({"ready": True, "tracking": tracking}) if args.json_report
                  else f"YOLO26n loaded successfully. {message}")
            return 0
        run_dir = process_video(
            args.input, args.weights, args.confidence, args.imgsz, args.output_dir, thresholds, args.frame_interval, line,
            browser_preview=args.browser_preview,
        )
    except ModuleNotFoundError as error:
        public_error = f"Missing Python dependency ({error.name}). See README.md for setup."
        print(public_error, file=sys.stderr)
    except (VideoInputError, TrackingUnavailable) as error:
        public_error = str(error)
        print(f"Video processing failed: {error}", file=sys.stderr)
    except Exception as error:
        public_error = (
            "Unable to load YOLO26n. Check the local weights and Python dependencies."
            if args.check
            else "Video processing failed. Check the Python runtime, weights and video codec."
        )
        print(f"Video processing failed: {error}", file=sys.stderr)
    else:
        print(json.dumps({"run": run_dir.name}) if args.json_report else f"Run complete. Outputs saved to {run_dir}")
        return 0

    if args.json_report:
        print(json.dumps({"error": public_error}))
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
