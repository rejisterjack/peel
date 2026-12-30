"""Load a temporary Peel add-on and use Firefox's native shortcut dispatch."""
import http.server
import json
from pathlib import Path
import queue
import socket
import subprocess
import tempfile
import threading
import time

events = queue.Queue()
fixture = b"""<!DOCTYPE html><html lang="en"><title>Peel fixture</title>
<body><main><h1>Peel</h1><button>Submit</button></main>
<script>
let last = "";
setInterval(() => {
  const state = document.getElementById("fdh-overlay-container")?.shadowRoot?.querySelectorAll(".fdh-dom-outline").length ?? 0;
  if (last !== state) {
    last = state;
    fetch('/state/' + state);
  }
}, 50);
</script></body></html>"""


class Fixture(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/state/"):
            events.put(int(self.path.split("/")[-1]))
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(fixture if self.path == "/" else b"")


def read_frame(reader):
    length = bytearray()
    while (byte := reader.read(1)) != b":":
        if not byte or not byte.isdigit():
            raise ValueError("Firefox closed the debug connection")
        length.extend(byte)
    return json.loads(reader.read(int(length)))


def install(sock):
    reader = sock.makefile("rb")
    read_frame(reader)  # handshake
    def request(target, method, **kwargs):
        data = json.dumps({"to": target, "type": method, **kwargs}).encode()
        sock.sendall(str(len(data)).encode() + b":" + data)
        while True:
            frame = read_frame(reader)
            if frame.get("from") == target:
                if frame.get("error"):
                    raise RuntimeError(frame)
                return frame

    actor = request("root", "getRoot")["addonsActor"]
    request(actor, "installTemporaryAddon", addonPath="/tmp/peel.xpi", openDevTools=False)
    addons = request("root", "listAddons")["addons"]
    peel = next(a for a in addons if a["id"] == "peel@rejisterjack.com")
    print("Installed", peel["id"], flush=True)


def check():
    for _ in range(100):
        try:
            sock = socket.create_connection(("127.0.0.1", 18178), 8)
            break
        except ConnectionRefusedError:
            time.sleep(0.1)
    else:
        raise RuntimeError("Firefox debugger did not start")
    with sock:
        install(sock)
        assert events.get(timeout=8) == 0
        time.sleep(1.2)
        window = subprocess.check_output(
            ["xdotool", "search", "--onlyvisible", "--name", "Peel fixture"]
        ).splitlines()[0]
        subprocess.run(["xdotool", "windowfocus", window], check=True)
        for key, expected in [("d", 3), ("0", 0)]:
            subprocess.run(["xdotool", "key", "--clearmodifiers", "--delay", "90", "alt+shift+" + key], check=True)
            actual = events.get(timeout=8)
            print("Outlines after", key, actual, flush=True)
            assert actual == expected, (actual, expected)


with tempfile.TemporaryDirectory() as tmp:
    prefs = {
        "browser.startup.homepage_override.mstone": "ignore",
        "browser.aboutwelcome.enabled": False,
        "browser.shell.checkDefaultBrowser": False,
        "browser.tabs.warnOnClose": False,
        "devtools.debugger.remote-enabled": True,
        "devtools.debugger.force-local": True,
        "devtools.debugger.prompt-connection": False,
        "devtools.chrome.enabled": True,
        "datareporting.policy.dataSubmissionEnabled": False,
    }
    Path(tmp, "user.js").write_text("".join(
        f'user_pref("{key}", {json.dumps(value)});\n' for key, value in prefs.items()
    ))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 18179), Fixture) as httpd:
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        subprocess.run(["firefox-esr", "--version"], check=True)
        browser = subprocess.Popen(["firefox-esr", "-no-remote", "-profile", tmp,
            "-start-debugger-server", "18178", "http://127.0.0.1:18179/"])
        try:
            check()
        finally:
            browser.terminate()
            browser.wait(timeout=8)
