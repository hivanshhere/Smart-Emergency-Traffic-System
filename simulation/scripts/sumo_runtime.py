import os
import shutil
import subprocess
import sys
from contextlib import contextmanager, suppress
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


def show_windows_gui(pid):
    from ctypes import WINFUNCTYPE, byref, windll
    from ctypes import wintypes as win

    user32 = windll.user32
    scan = WINFUNCTYPE(win.BOOL, win.HWND, win.LPARAM)
    user32.EnumWindows.argtypes = (scan, win.LPARAM)
    user32.GetWindowThreadProcessId.argtypes = (win.HWND, win.LPDWORD)
    user32.GetWindowTextLengthW.argtypes = (win.HWND,)
    user32.ShowWindowAsync.argtypes = (win.HWND, win.INT)
    user32.SetWindowPos.argtypes = (win.HWND, win.HWND, win.INT, win.INT, win.INT, win.INT, win.UINT)
    user32.SetForegroundWindow.argtypes = (win.HWND,)

    @scan
    def show(window, _):
        owner = win.DWORD()
        user32.GetWindowThreadProcessId(window, byref(owner))
        if owner.value != pid or not user32.GetWindowTextLengthW(window):
            return True
        user32.ShowWindowAsync(window, 3)  # SW_SHOWMAXIMIZED
        # Show this window at the top of the normal stack without making it always-on-top.
        user32.SetWindowPos(window, None, 0, 0, 0, 0, 0x53)  # SHOWWINDOW, NOACTIVATE, NOMOVE, NOSIZE
        user32.SetForegroundWindow(window)
        return False

    user32.EnumWindows(show, 0)


@contextmanager
def live_sumo(command, directory, gui):
    from sumolib.miscutils import getFreeSocketPort
    from traci import connect
    from traci.exceptions import FatalTraCIError, TraCIException

    port = getFreeSocketPort()
    startup = None
    if gui and os.name == "nt":
        startup = subprocess.STARTUPINFO()
        startup.dwFlags |= subprocess.STARTF_USESHOWWINDOW
        startup.wShowWindow = 3  # SW_SHOWMAXIMIZED
    process = subprocess.Popen([*command, "--remote-port", str(port)], cwd=directory,
                               stdout=sys.stderr, startupinfo=startup)
    connection = None
    try:
        try:
            connection = connect(port=port, host="127.0.0.1", proc=process, numRetries=20, waitBetweenRetries=0.25)
        except (FatalTraCIError, TraCIException) as error:
            raise RuntimeError(f"TraCI could not start {'SUMO-GUI' if gui else 'SUMO'}: {error}") from error
        if startup is not None:
            show_windows_gui(process.pid)
        yield connection
    finally:
        if connection is not None and process.poll() is None:
            with suppress(FatalTraCIError, TraCIException, OSError):
                connection.close(wait=False)
        try:
            process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            process.terminate()
            try:
                process.wait(timeout=2)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
