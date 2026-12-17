# StartBar

A Windows 11-style taskbar with a Start menu, as a plugin for the Omarchy shell (Quickshell/QML). The agreed behaviour is in `docs/SPEC.md`; the vocabulary is in `CONTEXT.md`.

## Checking changes

- Editing `Service.qml` or `StartMenuView.qml`: the shell does not reload them on save. `Service.qml` is large; `CONTRIBUTING.md` "Where things are in `Service.qml`" maps it. Try the change in the test session, not on the user's desktop (`docs/testing.md`): `scripts/dev up`, then `run`, `startmenu`, `settings`, `move`, `click`, `rclick`, `drag`, `type`, `set`, `shot FILE` (look at it), `layout`, `clients`, `menu`, `preserve-split`, `errors` (0 = clean); after an edit `scripts/dev reload` (it loads uncommitted files); finish with `scripts/dev down`. The session is a second Hyprland out of reach of the user's pointer and keyboard, with a home of its own and a guard that refuses the Start menu's power commands, so a click on Shut down there does nothing. `scripts/dev --help` lists the rest. Run `npm run smoke` before saying the change works: it starts the session, fails on anything the plugin logs, and screenshots the Dock, Start menu and settings window in each colour scheme. Read the screenshots. It cannot hover or drag: use `scripts/dev move`, `drag` and `rclick` for a Preview, the Item menu and the Bar menu, and say what you could not try. Do not use `scripts/pointer`, `scripts/try-setting` or restart the user's shell unless they ask to see it there; `scripts/reload` is how they see a change on their own shell, and the user wants the shell left running this checkout when you hand over, so run it at the end. `CONTRIBUTING.md` has the rest of the loop.
- **Waiting.** A command run in a herdr pane (the recorder, `scripts/screenshots.sh`) is waited for with `herdr pane wait-output` on a fresh marker; the harness blocks a `sleep` poll. Recordings (`scripts/hero.sh`, `scripts/clips.sh`, `scripts/tour.sh`) take minutes and use a lot of `/tmp`; do not delete anything in `/tmp` you did not make, the recorder removes its own frames.
- README animations and images: `docs/recording-tours.md`, and `CONTRIBUTING.md` "Retaking screenshots and animations".
- **UI changes** (the settings window, the Dock's menus, the Start menu's look): read `docs/ui-standards.md` (StartBar's differences and decision log) and the shared `scripts/devkit/docs/ui-standards.md` first, and update the StartBar file and a line of its decision log in the same change. A shared rule that is wrong is fixed in the devkit repository, not here.
- **`scripts/devkit` is a git submodule** of `bmaltais/omarchy-plugin-devkit` (the test session, recorder and guard: development tooling, so it is not in what users install or what the marketplace reviews). Clone with `--recurse-submodules`, or `git submodule update --init`. Fix a bug in it in that repository, release it, and move the pointer (`git -C scripts/devkit checkout vX.Y.Z`, then commit); do not edit the files here.
- Calling Hyprland (`hyprctl dispatch`, `hl.dsp.*`): read `docs/hyprland-notes.md` first, and try new calls on a spare window, not the user's.

## Agent skills

### Issue tracker

Issues are GitHub Issues on bmaltais/StartBar, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

Candidates that are not issues yet live in `docs/IDEAS.md`.

### Triage labels

The five default triage labels, unchanged. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` at the root, ADRs under `docs/adr/`. See `docs/agents/domain.md`.

## Checks

- Before committing: `npm run check` (the devkit's `check`: shell scripts, project rules, new QML warnings, manifest, plus the Node tests). The pre-commit hook runs it once `git config core.hooksPath .githooks` is set. The check, pointer, reload, try-setting, spare, hypr-events and release-branch scripts are wrappers of `scripts/devkit/bin/*`; `scripts/devkit/docs/` says what each does.
- Source files stay under ~5000 tokens (bytes/4). `scripts/check-file-size.sh` runs first in the pre-commit hook and rejects a larger staged file; split before finishing. `.file-size-guard-ignore` lists the files still to split: remove a line once its file is under the limit.


## Releasing

Before saying a branch is current or a PR is open or merged, run `scripts/repo-state`: notes go stale. Merging to `main` ships to every user. Read `docs/agents/release.md` before opening a PR (it targets the open `release/<version>`, which `scripts/release-branch` names, never `main`), merging, tagging or publishing, and when a `release/<version>` branch is in question.
