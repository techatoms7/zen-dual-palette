// ==UserScript==
// @name        Zen Dual Palette
// @include     chrome://browser/content/browser.xhtml
// @version     0.2.0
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
  // The editor selection is temporary. Only the Auto control changes Zen's
  // persistent window scheme. Never move or resize the calibrated dot canvas.
  const doc = w.document;
  const scheme = "zen.view.window.scheme";
  const media = w.matchMedia("(prefers-color-scheme: dark)");
  const nativeDark = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(picker), "isDarkMode")?.get;
  const systemMode = () => (nativeDark ? nativeDark.call(picker) : picker.isDarkMode) ? "dark" : "light";
  let selection = null;
  // Use the matching underlay and accent contrast only during a picker preview.
  // The native getter still observes the system scheme while a tab is selected.
  if (nativeDark && !Object.hasOwn(picker, "isDarkMode") && Object.isExtensible(picker)) {
    Object.defineProperty(picker, "isDarkMode", {
      configurable: true,
      get() { return selection ? selection === "dark" : nativeDark.call(this); }
    });
  }
  const mode = () => selection || systemMode();
  const automatic = () => prefs.getIntPref(scheme, 2) === 2;
  const byId = suffix => doc.getElementById("PanelUI-zen-gradient-" + suffix);
  const view = byId("generator-view");
  if (!view || !byId("colors-wrapper")) return;
  const html = tag => doc.createElementNS("http://www.w3.org/1999/xhtml", tag);
  const header = html("div");
  header.id = "zdp-header";
  const controls = {};
  const samples = {};
  const opacity = html("span");
  opacity.id = "zdp-opacity";
  const texture = html("span");
  texture.id = "zdp-texture";
  texture.textContent = "Texture";
  for (const id of ["light", "dark", "auto"]) {
    const button = controls[id] = html("button");
    button.type = "button";
    button.id = "zdp-" + id;
    const sample = samples[id] = html("span");
    button.append(sample, id[0].toUpperCase() + id.slice(1));
    button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      if (id === "auto") {
        const next = automatic() ? (shown === "dark" ? 0 : 1) : 2;
        selection = null;
        prefs.setIntPref(scheme, next);
      } else {
        selection = id;
      }
      switchMode();
      refresh();
    });
    header.append(button);
  }
  function refresh() {
    const space = picker.workspaceBeingEdited;
    const pair = read(space);
    for (const id of ["light", "dark"]) {
      const theme = pair?.[id] || space?.theme;
      const colors = (theme?.gradientColors || []).map(({ c }) =>
        Array.isArray(c) ? "rgb(" + c.slice(0, 3).join(",") + ")" :
        /^#[a-f0-9]{3,8}$/i.test(c) ? c : null).filter(Boolean);
      samples[id].style.background = colors.length > 1 ?
        "linear-gradient(130deg," + colors.join(",") + ")" :
        colors[0] || (id === "light" ? "#edeef3" : "#30323c");
      controls[id].setAttribute("aria-pressed", String(shown === id));
      controls[id].title = "Edit " + id + " palette";
    }
    controls.auto.setAttribute("aria-pressed", String(automatic()));
    controls.auto.title = automatic() ?
      "Following system. Click to always use " + shown + "." :
      "Follow the system when the picker closes";
    opacity.textContent = "Opacity  " + Math.round(100 * (picker.currentOpacity ?? 0.5)) + "%";
  }
  const style = html("style");
  style.textContent = `
    #PanelUI-zen-gradient-generator[dual-palette] {
      --dp-soft: color-mix(in srgb, currentColor 6%, transparent);
      --dp-line: color-mix(in srgb, currentColor 13%, transparent);
      --dp-accent: light-dark(#4e46b8,#bcb4ff);
      /* Ignore stale DOM from BetterZenGradientPicker after a Sine reload. */
      & :is(#PanelUI-zen-gradient-generator-scheme,#zen-picker-secondary-row,
        #zen-picker-lightness-wrapper,#zen-grain-reset-label,#zen-picker-favorite-save,
        #zen-picker-randomize,#zen-picker-palette-cycle) {display:none !important}
      & .zen-theme-picker-gradient > :is(input,button,[id^="zen-picker-"]):not(.zen-theme-picker-dot) {
        display:none !important;
      }
      & #zdp-header {
        display:grid; grid-template-columns:1fr 1fr 82px; gap:5px;
        padding:4px; border-radius:14px; background:var(--dp-soft);
        margin:0; box-sizing:border-box; flex:none;
      }
      & #zdp-header button {
        appearance:none !important; font:inherit; font-size:13px; font-weight:550;
        color:inherit; background:transparent; display:flex; align-items:center;
        justify-content:center; gap:8px; padding:0; margin:0; min-width:0;
        height:34px; border:1px solid transparent; border-radius:10px;
        cursor:pointer; box-sizing:border-box;
      }
      & #zdp-header button:hover {background:var(--dp-soft)}
      & #zdp-header button:focus-visible {outline:2px solid var(--dp-accent);outline-offset:1px}
      & #zdp-header button[aria-pressed=true]:not(#zdp-auto) {
        background:light-dark(white,#45454c); border-color:var(--dp-line);
        box-shadow:0 1px 3px #0002;
      }
      & #zdp-header button span {
        width:17px;height:17px;border-radius:50%;box-shadow:inset 0 0 0 1px #82828b66;
      }
      & #zdp-header #zdp-auto span {
        width:7px;height:7px; background:currentColor;opacity:.42;
      }
      & #zdp-header #zdp-auto[aria-pressed=true] {
        color:var(--dp-accent);background:color-mix(in srgb,var(--dp-accent) 11%,transparent);
      }
      & #zdp-header #zdp-auto[aria-pressed=true] span {opacity:1}
      & .zen-theme-picker-gradient {border-radius:14px;box-shadow:inset 0 0 0 1px var(--dp-line)}
      & #PanelUI-zen-gradient-generator-color-actions {
        background:light-dark(#ffffffe0,#242429e6);border-radius:18px;
        padding:3px 6px;bottom:10px;box-shadow:0 1px 5px #0002;
      }
      & #PanelUI-zen-gradient-generator-color-actions button {border-radius:50% !important}
      & #PanelUI-zen-gradient-generator-controls {padding:0 !important}
      & #PanelUI-zen-gradient-colors-wrapper {
        display:grid !important;grid-template-columns:minmax(0,1fr) 66px;
        grid-template-rows:16px 55px; gap:3px 24px !important;
        align-items:center;padding:10px 14px 7px !important; margin:0 !important;
        background:var(--dp-soft);border-radius:14px;box-sizing:border-box;
      }
      & :is(#zdp-opacity,#zdp-texture) {
        font:inherit;font-weight:550;font-size:12px;opacity:.85;white-space:pre;
        font-variant-numeric:tabular-nums;grid-row:1;
      }
      & #zdp-opacity {grid-column:1}
      & #zdp-texture {grid-column:2;text-align:center}
      & #PanelUI-zen-gradient-opacity-wrapper {grid-area:2/1;min-width:0}
      & #PanelUI-zen-gradient-generator-texture-wrapper {grid-area:2/2;justify-self:center}
      & #PanelUI-zen-gradient-slider-wave {display:none !important}
      & #PanelUI-zen-gradient-generator-opacity {
        width:100% !important;box-sizing:border-box;height:32px;appearance:none;
      }
      & #PanelUI-zen-gradient-generator-opacity::-moz-range-track {
        background:var(--dp-line) !important;height:6px !important;border-radius:6px;
      }
      & #PanelUI-zen-gradient-generator-opacity::-moz-range-progress {
        background:var(--dp-accent) !important;height:6px !important;border-radius:6px;
      }
      & #PanelUI-zen-gradient-generator-opacity::-moz-range-thumb {
        background:white !important; width:15px !important;height:15px !important;
        border:2px solid var(--dp-accent);box-shadow:0 1px 4px #0003;
      }
    }`;
  doc.documentElement.append(style);
  view.prepend(header);
  byId("colors-wrapper").append(opacity, texture);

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
      const result = render.call(this, space, skip, theme);
      refresh();
      return result;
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
    } finally { switching = false; refresh(); }
  }
  const changed = () => w.setTimeout(() => { switchMode(); refresh(); }, 0);
  prefs.addObserver(scheme, changed);
  media.addEventListener("change", changed);
  panel.setAttribute("dual-palette", "true");
  panel.addEventListener("popupshowing", event => {
    if (event.target !== panel) return;
    selection = null;
    switchMode();
    refresh();
  });
  // Capture runs before Zen serializes its dots on popuphidden. The outgoing
  // edit was already captured by onWorkspaceChange, including the last drag.
  panel.addEventListener("popuphidden", event => {
    if (event.target !== panel) return;
    flush();
    selection = null;
    switchMode();
  }, true);
  w.addEventListener("unload", () => {
    prefs.removeObserver(scheme, changed);
    media.removeEventListener("change", changed);
    flush();
  }, { once: true });
  const active = spaces.getActiveWorkspace();
  if (read(active)) picker.onWorkspaceChange(active);
})().catch(error => console.error("Zen Dual Palette", error));
