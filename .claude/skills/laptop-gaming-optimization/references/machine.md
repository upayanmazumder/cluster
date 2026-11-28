# Machine context and evidence boundaries

Recorded on 2026-11-28.
Recheck mutable state before using these observations.

## Hardware

| Component | Observed specification |
| --- | --- |
| Laptop | HP Pavilion 14-EY0789AU |
| CPU | AMD Ryzen 7 7840U, 8 cores / 16 threads |
| GPU | Radeon 780M integrated graphics, Phoenix |
| Memory | Approximately 16 GB installed, about 14 GiB visible to Linux |
| Internal panel | Samsung SDC4197 OLED, 2880×1800, 16:10, 120 Hz |
| Adaptive refresh capability | EDID advertises 48–120 Hz |
| Connected displays | Only the internal eDP-1 panel was connected during inspection |

The GPU shares system memory.
The inspected Linux driver reported 512 MiB of reserved VRAM and a separate shared-memory budget.
That reservation is not the GPU's total usable memory or a dedicated gaming GPU specification.
Do not increase memory budgets from these historical numbers without checking the current driver and workload.

Native 2880×1800 rendering is expensive for this integrated GPU.
1920×1200 is a useful quality-focused starting output for many games.
1440×900 remains an option when heavier workloads cannot maintain the desired performance.
Neither resolution guarantees 60 FPS.
Avoid 16:9 stretching on this 16:10 panel.

## Linux desktop stack

The active session was inspected again on 2026-11-28.
These are observations, not versions or appearance settings to impose on another installation.

| Role | Active component |
| --- | --- |
| Distribution and kernel | CachyOS, Linux 7.3.6-2-cachyos |
| Session starter | SDDM starts `start-hyprland` |
| Wayland compositor | Hyprland 0.57.2 |
| Desktop shell runtime | Quickshell 0.3.2, process `qs -c ii` |
| Active shell configuration | Illogical Impulse, panel family `ii` |
| Glass integration | Nothing Liquid, with the loaded `hyprglass` plugin |
| Login and interactive shell | fish |
| X11 compatibility | XWayland 24.1.15 |
| Graphics driver | amdgpu kernel driver and RADV/Mesa 26.3.1-5 |

Hyprland, Quickshell, and fish have different roles.
Quickshell draws the desktop panels and controls. It is not the compositor.
The shell supports a separate Waffle panel family, but `ii` was selected during inspection.
Theme names in unrelated application files do not identify the active desktop shell.
Steam used Proton Experimental for RDR2.
Other games can use native Linux builds, different Proton versions, or existing compatibility plugins.

### Configuration ownership and load order

- `~/.config/hypr/hyprland.lua` is the Lua entry point.
- It loads the framework's `hyprland.*` modules before the corresponding `custom.*` overrides.
- `custom/general.lua` sets the 1.5 monitor scale and loads `custom/liquidglass.lua`.
- Optional monitor/workspace files and `hyprland.shellOverrides.main` load later.
- The upstream desktop base is the end-4/dots-hyprland-derived configuration.
- Keep persistent local overrides under `~/.config/hypr/custom/`, rather than editing framework defaults.
- `~/.config/quickshell/ii/shell.qml` loads `services/LiquidGlass.qml`.
- `~/.config/illogical-impulse/config.json` stores the selected panel family and glass preferences.
- `~/.local/lib/nothing-liquid/hyprglass.so` supplies compositor glass.
- The shell writes `~/.local/state/quickshell/user/generated/liquidglass.lua`.
- `custom/liquidglass.lua` reads that generated state and applies plugin settings and window opacity.

Do not edit the generated Lua file as the persistent source of truth.
The shell can overwrite it during preference changes.
Its service also applies changes through Hyprland's Lua interface.
Do not add legacy `.conf` syntax or X11 compositor workarounds to this Lua/Wayland setup.

### Display and presentation snapshot

