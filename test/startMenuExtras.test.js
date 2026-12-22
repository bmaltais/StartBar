const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parseFullName, shellArgv } = require("../StartMenuActions.js");

test("parseFullName takes the account's real name, else falls back", () => {
  assert.equal(parseFullName("bernard:x:1000:1000:Bernard Maltais,,,:/home/bernard:/bin/bash", "Bernard"), "Bernard Maltais");
  assert.equal(parseFullName("bernard:x:1000:1000::/home/bernard:/bin/bash", "Bernard"), "Bernard");
  assert.equal(parseFullName("bernard:x:1000:1000:  :/home/bernard:/bin/bash", "Bernard"), "Bernard");
  assert.equal(parseFullName("", "Bernard"), "Bernard");
  assert.equal(parseFullName(null, "Bernard"), "Bernard");
  assert.equal(parseFullName("a:x:1:1:Ann Lee:/home/a:/bin/sh\n", "a"), "Ann Lee");
});

test("a user's command runs as one argument of a login shell, with nothing added to it", () => {
  assert.deepEqual(shellArgv("omarchy-menu toggle apps"), ["bash", "-lc", "omarchy-menu toggle apps"]);
  assert.deepEqual(shellArgv("a; b $(c)"), ["bash", "-lc", "a; b $(c)"]);
});

test("the Start menu and the Task View button run their commands through shellArgv, not a shell line of their own", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  assert.match(read("StartMenuView.qml"), /Quickshell\.execDetached\(StartMenuActions\.shellArgv\(effect\.command\)\)/);
  assert.match(read("Service.qml"), /Quickshell\.execDetached\(StartMenuActions\.shellArgv\(root\.taskbar\.taskViewCommand\)\)/);
  assert.doesNotMatch(read("TaskViewButton.qml"), /execDetached|Process\b/, "the button runs nothing itself");
});
