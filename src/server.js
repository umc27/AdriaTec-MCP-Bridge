#!/usr/bin/env node
"use strict";

const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { Server } = require("@modelcontextprotocol/sdk/server/index.js");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const {
  CallToolRequestSchema,
  ListToolsRequestSchema
} = require("@modelcontextprotocol/sdk/types.js");
const {
  splitSafeRelativePath,
  isBlockedFileName,
  isPathWithinRoot,
  isAllowedTextExtension
} = require("./security");

const VERSION = "0.1.0";
const MAX_READ_BYTES = 256 * 1024;
const MAX_DIRECTORY_ITEMS = 200;
const MAX_SEARCH_RESULTS = 100;
const MAX_SEARCH_SCANNED = 5000;
const MAX_SEARCH_DEPTH = 8;

const CONFIG_PATH = process.env.ADRIATEC_MCP_CONFIG ||
  path.join(os.homedir(), ".config", "adriatec-mcp-bridge", "config.json");

const tools = [
  {
    name: "get_system_summary",
    description: "Read-only summary of operating system, architecture, Node.js version, uptime, CPU count and memory. Does not run shell commands.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "list_allowed_directories",
    description: "Lists only the directories the computer owner explicitly added to the local MCP Bridge configuration.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "list_directory",
    description: "Lists non-hidden files and folders inside one explicitly allowed directory. Hidden, credential and key material is excluded.",
    inputSchema: {
      type: "object",
      properties: {
        root_id: { type: "string", minLength: 1, maxLength: 32 },
        relative_path: { type: "string", default: "" },
        limit: { type: "integer", minimum: 1, maximum: MAX_DIRECTORY_ITEMS, default: 100 }
      },
      required: ["root_id"],
      additionalProperties: false
    }
  },
  {
    name: "read_text_file",
    description: "Reads a supported text or source-code file (up to 256 KiB) inside an explicitly allowed directory. No write or delete capability is exposed.",
    inputSchema: {
      type: "object",
      properties: {
        root_id: { type: "string", minLength: 1, maxLength: 32 },
        relative_path: { type: "string", minLength: 1 }
      },
      required: ["root_id", "relative_path"],
      additionalProperties: false
    }
  },
  {
    name: "search_filenames",
    description: "Searches filenames, not file contents, within one explicitly allowed directory. Skips hidden folders, symlinks and sensitive paths.",
    inputSchema: {
      type: "object",
      properties: {
        root_id: { type: "string", minLength: 1, maxLength: 32 },
        relative_path: { type: "string", default: "" },
        query: { type: "string", minLength: 1, maxLength: 120 },
        limit: { type: "integer", minimum: 1, maximum: MAX_SEARCH_RESULTS, default: 50 }
      },
      required: ["root_id", "query"],
      additionalProperties: false
    }
  }
];

let allowedRoots = new Map();

function textResult(value) {
  return { content: [{ type: "text", text: value }] };
}

function errorResult(error) {
  return {
    isError: true,
    content: [{ type: "text", text: error && error.message ? error.message : "Unknown error." }]
  };
}

function requireString(value, name, maxLength = 4096, allowEmpty = false) {
  if (typeof value !== "string" || (!allowEmpty && !value.trim()) || value.length > maxLength) {
    throw new Error(`Invalid ${name}.`);
  }
  return value;
}

