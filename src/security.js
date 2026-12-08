const path = require("node:path");

const BLOCKED_DIRS = new Set([
  ".git", "node_modules", ".ssh", ".gnupg", ".aws", ".azure", ".kube",
  ".config", ".local", ".cache", ".npm", ".mozilla", ".password-store",
  "credentials", "secrets", "certificates", "keys", "backups", "backup"
]);

const BLOCKED_FILES = new Set([
  "id_rsa", "id_dsa", "id_ecdsa", "id_ed25519",
  "authorized_keys", "known_hosts", "credentials", "secrets",
  "token", "tokens", "password", "passwords", "passwd", "shadow"
]);

const BLOCKED_EXTENSIONS = new Set([
  ".env", ".pem", ".key", ".p12", ".pfx", ".p7b", ".p7c",
  ".crt", ".cer", ".der", ".jks", ".kdbx", ".sqlite", ".sqlite3",
  ".db", ".asc", ".gpg", ".age"
]);

const TEXT_EXTENSIONS = new Set([
  ".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".yaml", ".yml",
  ".toml", ".xml", ".html", ".htm", ".css", ".js", ".mjs", ".cjs",
  ".ts", ".tsx", ".jsx", ".py", ".sh", ".bash", ".go", ".rs", ".java",
  ".php", ".rb"
]);

function splitSafeRelativePath(relativePath) {
  if (typeof relativePath !== "string") {
    throw new TypeError("relative_path must be a string.");
  }
  if (relativePath.includes("\0")) {
    throw new Error("NUL bytes are not allowed in paths.");
  }
  if (path.isAbsolute(relativePath) || /^[A-Za-z]:[\\/]/.test(relativePath) ||
      relativePath.startsWith("\\\\")) {
    throw new Error("Use a path relative to one of the configured directories.");
  }

  const segments = relativePath.split(/[\\/]+/).filter(Boolean);
  if (segments.some((part) => part === "." || part === "..")) {
    throw new Error("Path traversal is not allowed.");
  }
  if (segments.some((part) => part.startsWith("."))) {
    throw new Error("Hidden files and directories are not accessible.");
  }
  if (segments.some((part) => BLOCKED_DIRS.has(part.toLowerCase()))) {
    throw new Error("This directory is excluded for security reasons.");
  }
  if (segments.some(isBlockedFileName)) {
    throw new Error("This file is excluded for security reasons.");
  }
  return segments;
}

function isBlockedFileName(name) {
  const lower = String(name).toLowerCase();
  const extension = path.extname(lower);
  if (BLOCKED_FILES.has(lower) || BLOCKED_EXTENSIONS.has(extension)) return true;
  if (/^\.env(?:\.|$)/i.test(lower)) return true;
  if (/(^|[._-])(secret|secrets|credential|credentials|token|tokens|password|passwd)([._-]|$)/i.test(lower)) {
    return true;
  }
  return false;
}

function isPathWithinRoot(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === "" ||
    (relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative));
}

function isAllowedTextExtension(filePath) {
  return TEXT_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

module.exports = {
  splitSafeRelativePath,
  isBlockedFileName,
  isPathWithinRoot,
  isAllowedTextExtension
};