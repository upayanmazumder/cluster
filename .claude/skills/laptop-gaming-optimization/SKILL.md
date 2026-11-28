---
name: laptop-gaming-optimization
description: Tune laptop games for stable FPS, clean image quality, and device-specific audio. Covers Radeon 780M, Hyprland/Quickshell, game modes, and Windows dual boot.
---

# Laptop gaming optimization

Use this skill for game graphics, frame pacing, display sizing, rendering faults, game audio, and device switching on this workstation.
This is workstation guidance, not a Kubernetes deployment procedure.
Do not change cluster resources to tune a local game.

## Load the relevant context

1. Read [hardware and operating systems](references/machine.md).
2. Read the relevant entry in [Linux game presets and evidence](references/games.md).
3. For game audio, device switching, or GameMode interactions, read [Linux audio policy](references/audio.md).
4. For GTA V, read [Windows and GTA V](references/windows-gta-v.md).
5. Recheck the running system and game configuration before applying historical values.

The owner prioritizes clean edges and good image quality alongside smooth frame rates.
The requested range is roughly 60–120 FPS where the hardware permits it.
Prefer stable 60 FPS over unstable peaks or aggressive upscaling artifacts.
Never promise that every game reaches this range.
Preserve existing controls, saves, mods, accessibility settings, and simulation behavior.

## Separate targets from evidence

Use these labels in reports:

- **Saved:** configuration values exist on disk.
- **Observed:** the running application, screenshot, or renderer log confirms the state.
- **Measured:** a specified gameplay sample supplies FPS and frame-time evidence.
- **Recommended:** a proposed setting lacks a gameplay measurement on this machine.

A parsed configuration does not prove that the game accepted it.
A menu counter does not establish gameplay performance.
One screenshot cannot establish frame-time stability or moving-edge shimmer.
Never report the panel refresh rate as the game's FPS.

## General tuning procedure

1. Identify the OS, game edition, renderer, launcher, and active profile.
2. Inspect connected displays, native resolution, refresh rate, scaling, and adaptive refresh.
3. Identify the active Quickshell configuration, glass plugin, and both game-mode states.
4. Check charger status, memory pressure, temperatures, and active FPS instrumentation.
5. Preserve a timestamped recovery copy before editing configuration.
6. Close the target game before editing its files.
7. Change one performance mechanism at a time when diagnosing a fault.
8. Start the game through its normal launcher.
9. Confirm settings in the actual game surface or renderer log.
10. Measure a short, repeatable gameplay segment without concurrent games.
11. Record the tested OS, game version, renderer, settings, and result.

Ask before closing unrelated applications or interrupting unsaved gameplay.
Do not terminate a game forcibly to simplify configuration changes.
Do not edit Steam's account configuration while Steam runs.
Do not assume game files remain unchanged after startup or shutdown.
Do not make configuration files read-only to conceal an unexplained reset.

## Image quality mechanisms

**Resolution:** distinguish panel resolution, game output resolution, and internal rendering resolution.
Keep the panel's 16:10 aspect ratio unless the game requires another ratio.
A lower-resolution window does not automatically become a correctly scaled fullscreen image.
Confirm the image fills the intended display area.
The 1.5 compositor scale gives a 1920×1200 logical desktop on this panel.
That logical size does not identify a game's physical output or internal render size.

**Temporal upscaling:** prefer the game's built-in FSR 2 or later where suitable.
FSR 1 uses spatial upscaling without motion vectors or frame history.
FSR 2 and later temporal upscalers use motion information and prior frames to reconstruct detail.
Quality mode commonly uses about two-thirds of the output resolution on each axis.
Check the game's implementation instead of assuming all FSR versions use identical controls.
Higher output resolution can improve edge stability but adds reconstruction cost.

**Spatial upscaling:** gamescope FSR and legacy Wine fullscreen FSR differ from temporal FSR inside a game.
Do not add either automatically when a game already reconstructs its image.
Avoid multiple scaling and sharpening passes unless a controlled comparison supports them.
Keep the generic wrapper out of RDR2's established launch path.

