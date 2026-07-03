#!/usr/bin/env python3
"""
EchoSurf Server — Multi-tab, multi-project browser interface for terminal tools.
Works with Claude Code, Ollama, tgpt, or any CLI that reads stdin.
Projects saved to ~/.echosurf/projects.json

Made by Shubham (https://github.com/ShubhamDubeyy)
"""

import os, json, re, time, threading, uuid, subprocess, select, shlex
from pathlib import Path
from datetime import datetime, timezone
from flask import Flask, request, jsonify, send_from_directory
from flask_socketio import SocketIO, emit

# ─── Config ─────────────────────────────────────────────────────────────
APP_DIR = Path(__file__).parent.resolve()
CONFIG_DIR = Path.home() / ".echosurf"
PROJECTS_FILE = CONFIG_DIR / "projects.json"

# Default command. Override with ECHOSURF_CMD env var.
# Examples:
#   export ECHOSURF_CMD="claude --print --input-format stream-json --output-format stream-json --include-partial-messages --verbose"
#   export ECHOSURF_CMD="tgpt"
#   export ECHOSURF_CMD="ollama run llama3"
DEFAULT_CMD = os.environ.get(
    "ECHOSURF_CMD",
    "claude --print --input-format stream-json --output-format stream-json --include-partial-messages --verbose"
)

app = Flask(__name__, static_folder=str(APP_DIR / "static"), template_folder=str(APP_DIR / "static"))
app.config["SECRET_KEY"] = os.urandom(16).hex()
socketio = SocketIO(app, cors_allowed_origins="*", ping_timeout=30,
                    max_http_buffer_size=50 * 1024 * 1024,  # 50MB for images
                    manage_session=False)

# ─── Session ─────────────────────────────────────────────────────────────

class Session:
    """One conversation per tab. Spawns a CLI process and streams output."""

    def __init__(self, session_id: str, workdir: str, cmd: str = None):
        self.id = session_id
        self.workdir = workdir
        self.cmd = cmd or DEFAULT_CMD
        self.process = None
        self.running = False
        self.resume_id = None   # session_id from first invocation, used for --resume
        self.thread = None
        self.lock = threading.Lock()
        self.created_at = datetime.now(timezone.utc).isoformat()
        self.messages = []      # conversation history for context
        self._emit_active = True

    def start(self):
        if self.running:
            return
        self.running = True
        return True

    def _read_process(self, proc, sid):
        """Read JSON lines from process stdout, emit text deltas to client."""
        buf = b""
        while self.running:
            try:
                r, _, _ = select.select([proc.stdout], [], [], 0.1)
                if proc.stdout in r:
                    chunk = os.read(proc.stdout.fileno(), 8192)
                    if not chunk:
                        break
                    buf += chunk
                    while b"\n" in buf:
                        line, buf = buf.split(b"\n", 1)
                        self._handle_line(line.decode("utf-8", errors="replace").strip(), sid)
                if proc.poll() is not None:
                    remaining = proc.stdout.read()
                    if remaining:
                        buf += remaining
                    break
            except (OSError, ValueError):
                break
        if buf.strip():
            for line in buf.decode("utf-8", errors="replace").strip().split("\n"):
                self._handle_line(line.strip(), sid)
        self.running = False
        with self.lock:
            self.process = None

    def _handle_line(self, line: str, sid: str):
        """Parse a single JSON line from backend output."""
        if not line:
            return
        try:
            obj = json.loads(line)
        except json.JSONDecodeError:
            return

        msg_type = obj.get("type", "")

        if msg_type == "system" and obj.get("subtype") == "init":
            self.resume_id = obj.get("session_id", self.resume_id)
            return

        if msg_type == "stream_event":
            event = obj.get("event", {})
            if event.get("type") == "content_block_delta":
                delta = event.get("delta", {})
                if delta.get("type") == "text_delta":
                    text = delta.get("text", "")
                    if text and self._emit_active:
                        socketio.emit("out", {"sid": sid, "text": text})

        if msg_type == "assistant":
            message = obj.get("message", {})
            content = message.get("content", [])
            for block in content:
                if block.get("type") == "text":
                    self.messages.append({"role": "assistant", "content": block.get("text", "")})
                elif block.get("type") == "tool_use":
                    self.messages.append({"role": "assistant", "content": "[Tool: %s]" % block.get("name", "?")})

    def write(self, text: str, images: list = None):
        """Send user input by spawning CLI with stream-json input.
        images: optional list of {data: base64_string, media_type: str}"""
        if not self.running:
            return False

        with self.lock:
            self._emit_active = False
            if self.process:
                try:
                    self.process.kill()
                    self.process.wait(timeout=1)
                except Exception:
                    pass
                self.process = None
            if self.thread and self.thread.is_alive():
                self.thread.join(timeout=2)
            self._emit_active = True

            msg = self._build_message(text, images or [])
            json_input = json.dumps(msg) + "\n"

            env = os.environ.copy()
            env["TERM"] = "dumb"

            cmd_parts = shlex.split(self.cmd)

            # Images require a vision-capable model
            if images:
                cmd_parts.extend(["--model", os.environ.get("ECHOSURF_VISION_MODEL", "sonnet")])
            if self.resume_id:
                cmd_parts.extend(["--resume", self.resume_id])

            wd = str(Path(self.workdir).expanduser().resolve())

            try:
                proc = subprocess.Popen(
                    cmd_parts,
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.DEVNULL,
                    cwd=wd,
                    env=env,
                    text=False,
                )
                try:
                    proc.stdin.write(json_input.encode("utf-8"))
                    proc.stdin.close()
                except BrokenPipeError:
                    pass

                self.process = proc
                self.thread = threading.Thread(
                    target=self._read_process, args=(proc, self.id), daemon=True
                )
                self.thread.start()
                return True
            except Exception as e:
                print("[EchoSurf] Error spawning process: %s" % e)
                socketio.emit("out", {"sid": self.id, "text": "[Error] Failed to run command\n"})
                self.running = False
                return False

    def _build_message(self, text: str, images: list) -> dict:
        """Build a stream-json user message with optional image blocks."""
        import base64 as b64
        content = []
        for img in images:
            data = img.get("data", "")
            media = img.get("media_type", "image/png")
            if not media or not media.startswith("image/"):
                media = "image/png"
            if not data:
                continue
            try:
                decoded = b64.b64decode(data, validate=True)
                print("[EchoSurf] Image: %s, size=%d bytes (%d b64 chars)" % (media, len(decoded), len(data)))
            except Exception as e:
                print("[EchoSurf] Invalid base64 image data: %s" % e)
                continue
            content.append({
                "type": "image",
                "source": {
                    "type": "base64",
                    "media_type": media,
                    "data": data,
                },
            })
        if text.strip():
            content.append({"type": "text", "text": text})
        elif not content:
            content.append({"type": "text", "text": ""})

        return {
            "type": "user",
            "message": {
                "role": "user",
                "content": content,
            },
        }

    def stop(self):
        """Kill process and clean up."""
        self.running = False
        with self.lock:
            if self.process:
                try:
                    self.process.kill()
                    self.process.wait(timeout=1)
                except Exception:
                    pass
                self.process = None
        self.resume_id = None

    def to_dict(self):
        return {
            "id": self.id,
            "workdir": self.workdir,
            "cmd": self.cmd,
            "running": self.running,
            "created_at": self.created_at,
        }


