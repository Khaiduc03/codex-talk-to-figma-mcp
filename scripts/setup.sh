#!/bin/bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOCAL_SERVER_PATH="$REPO_ROOT/dist/server.js"

yarn install

if [ ! -f "$LOCAL_SERVER_PATH" ]; then
  echo "dist/server.js not found, building project..."
  yarn build
fi

if [ "${USE_PUBLISHED_MCP:-0}" = "1" ]; then
  MCP_CONFIG='{
  "mcpServers": {
    "TalkToFigma": {
      "command": "yarn",
      "args": [
        "dlx",
        "codex-talk-to-figma-mcp@latest"
      ]
    }
  }
}'
  echo "Using published MCP package (USE_PUBLISHED_MCP=1)."
else
  MCP_CONFIG="$(cat <<EOF
{
  "mcpServers": {
    "TalkToFigma": {
      "command": "node",
      "args": [
        "$LOCAL_SERVER_PATH"
      ]
    }
  }
}
EOF
)"
  echo "Using local MCP server path: $LOCAL_SERVER_PATH"
fi

# Codex: write .codex/mcp.json
mkdir -p "$REPO_ROOT/.codex"
echo "$MCP_CONFIG" > "$REPO_ROOT/.codex/mcp.json"
echo "✓ Codex MCP config written to .codex/mcp.json"

# Claude Code: write .mcp.json in project root
echo "$MCP_CONFIG" > "$REPO_ROOT/.mcp.json"
echo "✓ Claude Code MCP config written to .mcp.json"
