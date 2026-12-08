#!/usr/bin/env bash
set -Eeuo pipefail
set +x

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
PROFILE="adriatec-mcp-bridge"
CONFIG_PATH="${ADRIATEC_MCP_CONFIG:-$HOME/.config/adriatec-mcp-bridge/config.json}"

if ! command -v tunnel-client >/dev/null 2>&1; then
  echo "OpenAI tunnel-client was not found on PATH."
  echo "Install it from the official OpenAI Platform tunnel settings, then run this script again."
  exit 1
fi

if [[ ! -f "$CONFIG_PATH" ]]; then
  echo "Local Bridge config not found: $CONFIG_PATH"
  echo "Run 'npm run setup' first and select only the folders you want to share."
  exit 1
fi

read -r -p "Your OpenAI tunnel ID: " TUNNEL_ID
if [[ ! "$TUNNEL_ID" =~ ^tunnel_[A-Za-z0-9_-]+$ ]]; then
  echo "The tunnel ID format does not look valid."
  exit 1
fi

read -r -s -p "Your OpenAI runtime API key (input hidden): " CONTROL_PLANE_API_KEY
echo
if [[ -z "$CONTROL_PLANE_API_KEY" ]]; then
  echo "A runtime API key is required."
  exit 1
fi

export CONTROL_PLANE_API_KEY
export ADRIATEC_MCP_CONFIG="$CONFIG_PATH"

MCP_COMMAND="node \"$PROJECT_DIR/src/server.js\""

echo
echo "Creating local profile '$PROFILE'..."
tunnel-client init \
  --sample sample_mcp_stdio_local \
  --profile "$PROFILE" \
  --tunnel-id "$TUNNEL_ID" \
  --mcp-command "$MCP_COMMAND"

echo
echo "Checking tunnel and MCP server configuration..."
tunnel-client doctor --profile "$PROFILE" --explain

echo
echo "Generating your personal ChatGPT web setup prompt..."
node "$PROJECT_DIR/scripts/generate-chatgpt-prompt.js" "$TUNNEL_ID"

echo
echo "Starting the private Secure MCP Tunnel. Keep this process running while ChatGPT uses the connection."
echo "Press Ctrl+C to stop."
exec tunnel-client run --profile "$PROFILE"