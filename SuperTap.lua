-- The Super tap (docs/keyboard.md "Open Start on a Super tap"): a bare tap of Super opens the Start menu.
-- Hyprland runs this, not the shell, because only code inside it sees every key and mouse event as it
-- happens, and a process per key press would be slow and late. SuperTap.js builds the `hyprctl eval` chunk
-- that loads this file; the file keeps its state in one global and is safe to load again (a second `start`
-- replaces the first). A config reload throws the whole Lua state away, and the shell starts it again.
--
-- A tap is the release of Super with nothing else done during the hold. `tracker:release` decides that in one
-- place, from three signals:
--  1. Keys. Hyprland's "input.keyboard.key" event is (XKB keycode, time, state: 0 up, 1 down, 2 repeat), the
--     XKB code being evdev + 8: Super_L is 133 and Super_R 134. A press of any other key while a Super is down
--     marks the hold as a chord. Hyprland's own skip of a release bind after a chord is not enough: Super+V
--     opens a picker that takes the key's release, so the skip never happens.
--  2. The mouse. Buttons and the wheel are not key events, so each Super+mouse chord gets a twin bind that
--     only marks the hold. Hyprland runs every bind that matches a chord, and a transparent, non-consuming
--     bind does not claim the event, so Omarchy's own move, resize and workspace-scroll binds are untouched.
--  3. The window. A backstop that needs no events: the active window is noted when the hold starts, and a hold
--     that ends with the same window in another place or size was a drag, a resize or a snap, whichever bind
--     did it. Another window being active at the end is a focus change, which a tap can cause: no signal.
-- A hold that sees no key event for HOLD_LIMIT seconds is dropped, so a missed release (lock screen, an app
-- that grabs the keyboard) cannot leave a hold stuck; a mouse mark does not go stale, since a drag can last
-- longer, and only the next Super press or the release ends it. The file reads key codes and keeps none: it
-- remembers only whether some key besides Super was pressed.

local STATE = "__startbar_super_tap"
local SUPER_CODES = { [133] = true, [134] = true }
local HOLD_LIMIT = 10
-- What Omarchy binds with Super alone.
local POINTER_KEYS = { "mouse:272", "mouse:273", "mouse_down", "mouse_up" }

local M = {}

-- `clock` gives seconds; `place` gives where the active window is ({ address, x, y, w, h }), or nil when there
-- is none or the API does not say (then there is no backstop).
function M.tracker(clock, place)
  local t = { place = place }

  function t:reset()
    self.down, self.chord, self.pressed, self.last = {}, false, false, 0
    self.pointer, self.window = false, nil
  end

  -- A Super press starts a hold; any other press during one makes it a chord. A release never ends the hold:
  -- the release of Super may be seen before its bind runs, after a long drag.
  function t:key(code, state)
    local now = clock()
    if state == 0 then
      self.down[code] = nil
      return
    end
    if next(self.down) and now - self.last > HOLD_LIMIT then self:reset() end
    if SUPER_CODES[code] then
      if state ~= 1 then return end -- the repeat of a Super already held
      local other = false
      for held in pairs(self.down) do other = other or held ~= code end
      self.chord = other -- the second Super of a pair is a chord, a lone one starts a hold
      if not other then self.pointer, self.window = false, self.place() end
      self.pressed = true
      self.down[code] = true
      self.last = now
    elseif next(self.down) then
      self.chord, self.last = true, now
    end
  end

  -- A Super+mouse bind ran. Hyprland runs it only with Super held, so the hold is known to be on even when
  -- the press of Super was not seen (a reload during the hold).
  function t:mouse()
    self.pressed, self.pointer, self.last = true, true, clock()
  end

  local function moved(before)
    local now = before and t.place()
    if not now or now.address ~= before.address then return false end
    return now.x ~= before.x or now.y ~= before.y or now.w ~= before.w or now.h ~= before.h
  end

  -- The release of a Super key: true when the hold was a tap. Only a hold we saw (or a mouse bind proved) can
  -- have been a chord, so a release whose press was never seen counts as a tap.
  function t:release()
    local chord = false
    if self.pressed then
      chord = self.pointer or moved(self.window) or (self.chord and clock() - self.last <= HOLD_LIMIT)
    end
    self:reset()
    return not chord
  end

  t:reset()
  return t
end

local function active_place()
  local ok, place = pcall(function()
    local window = hl.get_active_window()
    if not window then return nil end
    return { address = window.address, x = window.at.x, y = window.at.y, w = window.size.x, h = window.size.y }
  end)
  return ok and place or nil
end

function M.stop()
  local old = rawget(_G, STATE)
  _G[STATE] = nil
  if not old then return end
  pcall(function() old.listener:remove() end)
  for _, bind in ipairs(old.binds) do pcall(function() bind:remove() end) end
end

-- `keys`: the Super keys to listen on ("Super_L", "Super_R"); `command`: what a tap runs; `description`: the
-- release binds' (StartBar finds its own binds by it).
function M.start(keys, command, description)
  M.stop()
  local tap = M.tracker(os.time, active_place)
  local mine = { binds = {} }
  mine.listener = hl.on("input.keyboard.key", function(code, _, state) tap:key(code, state) end)
  -- No unbind first: that would take Omarchy's own bind on the chord away. No description: the keybindings
  -- menu lists a Lua bind only when it has one.
  for _, button in ipairs(POINTER_KEYS) do
    mine.binds[#mine.binds + 1] = hl.bind("SUPER + " .. button, function() tap:mouse() end,
      { transparent = true, non_consuming = true })
  end
  for _, key in ipairs(keys) do
    mine.binds[#mine.binds + 1] = hl.bind("SUPER + " .. key, function()
      if tap:release() then hl.exec_cmd(command) end
    end, { release = true, transparent = true, non_consuming = true, description = description })
  end
  _G[STATE] = mine
end

return M
