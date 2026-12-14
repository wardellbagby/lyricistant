# Agent notes

## Launching the mobile apps (iOS simulator / Android emulator)

`gulp startIOS` and `gulp startAndroid` build the app and hand off to
`cap run ios` / `cap run android`. Without a target, Capacitor prompts for a
device, which needs an interactive terminal and hangs or fails in a
non-interactive one (such as an agent's shell).

Pick the device with an environment variable instead; the gulp tasks pass it to
`cap run` as `--target-name`:

| Task                | Env var          | Value                                    |
| ------------------- | ---------------- | ---------------------------------------- |
| `gulp startIOS`     | `IOS_TARGET`     | Simulator name, e.g. `iPhone 18 Pro`     |
| `gulp startAndroid` | `ANDROID_TARGET` | Emulator (AVD) name, e.g. `Medium Phone` |

```sh
IOS_TARGET="iPhone 18 Pro" npx gulp startIOS
ANDROID_TARGET="Medium Phone" npx gulp startAndroid
```

If the variable is unset, nothing changes and Capacitor prompts as before.

### Which device to use by default

- **iOS:** the latest iPhone Pro model installed (not Pro Max, iPad or Air).
- **Android:** a medium phone AVD running the app's target SDK
  (`targetSdkVersion` in `apps/mobile/android/variables.gradle`).

Check what exists rather than assuming the names above are still current:

```sh
cd apps/mobile && ../../node_modules/.bin/cap run ios --list
cd apps/mobile && ../../node_modules/.bin/cap run android --list
```

The Android list shows API levels; pick the AVD whose API matches (or is the
minor release of) `targetSdkVersion`. If the matching AVD is missing, create
one with `avdmanager` and a system image for that SDK instead of using an older
one.

### iCloud sync (iOS only)

Lyrics sync through the user's private CloudKit database
(`iCloud.com.wardellbagby.lyricistant`). The logic is `LyricsSync` in
`common-platform`; `ios/App/App/CloudSyncPlugin.swift` is only a thin CloudKit
wrapper. It needs, outside of this repo:

- The iCloud (CloudKit) capability and that container on the
  `com.wardellbagby.lyricistant` App ID, and the container created in the
  CloudKit dashboard. The CloudKit schema (record type `Lyrics` with `data`
  asset and `lastModified` date fields) is created automatically in the
  development environment, and must be deployed to production in the dashboard
  before a release.
- The App Store provisioning profile (`match AppStore ...`) regenerated so it
  includes iCloud.
- A simulator or device signed in to an Apple ID, or sync quietly does nothing.

### Don't leave `tsc -b` output around

Running `tsc -b` (e.g., to type-check) writes `build/` output into the referenced
packages. Webpack's ts-loader then uses that prebuilt output instead of the
source, so the DI compiler never transforms those files and the app crashes on
launch with "2 arguments required, but only 0 present ... You must use
DI-Compiler". Clean up before launching:

```sh
npx tsc -b --clean apps/mobile apps/web apps/electron packages/renderer
```

Both tasks run a dev server and never exit on their own, so run them in the
background and stop them with the task manager when done.