async function loadAllowedRoots() {
  let config;
  try {
    config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      console.error(`[adriatec-mcp-bridge] No config found at ${CONFIG_PATH}; filesystem tools will remain unavailable until setup.`);
      return new Map();
    }
    throw new Error(`Cannot load config file: ${error.message}`);
  }

  if (!config || !Array.isArray(config.allowedDirectories)) {
    throw new Error("Configuration must contain an allowedDirectories array.");
  }

  const roots = new Map();
  for (const item of config.allowedDirectories) {
    if (!item || typeof item !== "object") continue;
    const id = requireString(item.id, "directory id", 32);
    if (!/^[a-zA-Z0-9_-]+$/.test(id) || roots.has(id)) {
      throw new Error(`Invalid or duplicate directory id: ${id}`);
    }
    const configuredPath = requireString(item.path, `path for ${id}`, 4096);
    if (!path.isAbsolute(configuredPath)) {
      throw new Error(`Directory path for ${id} must be absolute.`);
    }

    const realPath = await fs.realpath(configuredPath);
    const stat = await fs.stat(realPath);
    if (!stat.isDirectory()) throw new Error(`Configured path is not a directory: ${id}`);

    const home = await fs.realpath(os.homedir());
    if (realPath === path.parse(realPath).root || realPath === home) {
      throw new Error("The filesystem root and entire home directory cannot be shared. Choose a narrower folder.");
    }
    roots.set(id, { id, path: realPath });
  }
  return roots;
}

function getRoot(rootId) {
  const id = requireString(rootId, "root_id", 32);
  const root = allowedRoots.get(id);
  if (!root) throw new Error("Unknown root_id. Call list_allowed_directories to see configured directories.");
  return root;
}

async function resolveInsideRoot(root, relativePath) {
  const segments = splitSafeRelativePath(relativePath || "");
  let candidate = root.path;

  // Reject symlinks at every path component, including links that point back inside the root.
  for (const segment of segments) {
    candidate = path.join(candidate, segment);
    const component = await fs.lstat(candidate);
    if (component.isSymbolicLink()) {
      throw new Error("Symbolic links are not accessible.");
    }
  }

  const realPath = await fs.realpath(candidate);
  if (!isPathWithinRoot(root.path, realPath)) {
    throw new Error("The requested path resolves outside the configured directory.");
  }
  return { realPath, relativePath: segments.join(path.sep) };
}

async function getSystemSummary() {
  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();
  return {
    platform: os.platform(),
    release: os.release(),
    architecture: os.arch(),
    nodeVersion: process.version,
    cpuCount: os.cpus().length,
    uptimeSeconds: Math.floor(os.uptime()),
    memory: {
      totalBytes: totalMemory,
      freeBytes: freeMemory,
      usedBytes: totalMemory - freeMemory
    }
  };
}

async function listDirectory(args) {
  const root = getRoot(args.root_id);
  const { realPath, relativePath } = await resolveInsideRoot(root, args.relative_path || "");
  const stat = await fs.stat(realPath);
  if (!stat.isDirectory()) throw new Error("The requested path is not a directory.");

  const entries = await fs.readdir(realPath, { withFileTypes: true });
  const limit = Math.max(1, Math.min(MAX_DIRECTORY_ITEMS, Number(args.limit) || 100));
  const rows = [];

  for (const entry of entries) {
    if (entry.isSymbolicLink() || entry.name.startsWith(".") || isBlockedFileName(entry.name)) continue;
    if (entry.isDirectory() && ["node_modules", "credentials", "secrets", "keys", "certificates", "backups", "backup"].includes(entry.name.toLowerCase())) continue;

    const itemPath = path.join(realPath, entry.name);
    let itemStat;
    try { itemStat = await fs.lstat(itemPath); } catch { continue; }
    if (!itemStat.isFile() && !itemStat.isDirectory()) continue;

    rows.push({
      name: entry.name,
      type: entry.isDirectory() ? "directory" : "file",
      sizeBytes: entry.isFile() ? itemStat.size : undefined,
      modifiedAt: itemStat.mtime.toISOString()
    });
  }

  rows.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
  return {
    rootId: root.id,
    relativePath,
    returned: Math.min(rows.length, limit),
    totalVisible: rows.length,
    truncated: rows.length > limit,
    entries: rows.slice(0, limit)
  };
}

