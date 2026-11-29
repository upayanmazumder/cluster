# Linux game presets and diagnostic history

These are saved starting presets from 2026-11-28, not universal benchmark results.
Read [machine context](machine.md) before applying them.
Read the live configuration and installed version before using any numeric enum.

Path abbreviations below:

```text
S = ~/.local/share/Steam/steamapps
D(APPID) = S/compatdata/APPID/pfx/drive_c/users/steamuser/Documents
```

The dotfiles manifest contains exact graphics-only overrides for the seven games after RDR2.
The separate RDR2 XML stores its intended preset.
Neither file proves the currently running game accepted the values.

## Red Dead Redemption 2 — Steam 1174180

Configuration: `D(1174180)/Rockstar Games/Red Dead Redemption 2/Settings/system.xml`.

Saved target:

- `advancedGraphics/API = kSettingAPI_DX12`.
- Output 1440×900, fullscreen, 120 Hz, half-refresh VSync.
- `graphics/fsr2Index = 1`, the recorded FSR Quality selection.
- `graphics/fsr2Sharpen = 0.300000`.
- Ultra textures, 8× anisotropic filtering, reduced shadows, reflections, grass distance, water physics, and volumetrics.
- HDR, motion blur, MSAA, FXAA, and tree tessellation disabled.
- Steam launch option `MANGOHUD_CONFIG=read_cfg,fps_limit=0 gamemoderun mangohud %command%`, without the generic wrapper or another scaling layer.

Quality escalation: test 1920×1200 with FSR Quality only after obtaining a gameplay baseline.
It raises the internal rendering target from approximately 960×600 to 1280×800.
It can improve fine detail but costs GPU time.
Do not present that recommendation as an applied or benchmarked upgrade.

Observed incidents:

1. The lower-resolution game occupied about one-quarter of the screen area.
2. The owner selected fullscreen at 120 Hz, which corrected the window size.
3. The HUD and subtitles remained visible while the 3D scene was black.
4. The Vulkan-to-DirectX 12 change retained FSR rather than permanently disabling it.
5. A later owner screenshot showed actual rendered gameplay on the DirectX 12 path.
6. A subsequent configuration check found 2560×1600, FSR off, HDR on, and other values different from the intended preset.
7. The preset was restored while the game was closed.
8. MangoHud injection and a visible overlay were confirmed after a Steam/game restart.

The configuration reset's cause was not established.
Do not claim that changing the API necessarily resets all settings.
Preserve the current GPU description and let the game normalize resolution identifiers.
Check both fullscreen mode and actual output size after restart.
The renderer can report a native-size output surface without revealing the internal FSR resolution.

Verification boundary: gameplay rendering appeared, but sustained gameplay FPS and image stability were not measured.
The observed 58–60 FPS readings were from startup/loading.
Disabling FSR remains a reversible diagnostic test, not proof that this GPU cannot use FSR.

## Counter-Strike 2 — Steam 730

Configuration: `~/.local/share/Steam/userdata/*/730/local/cfg/cs2_video.txt`.
Resolve the active Steam account before choosing a file.

Saved changes:

- 1680×1050 native Wayland fullscreen, refresh numerator 120000 and denominator 1000.
- `setting.r_csgo_cmaa_enable = 1` and `setting.msaa_samples = 0`.
- `setting.r_texturefilteringquality = 4` and `setting.videocfg_texture_detail = 1`.
- `setting.videocfg_dynamic_shadows = 1` to retain useful player-shadow information.
- Low effect settings remain, and VSync stays off for responsiveness.
- The existing FSR setting remains unchanged.

The earlier preset did not reliably enter fullscreen on this fractional-scale desktop.
Lowering the output reduces rasterization work without forcing a stretched aspect ratio.
CMAA2 is the chosen inexpensive edge treatment.
Check enemy visibility and frame times before changing shadow behavior further.
Do not apply cinematic VSync or a global frame cap automatically to this game.

Observed on 2026-11-29: native Wayland CS2 filled the panel while MangoHud reported 1680×1050 rendering.
The visible counter was a menu sample, not a gameplay benchmark.

