#!/bin/bash
# EchoSurf Launcher
# Opens the multi-tab AI assistant browser interface

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="${ECHOSURF_PORT:-8787}"

cd "$SCRIPT_DIR"

echo "╔════════════════════════════════════╗"
echo "║       EchoSurf v0.1.0              ║"
echo "║   Multi-tab AI browser interface   ║"
echo "╚════════════════════════════════════╝"
echo ""
echo "  Starting server..."
echo "  URL:     http://127.0.0.1:$PORT"
echo ""
echo "  Made by Shubham"
echo "  github.com/ShubhamDubeyy/echosurf"
echo ""

python3 server.py --port "$PORT" "$@"
