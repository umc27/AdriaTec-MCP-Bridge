#!/usr/bin/env node
"use strict";

const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const readline = require("node:readline/promises");
const { stdin, stdout } = require("node:process");

const CONFIG_DIR = path.join(os.homedir(), ".config", "adriatec-mcp-bridge");
const CONFIG_PATH = path.join(CONFIG_DIR, "config.json");

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const roots = [];
  const ids = new Set();

  console.log("Adriatec MCP Bridge — first-time folder permission setup");
  console.log("Only folders you explicitly add below can be listed or read by the MCP server.");
  console.log("Do not add your whole home directory, Downloads, SSH folders, browser profiles, or folders containing secrets.");
  console.log("Enter an absolute folder path. Type 'done' when finished. At least one folder is optional.\n");

  try {
    while (true) {
      const entered = (await rl.question("Folder path (or done): ")).trim();
      if (!entered || entered.toLowerCase() === "done") break;
      if (!path.isAbsolute(entered)) {
        console.log("Please enter an absolute path.");
        continue;
      }

      let realPath;
      try { realPath = await fs.realpath(entered); }
      catch { console.log("That path does not exist or cannot be accessed."); continue; }

      const stat = await fs.stat(realPath);
      if (!stat.isDirectory()) { console.log("That path is not a directory."); continue; }

      const home = await fs.realpath(os.homedir());
      if (realPath === home || realPath === path.parse(realPath).root) {
        console.log("For safety, the whole home directory and filesystem root cannot be shared.");
        continue;
      }
      if (roots.some((item) => item.path === realPath)) {
        console.log("That folder is already in the list.");
        continue;
      }

      const base = path.basename(realPath).toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "shared-folder";
      let id = base.slice(0, 24);
      let suffix = 2;
      while (ids.has(id)) id = base.slice(0, 20) + "-" + suffix++;
      ids.add(id);
      roots.push({ id, path: realPath });
      console.log("Added: " + id + " → " + realPath);
    }

    const answer = await rl.question("Save " + roots.length + " allowed folder(s) to " + CONFIG_PATH + "? (y/N): ");
    if (!/^y(es)?$/i.test(answer.trim())) {
      console.log("No configuration was saved.");
      return;
    }

    await fs.mkdir(CONFIG_DIR, { recursive: true, mode: 0o700 });
    await fs.chmod(CONFIG_DIR, 0o700);
    await fs.writeFile(CONFIG_PATH, JSON.stringify({ allowedDirectories: roots }, null, 2) + "\n", { mode: 0o600 });
    await fs.chmod(CONFIG_PATH, 0o600);
    console.log("Configuration saved. " + roots.length + " folder(s) allowed.");
    console.log("Run the server with: npm start");
    console.log("To change permissions later, edit the config file or rerun: npm run setup");
  } finally {
    rl.close();
  }
}

main().catch((error) => {
  console.error("Setup failed:", error.message);
  process.exitCode = 1;
});