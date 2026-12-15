# Zen Dual Palette

Edit separate **Light** and **Dark** gradients for each workspace without switching your browser out of **Auto**. The two color samples above the canvas show what you saved.

## Use the picker

1. Open the workspace theme picker. Click **Light** and set your colors, opacity and texture.
2. Click **Dark** and edit the other palette. Both start from your existing gradient. Changes save automatically.
3. Leave **Auto** highlighted to follow the system. Close the picker to return to the palette for the current appearance.

If Zen was already set to a fixed scheme, click **Auto** once to enable automatic switching. Clicking a highlighted **Auto** locks Zen to the selected appearance. This is a global Zen setting. The Light and Dark previews are temporary.

## Install or update

- In **Settings > Sine Mods**, install from GitHub using `techatoms7/zen-dual-palette`. Sine needs permission to run JavaScript from outside its store. Review [the script](dual-palette.uc.js) first because it runs with browser privileges.
- Already installed? Check for updates in Sine and restart Zen. Version 0.2.0 keeps your 0.1.0 palette pairs.
- Keep other gradient picker replacements disabled. If a stray slider, heart or Reset label remains, fully exit and restart Zen to unload the old scripts.

## Compatibility and data

Experimental. Targets Zen 1.26b and uses internal picker methods. Run `node test.cjs` for simulated picker tests. Live Sine testing is pending. Private windows are skipped. Simultaneous edits in different windows may overwrite each other.

The script stores pairs locally in `zen.dual-palette.v1.` preferences keyed by workspace ID. It makes no network requests. Zen still saves its native single theme. To remove the mod, disable it in Sine and restart. To erase saved pairs too, reset the matching preferences in `about:config` after disabling the mod.