| Setting | Observed value |
| --- | --- |
| Physical output | eDP-1, 2880×1800 at approximately 120.001 Hz |
| Compositor scale | 1.5 |
| Logical desktop size | 1920×1200 |
| HDR and color mode | SDR, sRGB preset, XRGB8888, HDR disabled |
| VRR | Capable at 48–120 Hz, currently disabled with `misc:vrr = 0` |
| Direct scanout | Disabled with `render:direct_scanout = 0` |
| Tearing permission | `general:allow_tearing = true`, but not actively tearing during inspection |
| XWayland scaling | `xwayland:force_zero_scaling = true` |
| X11 DPI resource | `Xft.dpi = 144` |
| Animations | Enabled |
| Built-in blur option | Enabled, with per-window rules able to suppress it |

The logical desktop size is not proof of a game's output or internal rendering resolution.
XWayland windows, fullscreen presentation, game output, and FSR reconstruction can use different coordinate sizes.
Read the game or renderer rather than inferring GPU workload from logical window dimensions.
Steam has a configured UI scaling hint of 1.5.
That hint and the X11 DPI resource are UI settings, not game rendering scales.

The framework includes immediate-presentation rules for Steam game classes and some game titles.
Global tearing permission does not prove that a particular game actually tears.
Check the current monitor's blocking reasons and the game's synchronization state.
VRR capability, direct scanout eligibility, and effective activation are also separate observations.
Built-in `no_blur` window rules do not establish that the separate glass plugin is disabled.

Keep game HDR disabled until the entire HDR presentation path is verified.
EDID HDR support alone does not establish working HDR output.
Do not enable VRR, direct scanout, or tearing globally merely to complete a game preset.
Use the charger and inspect thermal behavior during sustained gameplay.

### Two different game modes

**Quickshell's Game mode** controls desktop presentation.
Its quick toggle changes Hyprland animations, shadows, blur, gaps, borders, rounding, and tearing permission.
`Appearance.qml` detects that mode through the compositor's `animations:enabled` option.
The glass service follows this state, disables shell and window glass, and forces window opacity to 1.0.
Disabling animations manually can therefore also activate the shell's game-mode behavior.

The inspected mode was off: animations and glass were enabled.
The user's normal opacity preferences were active 0.94, inactive 0.92, and fullscreen 0.90.
Fullscreen alone does not force opaque presentation in this configuration.
These preferences are intentional appearance settings, not a demonstrated configuration error.
Do not change the game's gamma or HDR to compensate for compositor transparency.
For a clean performance or image-quality comparison, use the existing shell Game mode and verify its effective state.
Restore the owner's prior mode after a temporary test.
Do not kill Quickshell or install competing opacity rules for this purpose.

**Feral GameMode** is the separate performance service invoked through `gamemoderun`.
The installed version was 1.8.2, and its status was inactive during inspection.
`~/.config/gamemode.ini` requests renicing and screensaver inhibition. Its ineffective user-directory GPU stanza was removed during the audio task.
Its custom hooks select the performance power profile on entry and balanced on exit.
These are configured actions, not proof that every hook works or that every game activates the service.
The exit hook selects balanced rather than restoring an arbitrary previous profile.
Quickshell's toggle does not itself invoke Feral GameMode.
Likewise, MangoHud activation does not establish either game mode is active.

Hyprland reported no configuration errors during this inspection.
No compositor, display, glass, driver, or power setting changed during this context correction.

## Windows dual boot

The owner confirms this same PC also boots Windows for GTA V.
Windows edition, driver version, GTA edition, install location, settings, and gameplay FPS remain unverified.
Read [Windows and GTA V](windows-gta-v.md) before recommending or editing GTA settings.
Do not assume the Windows profile equals its Linux or Proton counterpart.
Do not mount or edit the Windows installation automatically.
Never write a Windows volume that is hibernated or left in Fast Startup state.
Do not change boot configuration, BitLocker, firmware, or account settings for game tuning.

## Canonical local paths

The cluster repository owns this reusable skill:

