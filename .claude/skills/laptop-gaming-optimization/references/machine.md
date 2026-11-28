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

## Linux environment

The observed environment was CachyOS, Linux 7.3.6-2-cachyos, Hyprland on Wayland, and the amdgpu kernel driver.
The RADV/Mesa version observed during RDR2 diagnosis was 26.3.1-5.
These versions are diagnostic history, not required versions to install.
Steam used Proton Experimental for RDR2.
Other games can use native Linux builds, different Proton versions, or existing compatibility plugins.

Observed monitor state:

- 2880×1800 at approximately 120 Hz.
- Compositor scale 1.5.
- Adaptive refresh capable, but VRR disabled in the active compositor state.
- SDR output with an sRGB management preset.
- HDR disabled in the compositor.

Keep game HDR disabled until the entire HDR presentation path is verified.
EDID HDR support alone does not establish working HDR output.
Do not impose compositor, power, or driver changes globally as part of one game's preset.
Use the charger and inspect thermal behavior during sustained gameplay.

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
It adds gamescope spatial FSR around a 1440×900 game image.
Do not combine it blindly with a game's own temporal reconstruction.
RDR2 uses direct Steam launch with MangoHud instead.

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
