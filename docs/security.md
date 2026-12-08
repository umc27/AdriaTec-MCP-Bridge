# Security model and threat boundaries

## Purpose

Adriatec MCP Bridge exposes a deliberately small set of read-only tools to a compatible MCP client. It is designed to reduce the local machine's exposure, not to make arbitrary computer control safe.

## Trust boundary

The MCP server runs as the operating-system user who starts it. It therefore inherits that user's OS permissions. An AI client connected to the server can request any tool the server exposes. Users must treat tool output as information they have chosen to share with the connected AI service.

## Filesystem policy

- No filesystem root or entire home directory may be configured.
- Each configured directory is a separate, explicit root with an ID.
- Calls use relative paths within one root.
- Absolute paths, parent-directory traversal, hidden path segments and common secret/credential folders are denied.
- Canonical paths are checked after resolving symlinks; a path resolving outside its allowed root is denied.
- Symlink entries are not listed, and final symlink files cannot be read.
- Only known text/source extensions are readable.
- Files larger than 256 KiB and binary/NUL-containing files are denied.
- Directory listings and filename search have result/scan limits.

This is defense in depth, not a perfect data-loss-prevention system. A user can still explicitly approve a folder containing private documents. Choose a dedicated folder containing only material intended for AI-assisted work.

## Tool policy

The MVP contains no shell/terminal execution, write/delete/rename/move operations, remote network access, screen capture, Android/ADB actions, service management or package installation.

Any future tool that changes state must be introduced as a separate capability with a clear user-approval path, bounded inputs, audit records and tests.

## Tunnel policy

For OpenAI Secure MCP Tunnel:
- Each user operates their own tunnel and runtime API key.
- Runtime keys must not be committed, pasted into public issue trackers or stored in repository files.
- Use a runtime key with the minimum required permission; never supply an admin key to the daemon.
- Keep the local MCP process and tunnel-client under the same user-controlled trust boundary.
- Keep the tunnel-client admin UI loopback-only unless an explicit, reviewed operational need requires otherwise.
- Do not expose this stdio server through an ad hoc public tunnel or unauthenticated HTTP listener.

## Reporting a vulnerability

Do not publish working exploit details, credentials or private information in a public issue. Contact the repository maintainer privately and provide a minimal reproduction. A dedicated security contact should be added before general release.