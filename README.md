# Zen Dual Palette

Choose **Settings > Sine Mods > Zen Dual Palette > Theme palette**, or use the dropdown at the bottom of the picker. The three choices are exclusive.

| Mode | Scheme buttons | What happens |
| --- | --- | --- |
| Default Zen Theme Palette | Star, sun, moon | Zen controls the scheme and keeps one workspace gradient. This is the initial setting. |
| Auto Light/Dark theme | Star | Pick colors once. Zen follows the system. Auto adjusts the same colors for black text and icons in light mode and white in dark mode. |
| Manual Light/Dark theme | Sun, moon | Edit each palette independently. The browser previews the selected scheme while the picker is open, then follows the system again when it closes. |

## Windows appearance switchers

Select **Auto Light/Dark theme** for one adaptive gradient, or **Manual Light/Dark theme** for two saved palettes. Default keeps one gradient unless you enable lightness inversion. In Manual, choosing the sun or moon holds a preview until you close the picker.

The **Windows appearance source** setting in Sine defaults to automatic detection. It starts with app mode, then follows whichever Windows setting changes. When both change together, app mode wins. If your switcher controls only the taskbar and Start menu, select **Windows system mode**. Choose **Windows app mode** to ignore taskbar changes.

On Windows, the script reads only the current user's `AppsUseLightTheme` and `SystemUsesLightTheme` values under the Personalize registry key. It never writes to the registry. It checks when notified, when Zen gains focus, and every two seconds while following Windows in a regular window. Unchanged readings skip repainting. When Windows values are unavailable it falls back to Zen's appearance signal.

### Zen Settings and websites

In 0.4.3, **Sync Zen Settings and website appearance with the Windows palette** is enabled by default in Sine. In Auto, Manual, or Default with inversion enabled, this lets the current palette drive Zen's interface and the light/dark preference reported to websites. Manual previews also change that signal until the picker closes.

Sync uses the profile-wide toolbar and content theme settings and sets Website appearance explicitly to Light or Dark. Closing a Manual preview reapplies the current Windows appearance, including any changes made during the preview. That affects other windows, including private tabs, even though the picker script skips private windows. Turn sync off in Sine to restore the previous preferences. Locked preferences are left alone. On a normal shutdown the last participating window restores the preferences managed by the mod.

Websites that have their own theme setting must follow the device or browser. For YouTube, choose **Profile picture > Appearance > Use device theme**. A site may need one refresh if it reads the appearance only at startup.

## Auto contrast

Choose **Soft**, **Balanced**, **High** or **Maximum**. The picker shows this setting only in Auto. The Sine setting has the same effect. Changes repaint the current theme without modifying the original color stops.

For example, Balanced maps light green `#90EE90` to `#90EF90` in light mode and `#365936` in dark mode. The four levels target minimum ratios of 5, 7, 10 and 14 to 1 against the generated opaque stops. Actual contrast can vary with opacity, texture, wallpaper, gradients and other themes.

## Picker controls

The standalone controls are inspired by [BetterZenGradientPicker](https://github.com/JustAdumbPrsn/BetterZenGradientPicker) by JustAdumbPrsn. If that mod is running, it supplies its own controls, inversion and favorites. To use the built-in tools below, leave the other picker disabled and restart Zen.

- **Wand** generates a gradient with two to six colors, a harmony, angle, opacity and grain. Four to six colors use a linear gradient. Zen's native add button still uses its own limit.
- **Palette** cycles through Full, Pastel, Vibrant, Dark, Deep Dark and B&W. Right-click to go backward.
- **Heart** saves the current gradient. Select a saved swatch to restore its colors, angle, opacity and texture. Click the filled heart again or right-click a saved swatch to remove it. Favorites are shared locally across workspaces. Existing 0.3.0 favorites are imported as you open each workspace and palette.
- **Second wave** adjusts regular dots' lightness. Drag or scroll the lower dial to rotate a multi-color gradient. Double-click to reset.
- **Lightness inversion** is optional in Sine settings for Default mode. It reflects light colors for dark appearances and dark colors for light appearances while keeping the original stops intact. Auto uses its own contrast adjustment. Manual uses your saved pair.
- **Mode and contrast menus** open above the controls. They use translucent backgrounds with a blur effect where supported. Arrow keys navigate the menu and Escape dismisses it.

## Install or update

Add `techatoms7/zen-dual-palette` in Sine or check for updates, then fully restart Zen. This privileged browser script runs locally. Review [the source](dual-palette.uc.js) before allowing third-party scripts.

Version 0.4.3 targets Zen 1.26b. To use saved pairs from 0.2.0, select Manual. The mod keeps these under `zen.dual-palette.v1.` and stores its other preferences under `zen.dual-palette.`. Default and Auto share the original workspace gradient. The mode is profile-wide and Manual previews can affect other windows because Zen's scheme preference is shared. Avoid editing a workspace in two windows at the same time. Private windows skip the script.

Run `node test.cjs` to test browser and website appearance, Windows switching, the generator, favorites, palettes, inversion and mode transitions with a simulated picker and check 32,768 color and contrast combinations. Live rendering still needs verification in Zen.
