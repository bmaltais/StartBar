// Replacing Omarchy's workspace-layouts/<id>.lua files after a workspace reorder (DockWorkspaceOrder.layoutMoves says
// which): one bash command, all or nothing.

.import "DockSections.js" as Sections
.import "HyprlandScript.js" as Script

// The command that applies `layoutMoves` all or nothing, and never over a layout saved meanwhile (Omarchy's layout
// toggle writes these files at any time). It works in a hidden folder of its own in the layouts folder
// (`.startbar-reorder.XXXXXX`: Omarchy loads only `*.lua` files of the folder itself):
//   1. stage every new file there (a failure changes nothing);
//   2. move each existing file aside (an atomic rename), then compare it byte for byte with `expected`: a writer cannot
//      slip in between the check and the replace;
//   3. put each new file in place with a hard link, which fails where a file has appeared (a deleted id must stay absent);
//   4. on a mismatch or failure move the files this run placed out again (`-ef`: ours), and put each original back unless a
//      newer file stands there. The layout toggle writes in place, into our file too, so a placed file whose text changed
//      goes back where it was, and one removed meanwhile stays removed. An original that cannot go back stays in the
//      folder, which the error names; otherwise the folder is removed, as it is after a success.
// The texts are compared by `sha256sum` (coreutils): `cmp` is in diffutils, which a system may not have.
// Ids and texts are arguments, not script text; `none` is not an empty file. Prints `ok`, or `error: <reason>` and exits 1.
// Only the staging writes have a timeout (a stuck disk must not hang it): the renames never do, so the script is not cut
// off between two of them. null when there is nothing to do.
function layoutScript(moves) {
  if (!Array.isArray(moves) || !moves.length) return null;
  var args = [];
  for (var i = 0; i < moves.length; i++) {
    var m = moves[i];
    if (Sections.idOf(m.id) === null || (m.expected !== null && typeof m.expected !== "string")) return null;
    args.push(String(m.id), m.content === null ? "delete" : "write", m.content === null ? "" : String(m.content),
      m.expected === null ? "none" : "file", m.expected === null ? "" : m.expected);
  }
  var script = "dir=\"${XDG_STATE_HOME:-$HOME/.local/state}/omarchy/workspace-layouts\"\n"
    + "fail() { echo \"error: $1\"; exit 1; }\n"
    + "there() { [ -e \"$1\" ] || [ -L \"$1\" ]; }\n"
    + "mkdir -p \"$dir\" && work=$(mktemp -d \"$dir/.startbar-reorder.XXXXXX\") || fail 'cannot create the layouts folder'\n"
    + "all=(\"$@\"); n=${#all[@]}\n"
    // an argument group is: id, write|delete, new text, file|none, expected text
    + "for ((i = 0; i < n; i += 5)); do\n"
    + "  [ \"${all[i+1]}\" = write ] || continue\n"
    + "  printf '%s' \"${all[i+2]}\" | timeout 3 tee -- \"$work/new-${all[i]}\" >/dev/null || { rm -rf \"$work\"; fail 'cannot write layouts'; }\n"
    + "done\n"
    + "same() { [ \"$(printf '%s' \"$1\" | sha256sum)\" = \"$(sha256sum < \"$2\")\" ]; }\n"
    // put back what this run placed and moved aside, never over a newer file or removal, then say why
    + "placed=()\n"
    + "undo() {\n"
    + "  local i id f keep=\n"
    + "  for ((i = 0; i < n; i += 5)); do\n"
    + "    id=${all[i]}; f=\"$dir/$id.lua\"\n"
    + "    if [ -n \"${placed[id]}\" ]; then\n"
    + "      if ! there \"$f\"; then rm -f \"$work/old-$id\"\n"
    + "      elif [ \"$f\" -ef \"$work/new-$id\" ] && mv -T -- \"$f\" \"$work/now-$id\"; then\n"
    + "        if same \"${all[i+2]}\" \"$work/now-$id\" || ln -T -- \"$work/now-$id\" \"$f\" 2>/dev/null || there \"$f\"; then rm -f \"$work/now-$id\"\n"
    + "        else keep=\"$keep $id.lua\"; fi\n"
    + "      fi\n"
    + "    fi\n"
    + "    rm -f \"$work/new-$id\"\n"
    + "    if there \"$work/old-$id\"; then\n"
    + "      if ln -T -- \"$work/old-$id\" \"$dir/$id.lua\" 2>/dev/null; then rm -f \"$work/old-$id\"; else keep=\"$keep $id.lua\"; fi\n"
    + "    fi\n"
    + "  done\n"
    + "  [ -z \"$keep\" ] && rm -rf \"$work\" && fail \"$1\"\n"
    + "  fail \"$1; the previous$keep kept in $work\"\n"
    + "}\n"
    + "changed='saved layouts changed meanwhile, left as they are'\n"
    + "for ((i = 0; i < n; i += 5)); do\n"
    + "  id=${all[i]}; f=\"$dir/$id.lua\"\n"
    + "  if ! mv -T -- \"$f\" \"$work/old-$id\" 2>/dev/null && there \"$f\"; then undo \"cannot update $id.lua\"; fi\n"
    + "done\n"
    + "for ((i = 0; i < n; i += 5)); do\n"
    + "  id=${all[i]}\n"
    + "  if [ \"${all[i+3]}\" = file ]; then same \"${all[i+4]}\" \"$work/old-$id\" || undo \"$changed\"\n"
    + "  elif there \"$work/old-$id\"; then undo \"$changed\"; fi\n"
    + "done\n"
    + "for ((i = 0; i < n; i += 5)); do\n"
    + "  id=${all[i]}; f=\"$dir/$id.lua\"\n"
    + "  if [ \"${all[i+1]}\" = write ]; then\n"
    + "    ln -T -- \"$work/new-$id\" \"$f\" 2>/dev/null || { there \"$f\" && undo \"$changed\"; undo \"cannot update $id.lua\"; }\n"
    + "    placed[id]=1\n"
    + "  else\n"
    + "    ! there \"$f\" || undo \"$changed\"\n"
    + "  fi\n"
    + "done\n"
    + "rm -rf \"$work\"\n"
    + "echo ok";
  return Script.argv(script, args);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { layoutScript: layoutScript };
}
