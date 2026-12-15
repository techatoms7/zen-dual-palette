# Zen Dual Palette

Keep two gradients per workspace in Zen’s built-in theme picker. Switch between **Light** and **Dark** to edit each palette. **Auto** follows the color scheme Zen detects.

## Install with Sine

1. Open **Settings → Sine Mods** and find the option to add a mod from GitHub.
2. Enter `techatoms7/zen-dual-palette` and install. Sine needs permission to load JavaScript from outside its store. Review [the script](dual-palette.uc.js) before allowing it. It runs with browser privileges.
3. Restart Zen.

## Set up a workspace

Open the workspace theme picker, select **Light**, and choose your colors, opacity and texture. Switch to **Dark** and customize the second palette. Switch back to check the first, then select **Auto** if desired. Repeat for other workspaces. Both palettes start with the existing workspace theme. Zen’s scheme selection is global.

## Compatibility and data

Experimental. Targets Zen 1.26b and uses internal picker methods that can change with browser updates. Tested with a simulated picker using `node test.cjs`. Live Sine testing is pending. The mod skips private windows. Zen still decides toolbar text contrast. Simultaneous edits in different windows may overwrite each other.

The two palettes are stored in local preferences under `zen.dual-palette.v1.` followed by the workspace ID. There are no network requests in the script. Zen continues to save its own single workspace theme when you close the picker. To remove the mod, disable it in Sine and restart. To erase the saved pairs too, reset the matching preferences in `about:config` after disabling the mod.
