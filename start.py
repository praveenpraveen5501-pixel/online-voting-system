import os
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path


ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "online-voting-system-backend"
FRONTEND = ROOT / "online-voting-system-frontend"
APP_URL = "http://localhost:3000"
HEALTH_URL = "http://127.0.0.1:5000/api/health"


def wait_until_ready(url, timeout_seconds=30):
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as response:
                if 200 <= response.status < 400:
                    return True
        except Exception:
            pass
        time.sleep(0.25)
    return False


def main():
    processes = []

    try:
        processes.append(
            subprocess.Popen(
                [sys.executable, "run.py"],
                cwd=BACKEND,
                env=os.environ.copy(),
            )
        )

        npm_command = "npm.cmd" if os.name == "nt" else "npm"
        processes.append(
            subprocess.Popen(
                [npm_command, "run", "dev"],
                cwd=FRONTEND,
                env=os.environ.copy(),
            )
        )

        if not wait_until_ready(HEALTH_URL):
            raise RuntimeError("Backend did not start at http://127.0.0.1:5000")
        if not wait_until_ready(APP_URL):
            raise RuntimeError("Frontend did not start at " + APP_URL)

        print("\nOnline Voting System is ready:")
        print(APP_URL)
        webbrowser.open(APP_URL)

        while all(process.poll() is None for process in processes):
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nStopping the Online Voting System...")
    except RuntimeError as error:
        print("Unable to start: " + str(error), file=sys.stderr)
        return 1
    finally:
        for process in processes:
            if process.poll() is None:
                process.terminate()

        for process in processes:
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
