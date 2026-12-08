const test = require("node:test");
const assert = require("node:assert/strict");
const { buildChatGPTSetupPrompt } = require("../src/chatgpt-prompt");

test("builds a ChatGPT setup prompt with the user's tunnel and directory aliases", () => {
  const prompt = buildChatGPTSetupPrompt({
    tunnelId: "tunnel_0123456789abcdef",
    directoryIds: ["projects", "documents"]
  });
  assert.match(prompt, /tunnel_0123456789abcdef/);
  assert.match(prompt, /- projects/);
  assert.match(prompt, /- documents/);
  assert.match(prompt, /Add custom MCP server/);
  assert.match(prompt, /Never ask me to paste a runtime API key/);
});

test("rejects invalid tunnel IDs", () => {
  assert.throws(() => buildChatGPTSetupPrompt({ tunnelId: "not-a-tunnel" }), /Invalid OpenAI tunnel ID/);
});

test("rejects unsafe directory identifiers", () => {
  assert.throws(
    () => buildChatGPTSetupPrompt({ tunnelId: "tunnel_abc", directoryIds: ["../../etc"] }),
    /Invalid allowed-directory identifier/
  );
});

test("does not include the absolute path of an approved folder", () => {
  const prompt = buildChatGPTSetupPrompt({
    tunnelId: "tunnel_abc",
    directoryIds: ["work-projects"]
  });
  assert.doesNotMatch(prompt, /\/home\//);
});