import os
import shutil
from pathlib import Path


def sumo_binary(name: str) -> str:
    home = os.environ.get("SUMO_HOME")
    if home:
        candidate = Path(home) / "bin" / (name + ".exe" if os.name == "nt" else name)
        if candidate.is_file():
            return str(candidate.resolve())
    binary = shutil.which(name)
    if binary:
        return binary
    raise FileNotFoundError(f"{name} was not found under SUMO_HOME or on PATH.")
