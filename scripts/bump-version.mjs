// Raises the app version and records the change in CHANGELOG.md.
//   npm run version:small -- "What changed"     v1.0 -> v1.1
//   npm run version:feature -- "What was added" v1.1 -> v2.0
import { readFileSync, writeFileSync } from "node:fs";

const [kind, ...words] = process.argv.slice(2);
const description = words.join(" ").trim();

if (!["small", "feature"].includes(kind) || !description) {
  console.error('Describe the change, for example:\n  npm run version:small -- "Changed the button color"');
  process.exit(1);
}

const root = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, root), "utf8");
const write = (name, text) => writeFileSync(new URL(name, root), text);

const pkg = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json"));
const changelog = read("CHANGELOG.md");

const [major, minor] = pkg.version.split(".").map(Number);
const next = kind === "feature" ? [major + 1, 0] : [major, minor + 1];
const version = `${next.join(".")}.0`;
const label = `v${next.join(".")}`;

const firstEntry = changelog.indexOf("\n## ");
if (firstEntry === -1) {
  console.error("CHANGELOG.md has no version entries, so nothing was changed.");
  process.exit(1);
}

const now = new Date();
const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
  .map((n) => String(n).padStart(2, "0"))
  .join("-");
const type = kind === "feature" ? "New feature" : "Small change";
const entry = `\n## ${label} (${date})\n\n- ${type}: ${description}\n`;

pkg.version = version;
lock.version = version;
lock.packages[""].version = version;
write("package.json", `${JSON.stringify(pkg, null, 2)}\n`);
write("package-lock.json", `${JSON.stringify(lock, null, 2)}\n`);
write("CHANGELOG.md", changelog.slice(0, firstEntry) + entry + changelog.slice(firstEntry));

console.log(`v${major}.${minor} -> ${label}`);