async function readTextFile(args) {
  const root = getRoot(args.root_id);
  const inputPath = requireString(args.relative_path, "relative_path", 4096);
  const { realPath, relativePath } = await resolveInsideRoot(root, inputPath);

  const stat = await fs.lstat(realPath);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error("Only regular files can be read.");
  if (isBlockedFileName(path.basename(realPath))) throw new Error("This file is excluded for security reasons.");
  if (!isAllowedTextExtension(realPath)) throw new Error("This file extension is not in the text/source allowlist.");
  if (stat.size > MAX_READ_BYTES) throw new Error(`File is larger than the ${MAX_READ_BYTES} byte limit.`);

  const buffer = await fs.readFile(realPath);
  if (buffer.includes(0)) throw new Error("Binary files are not supported.");
  let contents;
  try {
    contents = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new Error("File is not valid UTF-8 text.");
  }

  return {
    rootId: root.id,
    relativePath,
    sizeBytes: stat.size,
    contents
  };
}

async function searchFilenames(args) {
  const root = getRoot(args.root_id);
  const query = requireString(args.query, "query", 120).toLocaleLowerCase();
  const { realPath, relativePath } = await resolveInsideRoot(root, args.relative_path || "");
  const startStat = await fs.stat(realPath);
  if (!startStat.isDirectory()) throw new Error("The search starting path is not a directory.");

  const limit = Math.max(1, Math.min(MAX_SEARCH_RESULTS, Number(args.limit) || 50));
  const matches = [];
  let scanned = 0;

  async function walk(directory, depth) {
    if (depth > MAX_SEARCH_DEPTH || scanned >= MAX_SEARCH_SCANNED || matches.length >= limit) return;
    let entries;
    try { entries = await fs.readdir(directory, { withFileTypes: true }); } catch { return; }

    for (const entry of entries) {
      if (scanned >= MAX_SEARCH_SCANNED || matches.length >= limit) break;
      if (entry.isSymbolicLink() || entry.name.startsWith(".") || isBlockedFileName(entry.name)) continue;
      const lowerName = entry.name.toLocaleLowerCase();
      scanned++;
      const child = path.join(directory, entry.name);
      if (lowerName.includes(query)) {
        matches.push(path.relative(root.path, child));
      }
      if (entry.isDirectory() && !["node_modules", "credentials", "secrets", "keys", "certificates", "backups", "backup"].includes(lowerName)) {
        await walk(child, depth + 1);
      }
    }
  }

  await walk(realPath, 0);
  return {
    rootId: root.id,
    relativePath,
    query,
    scannedEntries: scanned,
    results: matches,
    truncated: matches.length >= limit || scanned >= MAX_SEARCH_SCANNED
  };
}

async function handleTool(name, args) {
  switch (name) {
    case "get_system_summary":
      return textResult(JSON.stringify(await getSystemSummary(), null, 2));
    case "list_allowed_directories": {
      const rows = Array.from(allowedRoots.values()).map(({ id, path: rootPath }) => ({ id, path: rootPath }));
      return textResult(JSON.stringify({ directories: rows }, null, 2));
    }
    case "list_directory":
      return textResult(JSON.stringify(await listDirectory(args), null, 2));
    case "read_text_file":
      return textResult(JSON.stringify(await readTextFile(args), null, 2));
    case "search_filenames":
      return textResult(JSON.stringify(await searchFilenames(args), null, 2));
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

async function main() {
  allowedRoots = await loadAllowedRoots();
  const server = new Server(
    { name: "adriatec-mcp-bridge", version: VERSION },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      return await handleTool(request.params.name, request.params.arguments || {});
    } catch (error) {
      return errorResult(error);
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[adriatec-mcp-bridge] v${VERSION} ready; ${allowedRoots.size} directory root(s) enabled.`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error("[adriatec-mcp-bridge] Fatal:", error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  loadAllowedRoots,
  resolveInsideRoot,
  listDirectory,
  readTextFile,
  searchFilenames,
  getSystemSummary
};