**Antialiasing:** CMAA2, FXAA, SMAA, temporal AA, and MSAA have different quality and performance costs.
Prefer temporal reconstruction for unstable thin detail where supported.
Use inexpensive native AA for older games when it preserves a cleaner image.
Expensive MSAA can consume integrated GPU bandwidth and shared memory.
Do not combine incompatible AA methods, such as the installed Max Payne 2 plugin's SMAA and MSAA.

**Sharpening:** use modest values rather than compensating for extremely low rendering resolution.
Excess sharpening can produce halos and emphasize shimmering edges.
The recorded RDR2 and BeamNG starting values are 0.30 and 0.25, respectively.

**Textures and effects:** preserve useful texture detail within memory limits.
Reduce reflections, shadow distance, grass distance, volumetrics, and tessellation before removing all visual detail.
Textures also consume shared memory, so highest quality is not always safe.
Do not falsify video memory budgets or increase BIOS reservations without a separate, evidence-backed need.

## Frame pacing and presentation

- Retain the panel's 120 Hz mode where the game and compositor handle it correctly.
- A 60 FPS cap can provide regular presentation on a fixed 120 Hz display.
- Half-refresh VSync means 60 FPS only when the effective display mode is 120 Hz.
- VSync, frame caps, and adaptive refresh solve different presentation problems.
- Adaptive refresh support does not mean the compositor currently enables it.
- Keep latency-sensitive CS2 settings separate from cinematic game settings.
- Preserve conservative caps for older engines with timing or physics risks.
- Frame generation is not equivalent to increasing the underlying simulation and input rate.

Check every layer before diagnosing a cap: game, plugin, MangoHud, compositor, and driver.
MangoHud's current global configuration can cap games at 60 FPS when the overlay is active.
Do not change that global cap to tune one game.
Use a reviewed per-game configuration when a different cap is appropriate.

Use the desktop's existing presentation controls rather than a competing compositor workaround.
This machine runs Hyprland with Quickshell's Illogical Impulse shell and the Nothing Liquid/hyprglass integration.
Quickshell's Game mode controls visual effects and forces opaque windows.
Feral GameMode controls separate performance requests through `gamemoderun`.
They are not interchangeable, and neither is established by enabling MangoHud.
Normal fullscreen opacity is 0.90, so confirm opaque game-mode presentation before judging brightness or image quality.
Preserve the owner's normal appearance and restore temporary test settings.
Read [the desktop stack and load order](references/machine.md) before changing shell or compositor behavior.

## Render fault procedure

A black 3D scene with visible HUD is a rendering fault, not ordinary cinematic letterboxing.
Treat a user screenshot or observation as evidence.
Do not repeatedly dismiss the fault as a loading transition.

1. Preserve the failing configuration.
2. Identify whether HUD, menus, and the scene render independently.
3. Test one reversible change, such as disabling reconstruction or changing the graphics API.
4. Restart when the API or game requires it.
5. Check actual scene rendering before resuming performance tuning.

RDR2's Vulkan configuration produced this symptom during the recorded session.
The DirectX 12 path with FSR enabled later displayed gameplay.
This does not prove FSR caused the original fault or that Vulkan always fails on this GPU.
Do not downgrade drivers, erase caches, or install graphics mods as an unexplained first response.

## Instrumentation and persistence

The baseline Steam launch option requests both GameMode and MangoHud:

```text
gamemoderun mangohud %command%
```

Use the game-specific options in dotfiles `scripts/gaming/launch-options.json` instead of applying the baseline indiscriminately.
They retain shared HUD settings while overriding its limiter for CS2 and games with their own frame caps.

The local overlay toggle is Right Shift + F12.
Check actual injection and visible output instead of assuming the launcher applied it.
If desktop control is unavailable, report the limit accurately.
Never fabricate a screenshot, FPS reading, or successful settings change.

The canonical mechanism and evidence guide is this skill.
The dotfiles repository owns deployable workstation presets and the local discovery wrapper.
See [the machine reference](references/machine.md) for paths and recovery boundaries.
Keep private Steam files, complete Wine registries, and save data outside Git.

Sources: [MangoHud usage](https://github.com/flightlessmango/MangoHud#normal-usage), [BeamNG AA and reconstruction](https://documentation.beamng.com/support/troubleshooting/antialiasing_upscaling/).
