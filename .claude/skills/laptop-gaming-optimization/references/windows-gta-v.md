# Windows dual boot and GTA V

## Confirmed scope

The owner uses this same laptop's Windows dual boot for GTA V.
This statement confirms intended platform use, not a specific game edition or installed settings.
No Windows configuration changes or GTA gameplay measurements occurred during the Linux tuning session.

Do not ask the owner to switch OS merely to write documentation.
Collect Windows evidence when that OS is available.
Do not edit an offline Windows volume from Linux as a substitute for verified Windows settings.

## Required evidence before applying a preset

1. Identify GTA V Legacy versus GTA V Enhanced in the launcher or game menu.
2. Confirm Windows detects the Radeon 780M and its installed AMD driver.
3. Confirm the active display, aspect ratio, resolution, refresh rate, and HDR state.
4. Inspect the game's actual graphics menu and active configuration location.
5. Preserve the existing configuration before changing it.
6. Check gameplay FPS, frame times, temperatures, and memory pressure with the existing overlay.

The common Legacy settings location is the Windows Documents folder under `Rockstar Games\GTA V\settings.xml`.
Resolve the actual Documents location because OneDrive or redirection can change it.
Do not assume Enhanced uses the same folder or XML schema.
Do not transplant RDR2 XML values or Linux Proton configuration into GTA.
Never publish Rockstar profiles, authentication data, saves, or the full redirected Documents tree.

## Conservative Legacy starting recommendation

These values are recommendations, not an applied Windows preset:

- Use fullscreen at 1920×1200 with the display at 120 Hz where available.
- Begin with a stable 60 FPS target rather than forcing 120 FPS.
- Enable FXAA for inexpensive edge treatment.
- Disable MSAA and reflection MSAA initially.
- Keep texture quality High if the actual memory budget permits it.
- Use modest anisotropic filtering, then compare texture clarity and bandwidth cost.
- Start shadows, reflections, water, and shader effects around Normal or High according to measured cost.
- Reduce grass quality and distance scaling before sacrificing all texture detail.
- Disable optional advanced shadow and extended-distance features initially.
- Leave population controls unchanged unless the owner accepts the gameplay-density tradeoff.
- Avoid raised internal frame scaling or supersampling until there is measured GPU headroom.

GTA V Legacy does not gain built-in temporal FSR merely because the Radeon driver supports other scaling features.
Do not label driver spatial upscaling as the game's temporal FSR.
Do not install DLL-based graphics injectors to meet a preset requirement.

## Enhanced decision

Enhanced has a different graphics pipeline and higher system requirements.
Check [Rockstar's current requirements](https://support.rockstargames.com/articles/lMQXeP2Z1mN3g9oZiBZFR/grand-theft-auto-v-pc-system-requirements) against the actual Windows environment.
The integrated GPU and shared-memory design require caution.
Do not claim guaranteed 60 FPS, full compatibility, or a specific VRAM allocation from the CPU name alone.

If Enhanced is installed and works:

1. Use only the AA and upscaling options exposed by that edition.
2. Prefer built-in FSR Quality when available and useful at the chosen output resolution.
3. Reduce optional ray-tracing features where the interface permits it.
4. Confirm which lighting or tracing features cannot be disabled before estimating their cost.
5. Keep optional frame generation off during baseline measurements.
6. Compare the same gameplay segment before accepting a quality or performance claim.

If Enhanced cannot meet the owner's quality and responsiveness target, recommend Legacy as an alternative.
Do not uninstall Enhanced, install another edition, or migrate an Online profile automatically.
Edition choice, save compatibility, Online progress, and available features are separate user tradeoffs.

## Windows presentation and driver boundaries

- First use the game's own resolution, AA, VSync, and limiter controls.
- A 120 Hz panel can display a correctly paced 60 FPS game without requiring 120 rendered frames.
- Use a per-game driver profile only when the game lacks a suitable control.
- Avoid stacking game scaling, Radeon Super Resolution, and other scaling tools.
- Distinguish built-in temporal FSR, driver spatial scaling, and driver frame generation.
- Do not enable AFMF, Anti-Lag, Chill, sharpening, or forced AA globally as a default package.
- Record any per-game driver changes and a rollback path.
- Leave HDR off unless Windows and the game both show a verified HDR presentation path.
- Preserve the existing power and thermal safety limits.

Do not disable antivirus, memory protection, driver signing, anti-cheat, or account security to improve FPS.
For GTA Online, avoid unsupported injectors, replacement graphics DLLs, and anti-cheat workarounds.
Do not modify game files to bypass compatibility or security checks.

## Measurement and next report

MangoHud configuration on Linux does not establish a Windows FPS reading.
Use a supported existing Windows overlay for the measurement.
Capture the game edition, renderer, output resolution, upscaler mode, cap, and repeatable gameplay location.
Report average FPS and frame-time behavior only when the chosen tool actually supplies those results.
Do not call one instantaneous counter a sustained average or a 1% low.
A motion clip is more useful than a still image for judging shimmer and ghosting.

Update this reference after the first verified Windows tuning session.
Keep the initial recommendations separate from observed results.
