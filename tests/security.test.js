const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs/promises");
const {
  splitSafeRelativePath,
  isBlockedFileName,
  isPathWithinRoot,
  isAllowedTextExtension
} = require("../src/security");
const { resolveInsideRoot } = require("../src/server");

test("allows normal relative paths", () => {
  assert.deepEqual(splitSafeRelativePath("project/src/index.js"), ["project", "src", "index.js"]);
  assert.deepEqual(splitSafeRelativePath(""), []);
});

test("rejects traversal, absolute paths and hidden files", () => {
  assert.throws(() => splitSafeRelativePath("../etc/passwd"), /traversal/i);
  assert.throws(() => splitSafeRelativePath("/etc/passwd"), /relative/i);
  assert.throws(() => splitSafeRelativePath(".ssh/id_ed25519"), /hidden/i);
  assert.throws(() => splitSafeRelativePath("project/.env"), /hidden/i);
});

test("blocks credential and key material names and extensions", () => {
  assert.equal(isBlockedFileName("id_rsa"), true);
  assert.equal(isBlockedFileName("cloud-token.json"), true);
  assert.equal(isBlockedFileName(".env.production"), true);
  assert.equal(isBlockedFileName("server.pem"), true);
  assert.equal(isBlockedFileName("notes.md"), false);
});

test("checks path containment correctly", () => {
  const root = path.resolve("/tmp/safe-root");
  assert.equal(isPathWithinRoot(root, path.join(root, "a.txt")), true);
  assert.equal(isPathWithinRoot(root, root), true);
  assert.equal(isPathWithinRoot(root, path.resolve("/tmp/safe-root-evil/a.txt")), false);
});

test("restricts reads to a text/source extension allowlist", () => {
  assert.equal(isAllowedTextExtension("notes.md"), true);
  assert.equal(isAllowedTextExtension("index.js"), true);
  assert.equal(isAllowedTextExtension("image.png"), false);
  assert.equal(isAllowedTextExtension("archive.zip"), false);
});

test("rejects a symlink which resolves outside an allowed root", async (t) => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "adriatec-mcp-test-"));
  const root = path.join(temp, "allowed");
  const outside = path.join(temp, "outside");
  await fs.mkdir(root);
  await fs.mkdir(outside);
  await fs.writeFile(path.join(outside, "private.txt"), "private");
  await fs.symlink(outside, path.join(root, "escape"));
  const target = await fs.realpath(path.join(root, "escape", "private.txt"));
  assert.equal(isPathWithinRoot(await fs.realpath(root), target), false);
  const realRoot = await fs.realpath(root);
  await assert.rejects(
    () => resolveInsideRoot({ id: "test", path: realRoot }, "escape/private.txt"),
    /symbolic links/i
  );
  await fs.rm(temp, { recursive: true, force: true });
});
test("rejects symlink components even when they point inside an allowed root", async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "adriatec-mcp-link-"));
  const root = path.join(temp, "allowed");
  const inside = path.join(root, "inside");
  await fs.mkdir(inside, { recursive: true });
  await fs.writeFile(path.join(inside, "note.txt"), "hello");
  await fs.symlink(inside, path.join(root, "link-inside"));
  const realRoot = await fs.realpath(root);
  await assert.rejects(
    () => resolveInsideRoot({ id: "test", path: realRoot }, "link-inside/note.txt"),
    /symbolic links/i
  );
  await fs.rm(temp, { recursive: true, force: true });
});