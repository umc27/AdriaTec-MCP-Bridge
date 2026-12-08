#!/usr/bin/env node
"use strict";

const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { buildChatGPTSetupPrompt } = require("../src/chatgpt-prompt");

const CONFIG_DIR = path.join(os.homedir(), ".config", "adriatec-mcp-bridge");
const CONFIG_PATH = process.env.ADRIATEC_MCP_CONFIG || path.join(CONFIG_DIR, "config.json");
const PROMPT_PATH = path.join(CONFIG_DIR, "chatgpt-setup-prompt.txt");

async function main() {
  const tunnelId = process.argv[2];
  if (!tunnelId) {
    throw new Error("Usage: node scripts/generate-chatgpt-prompt.js <tunnel_id>");
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  const directoryIds = Array.isArray(config.allowedDirectories)
    ? config.allowedDirectories.map((entry) => entry && entry.id).filter(Boolean)
    : [];

  const prompt = buildChatGPTSetupPrompt({ tunnelId, directoryIds });
  await fs.mkdir(CONFIG_DIR, { recursive: true, mode: 0o700 });
  await fs.chmod(CONFIG_DIR, 0o700);
  await fs.writeFile(PROMPT_PATH, prompt + "\n", { mode: 0o600 });
  await fs.chmod(PROMPT_PATH, 0o600);

  console.log("\n============================================================");
  console.log("COPY THIS PROMPT INTO CHATGPT WEB");
  console.log("============================================================\n");
  console.log(prompt);
  console.log("\n============================================================");
  console.log("A private copy was saved to: " + PROMPT_PATH);
  console.log("No runtime API key or secret was included.");
  console.log("Keep this terminal open; the Secure MCP Tunnel starts next.");
  console.log("============================================================\n");
}

main().catch((error) => {
  console.error("Could not generate the ChatGPT setup prompt:", error.message);
  process.exitCode = 1;
});