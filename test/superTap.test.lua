-- SuperTap.lua against a mock of Hyprland's `hl`. test/superTap.test.js runs it (lua SuperTap.test.lua
-- <path to SuperTap.lua>) and turns each line into a test: "ok NAME", or "not ok NAME" with the reason.
local file = assert(arg[1], "usage: lua superTap.test.lua PATH/SuperTap.lua")

local SUPER_L, SUPER_R, V, E, ENTER, SHIFT = 133, 134, 55, 26, 36, 50
local COMMAND, DESCRIPTION = "run-start-menu", "StartBar: Start menu on Super tap"

local function report(name, ok, why) print((ok and "ok " or "not ok ") .. name .. ((not ok and why) and (": " .. why) or "")) end

-- A fresh world: the mock hl, a clock we move by hand, and a freshly loaded module.
local function world(active)
  local w = { now = 1000, exec = {}, binds = {}, subs = {}, active = active }
  _G.hl = {
    on = function(event, fn)
      local sub = { event = event, fn = fn, active = true }
      function sub:remove() self.active = false end
      w.subs[#w.subs + 1] = sub
      return sub
    end,
    bind = function(keys, fn, options)
      local bind = { keys = keys, fn = fn, options = options, active = true }
      function bind:remove() self.active = false end
      w.binds[#w.binds + 1] = bind
      return bind
    end,
    exec_cmd = function(command) w.exec[#w.exec + 1] = command end,
    get_active_window = function() return w.active end,
  }
  _G.__startbar_super_tap = nil
  os.time = function() return w.now end
  w.tap = dofile(file)
  function w.live(list) local out = {} for _, item in ipairs(list) do if item.active then out[#out + 1] = item end end return out end
  function w.bind(keys) for _, b in ipairs(w.binds) do if b.keys == keys and b.active then return b end end end
  function w.key(code, state) for _, s in ipairs(w.live(w.subs)) do s.fn(code, 0, state) end end
  function w.down(code) w.key(code, 1) end
  function w.up(code) w.key(code, 0) end
  function w.mouse(which) w.bind("SUPER + " .. which).fn() end
  -- The release of Super, as Hyprland runs the bind. Returns how many times the Start menu was asked for.
  function w.release(which)
    w.exec = {}
    local bind = w.bind("SUPER + " .. (which or "Super_L"))
    if bind then bind.fn() end
    return #w.exec
  end
  return w
end

local function started(active)
  local w = world(active)
  w.tap.start({ "Super_L", "Super_R" }, COMMAND, DESCRIPTION)
  return w
end

local function place(x, y, width, height, address) return { address = address or "0xa", at = { x = x, y = y }, size = { x = width, y = height } } end

-- One hold: `steps` run with the Super key already seen down, then the release bind runs.
local function opens(name, expected, steps, which, active)
  local w = started(active)
  local code = (which == "Super_R") and SUPER_R or SUPER_L
  w.down(code)
  steps(w, code)
  local got = w.release(which)
  report(name, got == (expected and 1 or 0), "the Start menu was asked for " .. got .. " times")
end

-- ---------------------------------------------------------------- what start puts in Hyprland
do
  local w = started()
  local subs = w.live(w.subs)
  report("one listener on the key events, for both Super keys", #subs == 1 and subs[1].event == "input.keyboard.key")
  local release = w.bind("SUPER + Super_L")
  report("a release bind per Super key, transparent, non-consuming, with the description",
    release and w.bind("SUPER + Super_R") and release.options.release == true and release.options.transparent == true
    and release.options.non_consuming == true and release.options.description == DESCRIPTION)
  local twins = true
  for _, which in ipairs({ "mouse:272", "mouse:273", "mouse_down", "mouse_up" }) do
    local twin = w.bind("SUPER + " .. which)
    twins = twins and twin ~= nil and twin.options.transparent == true and twin.options.non_consuming == true
      and twin.options.release == nil and twin.options.description == nil
  end
  report("a transparent, non-consuming, undescribed twin on each Super+mouse chord", twins)
  report("six binds and no more", #w.live(w.binds) == 6, #w.live(w.binds) .. " binds")
  report("a tap runs the command it was given", w.down(SUPER_L) == nil and w.release() == 1 and w.exec[1] == COMMAND)
end

do
  local w = world()
  w.tap.start({ "Super_R" }, COMMAND, DESCRIPTION)
  report("only the keys asked for are bound", w.bind("SUPER + Super_R") ~= nil and w.bind("SUPER + Super_L") == nil)
end

-- ---------------------------------------------------------------- start again, stop
do
  local w = started()
  local first_binds = #w.live(w.binds)
  w.tap.start({ "Super_L", "Super_R" }, COMMAND, DESCRIPTION)
  report("starting again does not stack listeners or binds", #w.live(w.subs) == 1 and #w.live(w.binds) == first_binds)
  w.down(SUPER_L); w.down(V)
  w.tap.start({ "Super_L", "Super_R" }, COMMAND, DESCRIPTION)
  w.down(SUPER_L)
  report("starting again forgets a hold in progress", w.release() == 1)
  w.tap.stop()
  report("stop takes down the listener and every bind", #w.live(w.subs) == 0 and #w.live(w.binds) == 0)
  w.tap.stop()
  report("stop twice is harmless", true)
end

do
  local w = started()
  w.tap = dofile(file) -- a new copy of the file, as every eval loads one
  w.tap.stop()
  report("a copy of the file loaded later still stops what an earlier one started", #w.live(w.subs) == 0 and #w.live(w.binds) == 0)
end

-- ---------------------------------------------------------------- the keys
opens("a bare tap", true, function() end)
opens("a bare tap of Super_R", true, function() end, "Super_R")
opens("a tap with the pointer moved (no key event)", true, function(w) w.now = w.now + 2 end)
opens("a tap with the Super key repeating", true, function(w, code) w.key(code, 2); w.key(code, 2) end)
opens("Super+V, released in order", false, function(w) w.down(V); w.up(V); w.up(SUPER_L) end)
opens("Super+V with the release of V never seen (the picker took it)", false, function(w) w.down(V); w.up(SUPER_L) end)
opens("Super+V then Enter while Super is still held", false, function(w) w.down(V); w.down(ENTER); w.up(ENTER); w.up(V) end)
opens("Super+Shift+E, a modifier counts", false, function(w) w.down(SHIFT); w.down(E) end)
opens("a chord on Super_R with the other key released first", false, function(w, code) w.down(E); w.up(E) end, "Super_R")
opens("a key repeating during the hold", false, function(w) w.key(E, 2) end)
opens("Super_L and Super_R together", false, function(w) w.down(SUPER_R); w.up(SUPER_R) end)

do
  local w = started()
  w.down(E); w.up(E); w.down(SUPER_L)
  report("keys typed with no Super down do not count", w.release() == 1)
  w.down(SUPER_L); w.down(E); w.up(E); w.up(SUPER_L)
  w.release()
  w.down(SUPER_L)
  report("a tap right after a chord", w.release() == 1)
  w.down(SUPER_L); w.up(SUPER_L); w.release()
  w.down(E); w.up(E); w.down(SUPER_L)
  report("a key typed after a tap does not poison the next one", w.release() == 1)
end

do -- a hold whose press was not seen: a reload during it
  local w = started()
  report("a release whose press was never seen is a tap", w.release() == 1)
  w.mouse("mouse:272")
  report("a mouse bind with the press of Super not seen is a chord", w.release() == 0)
end

do -- a stuck hold: the chord's release was never seen and the next press of Super was missed
  local w = started()
  w.down(SUPER_L); w.down(V)
  w.now = w.now + 60
  report("a stale chord does not swallow a later tap", w.release() == 1)
  w.down(SUPER_L); w.down(V); w.up(V); w.up(SUPER_L)
  w.now = w.now + 60
  w.down(E); w.up(E) -- a lost Super release must not make a plain key look like a chord for ever
  w.down(SUPER_L)
  report("a stuck Super is dropped after a quiet spell", w.release() == 1)
end

-- ---------------------------------------------------------------- the mouse
opens("Super+drag (the mouse bind ran)", false, function(w) w.mouse("mouse:272") end)
opens("Super+right-drag, resizing", false, function(w) w.mouse("mouse:273") end, "Super_R")
opens("Super+wheel, switching workspaces", false, function(w) w.mouse("mouse_down"); w.mouse("mouse_up") end)
opens("a drag that lasts longer than the quiet spell", false, function(w) w.mouse("mouse:272"); w.now = w.now + 120 end)

do
  local w = started()
  w.down(SUPER_L); w.mouse("mouse:272"); w.up(SUPER_L); w.release()
  w.down(SUPER_L)
  report("a tap right after a drag", w.release() == 1)
  w.mouse("mouse:272"); w.release()
  w.down(SUPER_L)
  report("a mouse bind before the Super press belongs to no hold", w.release() == 1)
end

-- ---------------------------------------------------------------- the window
do
  local window = place(100, 100, 800, 600)
  opens("no mouse bind, the window moved (a drag the bind missed)", false, function() window.at = { x = 300, y = 120 } end, nil, window)
  window = place(100, 100, 800, 600)
  opens("no mouse bind, the window resized", false, function() window.size = { x = 900, y = 600 } end, nil, window)
  window = place(100, 100, 800, 600)
  opens("no mouse bind, the window moved and the hold is long", false,
    function(w) window.at = { x = 5, y = 5 }; w.now = w.now + 120 end, "Super_R", window)
  window = place(100, 100, 800, 600)
  opens("a tap with the window untouched", true, function() end, nil, window)
  opens("a tap with the pointer moved and the window untouched", true, function(w) w.now = w.now + 2 end, nil, window)
  opens("focus moved to another window during the hold", true, function(w) w.active = place(0, 0, 50, 50, "0xb") end, nil, window)
  opens("the window closed during the hold", true, function(w) w.active = nil end, nil, window)
  opens("no window was active at the press", true, function(w) w.active = window end, nil, nil)

  local w = started(window)
  w.down(SUPER_L); window.at = { x = 1, y = 1 }; w.up(SUPER_L); w.release()
  w.down(SUPER_L)
  report("a tap after a drag does not inherit its snapshot", w.release() == 1)

  w = started(window)
  w.active = setmetatable({}, { __index = function() error("no such field") end })
  w.down(SUPER_L)
  report("a window the API cannot describe means no backstop, not an error", w.release() == 1)
end