The launcher policy explicitly sets `SDL_VIDEO_DRIVER=wayland` and `SDL_VIDEO_WAYLAND_SCALE_TO_DISPLAY=0`.
It uses the supported `-fullscreen_windowed` mode and explicit output dimensions.
A CS2-only fullscreen rule lives in dotfiles `home/.config/hypr/custom/rules.lua`.
Saved video flags and `-fullscreen` alone did not establish actual fullscreen.
The XWayland compositor-only fullscreen attempt also left an undersized image.
Keep the desktop's global XWayland scaling policy unchanged.
Source: [SDL's native Wayland scaling contract](https://wiki.libsdl.org/SDL3/SDL_HINT_VIDEO_WAYLAND_SCALE_TO_DISPLAY).

## BeamNG.drive — Steam 284160

Active profile: `~/.local/share/BeamNG/BeamNG.drive/current/settings/`.
Main files: `settings.json` and `game-settings.json`.
The adjacent `BeamNG.drive.cloud/settings/cloud/settings.json` held gameplay preferences, not the active graphics overrides.

Saved main settings:

```text
GraphicDisplayResolutions = "1920 1200"
GraphicDisplayModes = "Fullscreen"
GraphicDisplayRefreshRates = 120
GraphicAntialias = 4
GraphicAntialiasType = "fsrCustom"
GraphicUpscalingQuality = 0.66666666666667
GraphicUpscalingSharpness = 0.25
GraphicTextureQuality = "Normal"
GraphicMeshQuality = "Normal"
GraphicOverallQuality = "Custom"
GraphicAnisotropic = 8
fpsLimitEnabled = true
fpsLimit = 60
```

Keep these renderer preferences consistent:

```text
$pref/TS/detailAdjust = 1.0
$pref/Reflect/refractTexScale = 1.0
$pref/Video/defaultAnisotropy = 8
$pref/Video/textureReductionLevel = 0
```

Dynamic reflections and mirrors remain disabled.
SSAO remains disabled, and lighting, shadows, and terrain remain Low.
Do not alter traffic counts, steering assists, physics, or vehicle mods to claim a graphics improvement.
Large traffic workloads can remain simulation-limited regardless of output resolution.

Version-specific evidence:

- Installed version 0.40.6 exposes native temporal reconstruction.
- Its `lua/ge/extensions/core/settings/graphic.lua` defines `fsrCustom` and fractional render scale.
- Low lighting supports temporal reconstruction. Lowest lighting does not.
- Normal textures map to `textureReductionLevel = 0`.
- The renderer log confirmed `recreating FSR 3 (custom) 1280x800 -> 1920x1200`.
- The menu rendered successfully, and the compositor reported a fullscreen window.

This is built-in FSR reconstruction, not a mod and not frame generation.
Confirm the available modes again after game updates.
The menu check does not establish traffic-heavy gameplay FPS.

## Kerbal Space Program — Steam 220200

Configuration: `S/common/Kerbal Space Program/settings.cfg`.
The observed installation uses the native Linux build.

Saved graphics changes:

```text
SCREEN_RESOLUTION_WIDTH = 1920
SCREEN_RESOLUTION_HEIGHT = 1200
FULLSCREEN = True
ANTI_ALIASING = 4
TEXTURE_QUALITY = 0
LIGHT_QUALITY = 4
SHADOWS_QUALITY = 2
FRAMERATE_LIMIT = 60
```

The previous output was 1600×900, which did not match the panel aspect ratio.
Full-resolution textures and 4× AA preserve spacecraft detail while reduced lights and shadows offset some GPU cost.
Do not change `PHYSICS_FRAME_DT_LIMIT`, vessel budgets, simulation settings, or saved craft for an FPS claim.
Complex vessels can remain CPU/simulation-limited.

Verification: saved configuration and preservation checks passed. Gameplay remains unmeasured.

## Max Payne 2 — Steam 12150

Graphics settings live in `S/compatdata/12150/pfx/user.reg`.
The relevant registry sections are under `Software\\Remedy Entertainment\\Max Payne 2`.
Do not publish the whole registry.

Saved changes:

- Video Settings: Display Width 1920 and Display Height 1200.
- Advanced Settings: Antialiasing 0, disabling the previous MSAA selection.
- Existing `scripts/MaxPayne2.WidescreenFix.ini`: `[GRAPHICS] SMAA = 1`.
- Existing `scripts/dxwrapper.ini`: retain `LimitPerFrameFPS = 60`.

The installed wrapper already enables Direct3D 8-to-9 conversion and its Direct3D 9 wrapper.
The existing widescreen plugin documents that SMAA requires this conversion and does not work with MSAA.
No new plugin, controller change, or save-location change was installed.
Do not remove the conservative cap merely because the panel supports 120 Hz.
Older engine behavior needs a separate timing and physics check.

Verification: registry values, plugin setting, recovery copies, and unrelated-value preservation passed.
Gameplay FPS remains unmeasured.

## Max Payne 3 — Steam 204100

Configuration: `D(204100)/Rockstar Games/Max Payne 3/graphics.xml`.

Saved changes:

- Width 1920, Height 1200, RefreshRate 120, Fullscreen 1.
- `MSAA = 0`, `Tessellation = 0`, and `ReflectionQuality = 1`.
- Existing `FXAA = 2`, high shaders, texture setting, and anisotropic setting remain.
- Existing DirectX selection remains unchanged.

The previous preset combined MSAA and high tessellation at 1680×1050.
Removing these expensive features creates room for a clearer output resolution.
The game has no built-in FSR setting in this recorded preset.
Do not install an upscaling mod merely to make every game use FSR.

Verification: XML values and unrelated-field preservation passed. Actual performance remains unmeasured.

## Red Dead Redemption — Steam 2668510

Configuration: `D(2668510)/Rockstar Games/Red Dead Redemption/graphicsOptions.xml`.

Saved changes:

- Retain 1920×1200 output.
- Set RefreshRate 120 and Vsync 2, targeting every-other-frame presentation.
- Disable motion blur.
- Set ShadowQuality 1 and ShadowSoftness 1.
- Reduce WorldStreamingRadius to 100 and TerrainStreamingFactor to 5.
- Set TreeLevelOfDetail 2 and TreeImposterHighLodStreamingDistance 1024.
- Reduce GrassStreamingDistance to 150.
- Retain HDR off and the existing antialiasing/upscaler selection.

Do not infer the meaning of its AA or FSR numeric enums from RDR2's settings.
The existing upscaler selection was preserved because its mapping was not independently confirmed.
The inspected Steam manifest reported a pending update.
Resolve installation readiness through Steam before assessing launch failures or FPS.
Do not treat a pending update as a graphics fault.

Verification: saved XML assertions passed. Gameplay and installation readiness remain unverified.

## Trespasser — separate Wine installation

Installation directory:

```text
~/Games/trespasser-11/drive_c/Program Files (x86)/DreamWorks Interactive/Trespasser/
```

Its `tpass.ini` explicitly takes precedence over registry game settings.

Saved `[Settings]` changes in `tpass.ini`:

```text
Width=1920
Height=1200
Full Screen=1
Auto Settings=0
Safemode=0
```

Saved `[DisplayDX9]` changes in `trespasser.ini`:

```text
MultiSamplingLevel=4
FullscreenRefreshRate=120
RefreshInterval=2
```

Retain the existing DX9 renderer, `MaxFramerate=61`, VSync, and anisotropic filtering.
The installed renderer documentation describes refresh interval 2 as 60 updates on a 120 Hz display.
Sound, memory settings, draw-distance overrides, and the existing quality flag remain unchanged.
Do not copy the entire INI into Git because it contains installation-specific and private fields.
Do not confuse this prefix with the separate `~/Games/trespasser` directory.

Verification: saved INI assertions passed. Runtime behavior remains unverified.

## Sources and maintenance

- [BeamNG antialiasing and upscaling](https://documentation.beamng.com/support/troubleshooting/antialiasing_upscaling/)
- [Max Payne 3 optimization guide](https://www.nvidia.com/en-gb/geforce/news/max-payne-3-tweak-guide/)
- [Red Dead Redemption PC graphics options](https://rockstarintel.com/red-dead-redemption-pc-settings/)
- [RDR2 FSR image-quality comparison](https://www.techpowerup.com/review/red-dead-redemption-2-dlss-vs-fsr-2-0-comparison/)

Treat external guides as mechanisms and comparison evidence, not benchmarks for this laptop.
Preserve the observed/recommended distinction when updating these records.
