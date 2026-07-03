# 🌊 EchoSurf

**Multi-tab, multi-project browser interface for any terminal AI assistant** — Claude, ChatGPT CLI, Ollama, tgpt, or your own scripts. A clean, minimal web GUI that wraps any command-line tool.

<p align="center">
  <img src="https://img.shields.io/badge/python-3.8+-blue" alt="Python">
  <img src="https://img.shields.io/badge/any%20CLI-compatible-green" alt="Any CLI">
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License">
</p>

<p align="center"><strong>Made by Shubham</strong> — <a href="https://github.com/ShubhamDubeyy">github.com/ShubhamDubeyy</a></p>

---

## What is EchoSurf?

EchoSurf gives any terminal AI tool a clean browser-based GUI. It spawns your CLI of choice in the background, streams its output to the browser in real time, and lets you manage multiple conversations in tabs — with project switching, image paste, keyboard shortcuts, and a collapsible chat sidebar.

Think of it as a universal browser shell for AI assistants.

### Why not just use the terminal?

- **Tabs** — run multiple independent conversations side by side
- **Projects** — save and switch between workspaces (different directories, different contexts)
- **History** — scroll through past messages like a chat app
- **Images** — paste screenshots or upload images directly
- **Keyboard-driven** — full shortcut coverage, vim-style
- **Diff panel** — code changes surfaced and reviewed inline

---

## Features

| Feature | Description |
|---|---|
| 🔀 **Multi-tab sessions** | Independent conversations in parallel tabs |
| 📁 **Project management** | Save/switch workspaces with different directories |
| 📜 **Chat sidebar** | Browse and switch conversations, collapsible panel |
| 🖼️ **Image support** | Paste screenshots or upload images (base64 to CLI) |
| 📊 **Diff viewer** | Inline diff panel for code changes with accept/reject |
| ⌨️ **Keyboard shortcuts** | Full coverage — `Ctrl+T` tab, `Ctrl+W` close, `Ctrl+B` sidebar, etc. |
| 🎨 **Clean UI** | Warm minimal light theme, responsive layout |
| 🔧 **Any CLI** | Works with Claude, ChatGPT, Ollama, tgpt, custom scripts |

---

## Quick Start

### Prerequisites

- **Python 3.8+**
- **pip** (Python package manager)
- **A terminal AI tool** — any CLI that accepts stdin and writes to stdout

### 1. Clone the repo

```bash
git clone https://github.com/ShubhamDubeyy/echosurf.git
cd echosurf
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Install an AI CLI (pick one)

**Option A: Claude Code** (recommended for best experience)
```bash
npm install -g @anthropic-ai/claude-code
# Authenticate:
claude
```

**Option B: Ollama** (free, local, open-source)
```bash
curl -fsSL https://ollama.com/install.sh | sh
ollama pull llama3.2
```

**Option C: tgpt** (free ChatGPT via terminal)
```bash
curl -sSL https://raw.githubusercontent.com/aandrew-me/tgpt/main/install | bash
```

**Option D: Anything else** — if it reads stdin and prints to stdout, it works.

### 4. Launch EchoSurf

```bash
python3 server.py
# Or:
./launch.sh
```

Opens automatically at **http://127.0.0.1:8787**

---

## Configuration

### Choosing your CLI backend

By default, EchoSurf uses `claude`. To use a different tool, set the `ECHOSURF_CMD` environment variable:

```bash
# Use Claude (default)
export ECHOSURF_CMD="claude --print --input-format stream-json --output-format stream-json --include-partial-messages --verbose"

# Use Ollama with Llama 3
export ECHOSURF_CMD="ollama run llama3.2"

# Use tgpt (ChatGPT terminal)
export ECHOSURF_CMD="tgpt"

# Use a custom script
export ECHOSURF_CMD="python3 my-ai-wrapper.py"
```

Add your preferred command to `~/.bashrc` or `~/.zshrc` to make it permanent.

### CLI options

```
python3 server.py --port 8787 --host 127.0.0.1        # default
python3 server.py --port 3000 --host 0.0.0.0          # expose on network
python3 server.py --no-browser                         # don't auto-open browser
python3 server.py --cmd "ollama run llama3.2"          # override CLI for this run
```

### Environment variables

| Variable | Default | Description |
|---|---|---|
| `ECHOSURF_CMD` | `claude --print ...` | The CLI command EchoSurf runs for each message |
| `ECHOSURF_PORT` | `8787` | Server port |
| `ECHOSURF_VISION_MODEL` | `sonnet` | Model used when images are attached (Claude backend only) |
| `CLAUDE_BIN` | `/usr/local/bin/claude` | Path to Claude binary (legacy fallback) |

---

## How It Works

EchoSurf is a Flask + Socket.IO web server that spawns your configured CLI as a subprocess for each message:

1. You type a message in the browser and press Enter
2. The browser sends it to EchoSurf via WebSocket
3. EchoSurf spawns your CLI tool (e.g., `claude`, `ollama`, `tgpt`) with the message as stdin
4. The CLI's stdout is streamed back to the browser in real time via WebSocket
5. Markdown in the output is rendered with syntax highlighting

```
Browser (HTML/CSS/JS)
    ↕ WebSocket (Socket.IO)
