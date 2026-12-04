import os
import subprocess
import sys
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[2]


def test_public_app_requires_a_secret_key():
    environment = os.environ.copy()
    environment["SERVE_FRONTEND"] = "true"
    environment.pop("MEDISTOCKIQ_SECRET_KEY", None)

    result = subprocess.run(
        [sys.executable, "-c", "import backend.auth"],
        cwd=PROJECT_ROOT,
        env=environment,
        capture_output=True,
        text=True,
        check=False,
    )

    assert result.returncode != 0
    assert "MEDISTOCKIQ_SECRET_KEY must be set" in result.stderr
