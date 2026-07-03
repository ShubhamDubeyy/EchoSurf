# 🌊 EchoSurf

**Multi-tab, multi-project browser interface for terminal tools** — wrap Claude Code, Ollama, tgpt, or any CLI in a clean web GUI.

<p align="center">
  <img src="https://img.shields.io/badge/python-3.8+-blue" alt="Python">
  <img src="https://img.shields.io/badge/any%20CLI-compatible-green" alt="Any CLI">
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License">
</p>

<p align="center"><strong>Made by Shubham</strong> — <a href="https://github.com/ShubhamDubeyy">github.com/ShubhamDubeyy</a></p>

---

## Features

- **Multi-tab sessions** — run multiple independent conversations side by side
- **Project management** — save/switch between workspaces with different tabs and directories
- **Chat sidebar** — browse conversations, collapsible panel
- **Image support** — paste screenshots or upload images; auto-switches to vision model
- **Diff panel** — view code changes inline with accept/reject
- **Keyboard shortcuts** — `Ctrl+T` new tab, `Ctrl+W` close, `Ctrl+B` sidebar, `Ctrl+Shift+I` attach image
- **Clean UI** — warm light theme, pill inputs, card-style messages
- **Any CLI** — works with Claude Code, Ollama, tgpt, or any custom script

## Screenshots

```
┌──────────────────────────────────────────────────────────┐
│ ☰ 🌊 EchoSurf     [Main] [+]    📁 Demo ▼  📁+ 💾 ◫ 🧹 │
├────────┬─────────────────────────────────────┬───────────┤
│ CHATS  │  Main                                │  Review   │
│ [+ ]   │  /home/kali                          │           │
│        │                                      │           │
│ 💬 Main│  Enter send  Shift+Enter newline     │           │
│ active │  Ctrl+C interrupt  Ctrl+T tab        │           │
│        │                                      │           │
│ ───────│  ┌──────────────────────────────┐   │           │
│ 📁 New │  │ Message…                 🖼 ↑  │   │           │
│ Project│  └──────────────────────────────┘   │           │
└────────┴─────────────────────────────────────┴───────────┘
```

## Quick Start

### Prerequisites

- **Python 3.8+**
- **A terminal tool** — Claude Code, Ollama, tgpt, or any CLI that reads stdin

### Install

```bash
git clone https://github.com/ShubhamDubeyy/echosurf.git
cd echosurf
pip install -r requirements.txt
```

### Launch

```bash
python3 server.py
# Or use the launcher:
./launch.sh
```

Opens automatically at **http://127.0.0.1:8787**

### CLI Options

```
python3 server.py --port 8787 --host 127.0.0.1        # default
python3 server.py --port 3000 --host 0.0.0.0          # expose on network
python3 server.py --no-browser                         # don't auto-open
python3 server.py --cmd "your-tool --flags"            # override the CLI command
```

### Environment Variables

| Variable | Default | Description |
|---|---|---|
| `ECHOSURF_CMD` | `claude --print ...` | CLI command to run for each message |
| `ECHOSURF_PORT` | `8787` | Server port |
| `ECHOSURF_VISION_MODEL` | `sonnet` | Model for image messages (Claude backend) |

## How It Works

EchoSurf spawns your CLI tool for each message. With Claude Code, it uses `--print` mode and `stream-json` format for clean, structured output without TUI noise.

- **Text messages** → sent as plain text via stdin
- **Images** → encoded as base64 content blocks, auto-switches to vision model
- **Conversation continuity** → `--resume` flag maintains context across messages
- **Multi-tab** → each tab gets its own session with independent context

## Architecture

```
Browser (HTML/CSS/JS)
    ↕ WebSocket (Socket.IO)
Flask Server (server.py)
    ↕ subprocess + stdin/stdout
Your CLI Tool
```

## Project Structure

```
echosurf/
├── server.py           # Flask + Socket.IO server
├── launch.sh           # Quick launcher script
├── requirements.txt    # Python dependencies
├── static/
│   ├── index.html      # Single-page app shell
│   ├── css/
│   │   └── style.css   # Clean minimal light theme
│   └── js/
│       └── app.js      # Client-side logic (tabs, sidebar, images)
└── README.md
```

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+T` | New tab |
| `Ctrl+W` | Close tab |
| `Ctrl+B` | Toggle sidebar |
| `Ctrl+S` | Save project |
| `Ctrl+L` | Clear messages |
| `Ctrl+Shift+N` | New project |
| `Ctrl+Shift+I` | Attach image |
| `Ctrl+\` | Toggle diff panel |
| `Ctrl+Tab` | Next tab |
| `Ctrl+Shift+Tab` | Previous tab |
| `Alt+1-9` | Jump to tab |
| `Enter` | Send message |
| `Shift+Enter` | New line |
| `Ctrl+C` | Interrupt |

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

MIT — use it, modify it, share it. Credit appreciated but not required.

---

<p align="center">
  <strong>Made with ❤️ by Shubham</strong><br>
  <a href="https://github.com/ShubhamDubeyy">github.com/ShubhamDubeyy</a>
</p>