Flask Server (server.py)
    ↕ subprocess stdin/stdout
Your AI CLI (claude / ollama / tgpt / ...)
    ↕ API (Anthropic / Ollama / OpenAI / ...)
AI Model
```

### With Claude specifically

When using Claude as the backend, EchoSurf supports:
- **Streaming deltas** — text appears token by token (via `stream-json` output format)
- **Session resume** — conversation context is maintained across messages (via `--resume`)
- **Vision models** — images auto-switch to a vision-capable model
- **Permission prompts** — interactive `(y/n/a/q)` prompts are surfaced as clickable buttons

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Enter` | Send message |
| `Shift+Enter` | New line |
| `Ctrl+T` | New tab |
| `Ctrl+W` | Close current tab |
| `Ctrl+B` | Toggle sidebar |
| `Ctrl+S` | Save current project |
| `Ctrl+L` | Clear messages in current tab |
| `Ctrl+\` | Toggle diff/review panel |
| `Ctrl+Shift+N` | New project |
| `Ctrl+Shift+I` | Attach image |
| `Ctrl+Tab` | Next tab |
| `Ctrl+Shift+Tab` | Previous tab |
| `Alt+1` — `Alt+9` | Jump to tab by number |
| `Ctrl+C` | Interrupt running AI |
| `↑` / `↓` | Browse input history |

---

## Project Structure

```
echosurf/
├── server.py              # Flask + Socket.IO server
├── launch.sh              # Quick launcher script
├── requirements.txt       # Python dependencies
├── README.md              # This file
├── .gitignore
└── static/
    ├── index.html         # Single-page app shell
    ├── css/
    │   └── style.css      # Clean minimal light theme
    └── js/
        └── app.js         # Client-side logic (tabs, sidebar, images)
```

---

## Usage Examples

### Daily driver with Claude

```bash
# Terminal 1: Start EchoSurf
export ECHOSURF_CMD="claude --print --input-format stream-json --output-format stream-json --include-partial-messages --verbose"
python3 server.py

# Now open http://127.0.0.1:8787
# Create tabs for different projects, paste screenshots, browse history
```

### Local-only with Ollama

```bash
# Make sure Ollama is running
ollama serve &

# Start EchoSurf with Llama
python3 server.py --cmd "ollama run llama3.2"
```

### Network-accessible server

```bash
# Expose on your local network (e.g., for a tablet or second machine)
python3 server.py --host 0.0.0.0 --port 8787
# Access from other devices at http://<your-ip>:8787
```

### Custom AI wrapper

```bash
# Create a wrapper script at ~/bin/my-ai:
#!/bin/bash
# my-ai: wraps any model with a simple interface
echo "Processing: $(cat)" >&2
claude --print --input-format stream-json --output-format stream-json --include-partial-messages --verbose

# Use it:
export ECHOSURF_CMD="$HOME/bin/my-ai"
python3 server.py
```

---

## Troubleshooting

### "Command not found" error

Make sure your AI CLI is installed and in your `$PATH`:
```bash
which claude        # or: which ollama, which tgpt
```

Set `ECHOSURF_CMD` to the full path if needed:
```bash
export ECHOSURF_CMD="/home/kali/.npm-global/bin/claude --print --input-format stream-json --output-format stream-json --include-partial-messages --verbose"
```

### No output appears

Some CLIs buffer output. Try:
- **Claude**: use `--print` mode (streams output instead of TUI)
- **Ollama**: output is line-buffered by default — works fine
- **Custom scripts**: make sure they flush stdout (`sys.stdout.flush()` in Python, `setbuf(stdout, NULL)` in C)

### Port already in use

```bash
# Kill whatever is on port 8787
kill $(lsof -t -i:8787)
# Or use a different port
python3 server.py --port 3000
```

### Images not working

Image support depends on the CLI backend:
- **Claude**: fully supported — images are sent as base64 content blocks, model auto-switches to vision
- **Other CLIs**: images are appended as base64 text descriptions — depends on whether your CLI understands that format

---

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Make your changes
4. Submit a pull request

---

## License

MIT — use it, modify it, share it freely.

---

<p align="center">
  <strong>Made with ❤️ by Shubham</strong><br>
  <a href="https://github.com/ShubhamDubeyy">github.com/ShubhamDubeyy</a>
</p>