# ─── Session Registry ───────────────────────────────────────────────────
sessions: dict[str, Session] = {}
sessions_lock = threading.Lock()


def get_or_create_session(sid: str, workdir: str = None, cmd: str = None) -> Session:
    with sessions_lock:
        if sid not in sessions or not sessions[sid].running:
            wd = workdir or str(Path.home())
            sessions[sid] = Session(sid, wd, cmd)
            sessions[sid].start()
        return sessions[sid]


# ─── Project Persistence ────────────────────────────────────────────────
def load_projects() -> dict:
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    if PROJECTS_FILE.exists():
        try:
            return json.loads(PROJECTS_FILE.read_text())
        except Exception:
            pass
    return {"projects": [], "last_open": None}


def save_projects(data: dict):
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    PROJECTS_FILE.write_text(json.dumps(data, indent=2))


# ─── Static ─────────────────────────────────────────────────────────────
@app.route("/")
def index():
    return send_from_directory(str(APP_DIR / "static"), "index.html")


# ─── File API ───────────────────────────────────────────────────────────
@app.route("/api/file/read")
def read_file():
    p = Path(request.args.get("path", "")).expanduser().resolve()
    allowed = str(p).startswith(str(Path.home())) or str(p).startswith("/home/")
    if not allowed:
        return jsonify({"error": "denied"}), 403
    try:
        return jsonify({"path": str(p), "content": p.read_text()})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── Project API ────────────────────────────────────────────────────────
@app.route("/api/projects", methods=["GET"])
def list_projects():
    return jsonify(load_projects())


@app.route("/api/projects", methods=["POST"])
def save_project():
    data = load_projects()
    body = request.get_json() or {}
    proj = {
        "id": body.get("id") or uuid.uuid4().hex[:8],
        "name": body.get("name", "Untitled"),
        "workdir": body.get("workdir", str(Path.home())),
        "tabs": body.get("tabs", []),
        "lastOpened": datetime.now(timezone.utc).isoformat(),
    }
    data["projects"] = [p for p in data["projects"] if p["id"] != proj["id"]]
    data["projects"].insert(0, proj)
    data["last_open"] = proj["id"]
    save_projects(data)
    return jsonify(proj)


