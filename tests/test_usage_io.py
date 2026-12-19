"""Bound process I/O in an otherwise isolated Node process. Not an SSD wear estimate."""
import ctypes
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest


def transfer_counts(child):
    if sys.platform == "win32":
        # IO_COUNTERS has three operation counters followed by three byte counters.
        counters = (ctypes.c_ulonglong * 6)()
        if not ctypes.windll.kernel32.GetProcessIoCounters(ctypes.c_void_p(child._handle), counters):
            raise ctypes.WinError()
        return counters[3], counters[4]
    fields = dict(line.split(": ") for line in Path(f"/proc/{child.pid}/io").read_text().splitlines())
    return int(fields["rchar"]), int(fields["wchar"])


@unittest.skipUnless(sys.platform == "win32" or Path("/proc/self/io").exists(), "process I/O counters unavailable")
class UsageIO(unittest.TestCase):
    def test_incremental_append_and_idle(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Node unavailable")
        script = Path(__file__).with_name("usage-io-sample.mjs")
        with tempfile.TemporaryDirectory() as root, subprocess.Popen(
            [node, "--no-warnings", str(script), root],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0,
        ) as child:
            timer = threading.Timer(60, child.kill)
            timer.start()
            try:
                for label in (b"append", b"idle"):
                    self.assertEqual(child.stdout.readline().strip(), label)
                    r0, w0 = transfer_counts(child)
                    child.stdin.write(b"\n")
                    self.assertEqual(child.stdout.readline().strip(), b"done")
                    r1, w1 = transfer_counts(child)
                    child.stdin.write(b"\n")
                    # Includes pipe traffic and worker startup. Leave headroom for
                    # runtime variation, but catch multi-MiB rebuilds and scans.
                    if label == b"idle":
                        self.assertLess(r1-r0, 64*1024, "idle polls reread ledger contents")
                        self.assertLess(w1-w0, 16384, "idle polls rewrote a database page")
                    else:
                        self.assertLess(w1-w0, 1024*1024, "one request rebuilt historical records")
                self.assertEqual(child.wait(timeout=10), 0)
            finally:
                timer.cancel()
                if child.poll() is None:
                    child.kill()
                    child.wait()