```text
~/dev/upayanmazumder/cluster/.claude/skills/laptop-gaming-optimization/SKILL.md
```

The dotfiles repository stores deployable settings and deployment notes:

```text
~/dev/upayanmazumder/dotfiles/scripts/gaming/rdr2-780m.xml
~/dev/upayanmazumder/dotfiles/scripts/gaming/780m-presets.json
~/dev/upayanmazumder/dotfiles/docs/machine.md
```

The JSON file records selected overrides, not complete replacement files.
Preserve unlisted controls, audio settings, saves, mods, and gameplay preferences.
Use the manifest as a reference and recheck it against the running game.
Do not apply all historical settings automatically when this skill loads.

The managed discovery skill uses the same `laptop-gaming-optimization` name.
Its local wrapper points to the canonical cluster skill rather than duplicating the reference material.
The dotfiles mirror preserves that wrapper for workstation recovery.
A path reference does not install the game or apply a preset.

## Overlay and launch boundaries

The recorded live configuration is `~/.config/MangoHud/MangoHud.conf`.
It requests FPS, frame times, temperatures, GPU/CPU information, and a 60 FPS cap.
Right Shift + F12 toggles its visibility.
Check the live file before quoting its cap or shortcut.
Simply starting Steam with a new environment does not prove an already-running client changed a game's launch environment.

The existing `~/Scripts/bin/game-launch` wrapper points into dotfiles.
It now requests GameMode and MangoHud without forcing gamescope, spatial FSR, or a resolution.
The former forced 1440×900-to-panel scaling path was removed to avoid duplicating native reconstruction.
RDR2 retains a direct Steam launch with explicit MangoHud limiter override.

All seven installed Steam games have reviewed launch options in dotfiles `scripts/gaming/launch-options.json`.
Native in-game limiters remain authoritative for RDR2, BeamNG, KSP, and Max Payne 2.
CS2 targets 120 FPS through MangoHud, with VSync off.
Its per-game SDL3 Wayland override and CS2-only fullscreen rule avoid the observed XWayland scaling failure.
The repaired rendering target is 1680×1050. The desktop remains at its native mode and scale.
Max Payne 3 and Red Dead Redemption retain the 60 FPS MangoHud default.
Red Dead Redemption still has a pending Steam update.
The separate Trespasser desktop entry selects the existing `trespasser-11` prefix and preserves its renderer's own cap.
These settings do not configure Windows GTA V or prove measured gameplay performance.

Right Shift + F12 toggles the HUD. Left Shift + F2 records a 30-second local sample.
Logs stay in private `~/.local/state/MangoHud`, with uploads disabled.
Both 64-bit and 32-bit overlay and GameMode packages were already installed.

Steam's `userdata/*/config/localconfig.vdf` contains private account material.
Read only the necessary game record.
Never copy the full file into either repository or print surrounding credentials.
Stop Steam before editing the file outside its interface.
Preserve existing launch arguments rather than replacing them indiscriminately.

## Recovery and verification history

The recorded tuning session preserved adjacent recovery copies:

- RDR2: `system.xml.before-780m-tuning-*`, `system.xml.before-dx12-*`, and `system.xml.before-preset-restore-*`.
- Other game settings: `<filename>.before-780m-YYYYMMDD-HHMMSS`.
- Steam launch record: `localconfig.vdf.before-rdr2-mangohud-*`.

Restore only the affected file while its application is closed.
Never publish recovery copies containing account or registry data.

The seven-game preset check passed 70 setting assertions across 10 files.
It also checked recovery copies and preservation of unrelated preferences.
Selected published files passed secret scans.
This proves saved configuration consistency, not seven successful gameplay benchmarks.

BeamNG's actual menu rendered, and its log confirmed 1280×800 to 1920×1200 FSR reconstruction.
RDR2 gameplay appeared in the owner's screenshot after the renderer change.
The observed MangoHud readings around 58–60 FPS were startup/loading readings, not measured gameplay results.
No sustained gameplay average, 1% low, or frame-time percentile was established for these presets.