@app.route("/api/projects/<pid>", methods=["DELETE"])
def delete_project(pid):
    data = load_projects()
    data["projects"] = [p for p in data["projects"] if p["id"] != pid]
    if data["last_open"] == pid:
        data["last_open"] = data["projects"][0]["id"] if data["projects"] else None
    save_projects(data)
    return jsonify({"ok": True})


@app.route("/api/projects/<pid>/tabs", methods=["POST"])
def add_tab(pid):
    data = load_projects()
    body = request.get_json() or {}
    for p in data["projects"]:
        if p["id"] == pid:
            tab = {
                "id": uuid.uuid4().hex[:6],
                "name": body.get("name", "New Tab"),
                "workdir": body.get("workdir", p.get("workdir", str(Path.home()))),
                "createdAt": datetime.now(timezone.utc).isoformat(),
            }
            p.setdefault("tabs", []).append(tab)
            p["lastOpened"] = datetime.now(timezone.utc).isoformat()
            save_projects(data)
            return jsonify(tab)
    return jsonify({"error": "not found"}), 404


# ─── Session API ────────────────────────────────────────────────────────
@app.route("/api/sessions", methods=["GET"])
def list_sessions():
    with sessions_lock:
        return jsonify([s.to_dict() for s in sessions.values() if s.running])


# ─── WebSocket ──────────────────────────────────────────────────────────
@socketio.on("connect")
def on_connect():
    emit("ready", {"msg": "connected"})


@socketio.on("start")
def on_start(data):
    """Start a session for a tab."""
    sid = data.get("sid", "default")
    workdir = data.get("workdir", str(Path.home()))
    cmd = data.get("cmd")
    s = get_or_create_session(sid, workdir, cmd)
    emit("status", s.to_dict())


@socketio.on("input")
def on_input(data):
    """Send user input to a specific tab's session."""
    sid = data.get("sid", "default")
    text = data.get("text", "")
    images = data.get("images", [])
    workdir = data.get("workdir")
    cmd = data.get("cmd")
    s = get_or_create_session(sid, workdir, cmd)
    s.write(text, images)


@socketio.on("interrupt")
def on_interrupt(data):
    sid = data.get("sid", "default")
    with sessions_lock:
        if sid in sessions:
            sessions[sid].stop()
            wd = sessions[sid].workdir
            cmd = sessions[sid].cmd
            sessions[sid] = Session(sid, wd, cmd)
            sessions[sid].start()


@socketio.on("stop")
def on_stop(data):
    sid = data.get("sid", "default")
    with sessions_lock:
        if sid in sessions:
            sessions[sid].stop()
            del sessions[sid]
    emit("dead", {"sid": sid})


@socketio.on("restart")
def on_restart(data):
    sid = data.get("sid", "default")
    workdir = data.get("workdir")
    cmd = data.get("cmd")
    with sessions_lock:
        if sid in sessions:
            sessions[sid].stop()
            del sessions[sid]
    s = get_or_create_session(sid, workdir, cmd)
    emit("status", s.to_dict())


# ─── Main ───────────────────────────────────────────────────────────────
def main():
    import argparse
    p = argparse.ArgumentParser(description="EchoSurf Server")
    p.add_argument("--port", type=int, default=8787, help="Port (default: 8787)")
    p.add_argument("--host", default="127.0.0.1", help="Bind address")
    p.add_argument("--cmd", default=None, help="CLI command to run (overrides ECHOSURF_CMD)")
    p.add_argument("--no-browser", action="store_true")
    args = p.parse_args()

    if args.cmd:
        os.environ["ECHOSURF_CMD"] = args.cmd

    print(f"""
╔════════════════════════════════════════════════════════╗
║                  EchoSurf v0.1.0                        ║
║     Multi-tab browser interface for terminal tools     ║
║                                                        ║
║  Server:  http://{args.host}:{args.port}                      ║
║  Config:  {PROJECTS_FILE}
║  Command: {shlex.split(DEFAULT_CMD)[0]:<20}                       ║
║                                                        ║
║  Made by Shubham                                       ║
║  github.com/ShubhamDubeyy/echosurf                     ║
╚════════════════════════════════════════════════════════╝
""")
    if not args.no_browser:
        import webbrowser
        threading.Timer(1.0, lambda: webbrowser.open(f"http://{args.host}:{args.port}")).start()

    socketio.run(app, host=args.host, port=args.port, allow_unsafe_werkzeug=True)


if __name__ == "__main__":
    main()
