# Zen Dual Palette

Choose **Settings > Sine Mods > Zen Dual Palette > Theme palette**, or use the dropdown at the bottom of the picker. The three choices are exclusive.

| Mode | Scheme buttons | What happens |
| --- | --- | --- |
| Default Zen Theme Palette | Star, sun, moon | Zen controls the scheme and keeps one workspace gradient. This is the initial setting. |
| Auto Light/Dark theme | Star | Pick colors once. Zen follows the system. Auto adjusts the same colors for black text and icons in light mode and white in dark mode. |
| Manual Light/Dark theme | Sun, moon | Edit each palette independently. The browser previews the selected scheme while the picker is open, then follows the system again when it closes. |

## Auto contrast

Choose **Soft**, **Balanced**, **High** or **Maximum**. The picker shows this setting only in Auto. The Sine setting has the same effect. Changes repaint the current theme without modifying the original color stops.

For example, Balanced maps light green `#90EE90` to `#90EF90` in light mode and `#365936` in dark mode. The four levels target minimum ratios of 5, 7, 10 and 14 to 1 against the generated opaque stops. Actual contrast can vary with opacity, texture, wallpaper, gradients and other themes.

## Picker controls

The layout uses Zen's native dot canvas, swatches, wave slider and texture dial. When [BetterZenGradientPicker](https://github.com/JustAdumbPrsn/BetterZenGradientPicker) is running, it supplies its own additional controls. Disable its experimental lightness inversion when using Auto to avoid applying two color transformations.

Without that mod, a compact second row provides a lightness slider for regular dots, an angle dial for multi-color gradients and a favorite button. Drag horizontally or scroll over the dial to rotate the base gradient. Double-click to reset. Click the heart to save a palette, click again to restore it, or Shift-click to replace it. The standalone controls cover common edits and do not reproduce every BetterZenGradientPicker feature.

## Install or update

Add `techatoms7/zen-dual-palette` in Sine or check for updates, then fully restart Zen. This privileged browser script runs locally. Review [the source](dual-palette.uc.js) before allowing third-party scripts.

Version 0.3.0 targets Zen 1.26b. To use saved pairs from 0.2.0, select Manual. The mod keeps these under `zen.dual-palette.v1.` and stores its other preferences under `zen.dual-palette.`. Default and Auto share the original workspace gradient. The mode is profile-wide and Manual previews can affect other windows because Zen's scheme preference is shared. Avoid editing a workspace in two windows at the same time. Private windows skip the script.

Run `node test.cjs` to test mode transitions with a simulated picker and check 32,768 color and contrast combinations. Live rendering still needs verification in Zen.
