// ==UserScript==
// @name        Zen Dual Palette
// @include     chrome://browser/content/browser.xhtml
// @version     0.1.0
// ==/UserScript==
(async function dualPalette() {
  "use strict";
  const w = window;
  if (w.location.href !== "chrome://browser/content/browser.xhtml") return;
  for (let i = 0; !w.gZenThemePicker && i < 120 && !w.closed; i++) {
    await new Promise(resolve => w.setTimeout(resolve, 250));
  }
  const picker = w.gZenThemePicker;
  if (!picker?.promiseInitialized || picker.isPrivateWindow) return;
  await picker.promiseInitialized;
  const panel = picker.panel;
  const spaces = w.gZenWorkspaces;
  if (!panel || panel.hasAttribute("dual-palette") || w.closed) return;
  const { onWorkspaceChange: render, updateCurrentWorkspace: edit,
          getGradientForWorkspace: preview } = picker;
  if (![render, edit, preview, picker.invalidateGradientCache].every(
    fn => typeof fn === "function")) return;

  const prefs = Services.prefs;
  const prefix = "zen.dual-palette.v1.";
  const mode = () => picker.isDarkMode ? "dark" : "light";
  let shown = mode();
  let pending;
  let timer;
  const valid = theme => Array.isArray(theme?.gradientColors);
  function read(space) {
    if (!space?.uuid) return null;
    if (pending?.id === space.uuid) return pending.pair;
    try {
      const pair = JSON.parse(prefs.getStringPref(prefix + space.uuid, "null"));
      if (valid(pair?.light) && valid(pair?.dark)) return pair;
    } catch (error) {
      console.warn("Dual Palette could not read a saved palette", error);
    }
    return null;
  }
  function flush() {
    w.clearTimeout(timer);
    if (!pending) return;
    prefs.setStringPref(prefix + pending.id, JSON.stringify(pending.pair));
    pending = null;
  }
  function remember(space, theme, immediate) {
    if (!space?.uuid || !valid(theme)) return;
    if (pending && pending.id !== space.uuid) flush();
    const pair = read(space) || { light: theme, dark: theme };
    pair[shown] = theme;
    pending = { id: space.uuid, pair };
    w.clearTimeout(timer);
    if (immediate) flush();
    else timer = w.setTimeout(flush, 180);
  }

  // Capture the original before Zen replaces the workspace theme on first edit.
  // Zen serializes the dots even on scheme changes. Rebuild them first so
  // the outgoing colors never get written into the incoming slot.
  let editing = false;
  picker.updateCurrentWorkspace = function(skipSave = true) {
    const space = this.workspaceBeingEdited;
    if (!space?.uuid) return edit.call(this, skipSave);
    if (shown !== mode()) {
      switchMode();
      if (skipSave) return;
    }
    if (!read(space)) remember(space, space.theme, true);
    editing = true;
    try { return edit.call(this, skipSave); }
    finally { editing = false; }
  };
  picker.onWorkspaceChange = function(space, skip = false, theme = null) {
    if (editing) {
      remember(space, theme || space.theme, !skip);
      return render.call(this, space, skip, theme);
    }
    const selected = theme || read(space)?.[mode()];
    if (selected && !theme) this.invalidateGradientCache(space.uuid);
    return render.call(this, space, skip, selected || null);
  };
  picker.getGradientForWorkspace = function(space, ...args) {
    const theme = read(space)?.[mode()];
    return preview.call(this, theme ? { uuid: space.uuid, theme } : space, ...args);
  };

  let switching = false;
  function switchMode() {
    if (switching || shown === mode()) return;
    flush();
    shown = mode();
    switching = true;
    try {
      const active = spaces.getActiveWorkspace();
      const target = picker.workspaceBeingEdited;
      for (const space of spaces.getWorkspaces()) {
        if (read(space)) picker.invalidateGradientCache(space.uuid);
      }
      if (active) picker.onWorkspaceChange(active);
      if (target && target.uuid !== active?.uuid) picker.onWorkspaceChange(target);
    } finally { switching = false; }
  }
  const scheme = "zen.view.window.scheme";
  const media = w.matchMedia("(prefers-color-scheme: dark)");
  const changed = () => w.setTimeout(switchMode, 0);
  prefs.addObserver(scheme, changed);
  media.addEventListener("change", changed);
  panel.setAttribute("dual-palette", "true");
  for (const name of ["light", "dark", "auto"]) {
    const button = w.document.getElementById("PanelUI-zen-gradient-generator-scheme-" + name);
    button?.setAttribute("tooltiptext", name === "auto" ?
      "Auto · Follow the system palette" : "Edit " + name + " palette");
  }
  w.addEventListener("unload", () => {
    prefs.removeObserver(scheme, changed);
    media.removeEventListener("change", changed);
    flush();
  }, { once: true });
  const active = spaces.getActiveWorkspace();
  if (read(active)) picker.onWorkspaceChange(active);
})().catch(error => console.error("Zen Dual Palette", error));

