# Linux game audio and device routing

Recorded on 2026-11-28. Recheck connected devices and runtime state before applying these values.
This guidance applies to Linux. Windows GTA V uses a separate audio stack.

## Ownership and recovery

Deployable scripts, presets, and regression tests belong to the dotfiles repository.
See [audio routing and deployment context](https://github.com/upayanmazumder/dotfiles/blob/main/docs/machine.md#audio-routing).
The routing library is `~/.local/bin/lib/audio-output-routing.sh`.
The controller is `easyeffects-bt-relink.service`.
Quickshell `ii` uses that policy through `audio-output-switch.sh` and `services/Audio.qml`.

Keep EasyEffects' private database, usage history, and device identifiers outside Git.
Use the application's native autoload mappings for device-specific presets.
Do not replace them with a second list of Bluetooth addresses.
The recovery copy for this change is `~/.local/state/audio-optimization-20261128-195314`.

## Select a device before selecting DSP

| Output | Policy |
| --- | --- |
| Internal speaker | Speakers-Night normally, Speakers-Game during detected gaming |
| Previously mapped headphones | Preserve their Headphones-Flat or Headphones-Reference mapping |
| Previously mapped soundbar | Preserve Soundbar-2.1 |
| Unmapped external hardware | DAC-Transparent, without speaker EQ or gain boost |
| Voice capture | Preserve Mic-Clean and the selected non-Bluetooth microphone |

Automatic selection prefers available Bluetooth playback, then USB/headphone hardware, then the internal speaker.
A manual device selection overrides automatic priority.
An exact device pin survives disconnection. The controller uses speakers until that node returns.
An EasyEffects restart also restores the device preset.
Suspended HDMI nodes are not automatic fallbacks.
A stable device/profile context preserves manual preset selection.
A device or gaming-context change restores the appropriate automatic preset.

## Keep gain and spatial processing predictable

Only the internal speaker allows 153% hardware volume.
Its two presets reserve approximately 11.08 dB of post-DSP gain with a -12 dBFS limiter ceiling.
Other outputs use a 100% limit.
This headroom does not guarantee safe listening levels.
Do not increase device volume to demonstrate an improvement.

Headphone and DAC presets use 2 ms limiter lookahead instead of 5 ms.
This reduces that configured delay, not measured total audio latency.
Preserve existing headphone EQ until a device-specific listening comparison supports a change.
Do not add widening, crossfeed, or synthetic surround over a game's own spatial mix.
The speaker gaming chain avoids the heavier night-listening processing.

Bluetooth retains the existing high-quality playback policy rather than switching to the headset profile for voice capture.
Use the laptop microphone or a selected USB microphone for voice chat.
Recommend wired headphones or a USB DAC when Bluetooth delay affects timing.
Do not promise that a DSP preset removes wireless transport delay.
Do not force a tiny global PipeWire quantum without measured underruns and a controlled test.

## Distinguish the gaming mechanisms

Quickshell Game mode changes desktop presentation. Feral GameMode handles separate performance requests.
Neither mode inherently changes audio codecs or PipeWire latency.
The audio controller selects Speakers-Game when either mode is active.
An uncorked playback stream with media role Game also selects that speaker preset.
Some games do not declare that role. Use the shell toggle or a GameMode-integrated launch for those games.
Device-specific headphone and soundbar profiles remain separate from speaker gaming DSP.
MangoHud alone does not activate either game mode.

GameMode status can exit successfully while reporting inactive. Parse its reported state.
User-directory GameMode configuration cannot apply GPU settings.
The ineffective GPU stanza was removed rather than installing privileged GPU overrides.
Existing custom hooks request the performance power profile at entry and balanced at exit.
They do not restore an arbitrary previous profile.
Source: [Feral GameMode configuration rules](https://github.com/FeralInteractive/gamemode#configuration).

## Verify the actual audio path

1. Run `bash tests/audio-routing.sh` from the dotfiles checkout after policy changes.
2. Confirm the runtime preset with `easyeffects --last-loaded-presets`.
3. Confirm the hardware default and its volume with PipeWire or PulseAudio tools.
4. Inspect both FL and FR links from EasyEffects to the intended output while playback runs.
5. Check automatic speaker preset changes with a short, silent, Game-tagged playback stream.
6. Test real Bluetooth or USB reconnects only when those devices are connected.

Temporary-state tests cover selection policy, pin recovery, native mappings, game detection, and limiter headroom.
They cannot establish acoustic quality, end-to-end latency, or physical reconnect behavior.
Do not report those measurements without direct evidence.
