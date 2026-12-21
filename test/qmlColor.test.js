// Qt 6.12 adds its own QtQuick `Color` type, which shadows Omarchy's palette singleton: it must be written `Commons.Color`
// ($OMARCHY_PATH/docs/omarchy-shell.md, "Theme tokens").
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");

test("no QML file names the palette as a bare Color", () => {
  const bare = [];
  for (const file of fs.readdirSync(root).filter((name) => name.endsWith(".qml"))) {
    fs.readFileSync(path.join(root, file), "utf8").split("\n").forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, "");
      if (/(^|[^.\w])Color\.|target:\s*Color\b/.test(code)) bare.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(bare, []);
});
