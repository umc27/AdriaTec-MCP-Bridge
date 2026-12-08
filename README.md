# Adriatec MCP Bridge

A local, least-privilege MCP server that lets compatible AI clients inspect basic computer information and explicitly shared folders.

**Status:** Experimental MVP — Linux-first, read-only filesystem access.

Adriatec MCP Bridge runs on the user's computer using Model Context Protocol over standard input/output (stdio). It does not publish a local HTTP server or open an inbound firewall port. For supported OpenAI products, the local stdio server can be reached through OpenAI Secure MCP Tunnel using OpenAI's separately installed tunnel-client.

## Capabilities

- Read-only summary of OS, architecture, Node.js version, CPU count, uptime and memory.
- List only folders explicitly added by the computer owner.
- List non-hidden files and folders within approved roots.
- Read supported text and source-code files up to 256 KiB.
- Search filenames inside approved roots; file contents are not indexed.

## Intentionally excluded

This MVP does not expose arbitrary terminal/shell execution, file creation/editing/deletion, access to the whole home directory or filesystem root, hidden files, common credential/key locations, browser profiles, SSH keys, cloud credentials, Android device control, screen capture or remote desktop.

## Requirements

- Linux (initially developed for Ubuntu).
- Node.js 20 or newer.
- npm.
- A compatible MCP client.

OpenAI Secure MCP Tunnel is optional and is not bundled with this project. Download it from official OpenAI Platform tunnel settings or the official openai/tunnel-client release page. Do not download tunnel binaries from third-party mirrors.

## Install

From the repository root:

```bash
npm ci
npm run setup
npm test
./scripts/connect-openai-tunnel.sh
```

The setup wizard asks which individual folders may be accessed. For a local MCP client, configure its stdio command to run npm start. For OpenAI Secure MCP Tunnel, install OpenAI's tunnel-client separately and run the interactive helper: scripts/connect-openai-tunnel.sh. It asks for your tunnel ID and hidden runtime-key input, then validates the setup and generates a personalized ChatGPT web setup prompt. The prompt is printed in the terminal and saved with mode 0600 to ~/.config/adriatec-mcp-bridge/chatgpt-setup-prompt.txt. It includes the tunnel ID and approved folder aliases, but never the runtime key or absolute folder paths. The helper then starts the tunnel; keep that process running while adding the connection in ChatGPT.

The setup wizard writes local configuration to:

```text
~/.config/adriatec-mcp-bridge/config.json
```

The configuration directory is created with user-only permissions and the config file is mode 0600. No folder is shared unless you add it. Choose a dedicated work folder rather than the entire home directory.

## MCP tools

| Tool | Permission | Purpose |
|---|---|---|
| get_system_summary | Read-only | Basic OS and resource information |
| list_allowed_directories | Read-only | Show configured folder roots |
| list_directory | Read-only | List a folder inside one allowed root |
| read_text_file | Read-only | Read an allowed text/source file, max 256 KiB |
| search_filenames | Read-only | Search names, not file contents |

## Security model

- Uses stdio; no inbound HTTP listener is opened by this project.
- Filesystem access is limited to individually configured roots.
- Paths are canonicalized and checked to prevent traversal and symlink escape.
- Hidden files, common secret/key names and sensitive extensions are excluded.
- Reads are limited to an explicit text/source extension allowlist and a size cap.
- The server exposes no shell, write, delete, network or device-control tool.
- Logs and diagnostics go to stderr, not the MCP protocol stream.

MCP servers run with the local operating-system account's permissions. The folder allowlist is an application-level boundary, not a substitute for a restricted OS account or container. Review docs/security.md before connecting the server to an AI client.

## OpenAI Secure MCP Tunnel

ChatGPT cannot connect directly to a local stdio process. Secure MCP Tunnel can bridge a private local MCP server to supported OpenAI products without exposing the local server to the public internet.

Secure MCP Tunnel is intended for private connections and testing, not public plugin distribution. A public ChatGPT app/plugin requires a stable, publicly reachable HTTPS MCP endpoint and its own authentication/security design. Each user must use their own OpenAI organization, tunnel and runtime key. Never share Adriatec's tunnel credentials.

After local setup, copy the generated prompt into ChatGPT web. It guides ChatGPT to walk you through the manual “Add custom MCP server” flow, then to verify the read-only tools. A prompt cannot itself change ChatGPT settings or bypass plan/workspace eligibility. See docs/chatgpt-secure-tunnel.md for the setup path and limitations. The helper script is scripts/connect-openai-tunnel.sh.

## Development

```bash
npm ci
npm test
node --check src/server.js
```

## Compatibility

ChatGPT custom MCP availability depends on the current plan and workspace policies. OpenAI currently documents full custom MCP support for Business and Enterprise/Edu workspaces; Pro supports custom MCP with read/fetch permissions. Availability and UI steps can change, so verify OpenAI's live documentation before onboarding users. This project currently exposes read-only tools only.

The generic stdio MCP server can also be used with other MCP clients that support stdio transport. Client-specific setup is not included in this first release.

## License

Original source code and documentation owned or authorized for licensing by the rights holder are offered under the Adriatec Source-Available Commercial License (ASACL) v1.0. See LICENSE. This is a proprietary source-available license, not an OSI-approved open-source license.

Commercial use, production deployment, resale, redistribution or commercial integration requires a separate written license. Third-party dependencies and marks remain under their own licenses and terms.

## Project status

This is an experimental MVP. It has not undergone an independent security audit and should not be deployed on high-value or production systems without further review.