This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## This project: Harmoni for Android

See README.md for the layout. Things that are easy to get wrong:

- **The API contract** is the server's `docs/api/reference.md` and `docs/api/README.md` (also served at `/developers`). The UI should look and behave like the web app in `../harmoni-next` (read-only for us: another agent works there; read `git show origin/main:<path>`).
- **Native owns playback and tokens.** `modules/harmoni-player` (Kotlin, Media3) plays the queue, keeps the OAuth session encrypted, refreshes it, and does downloads and the widget. JS mirrors every queue change to native and takes the index from native events. Changing Kotlin or adding a native dependency needs `bunx expo prebuild` + a Gradle build; JS changes hot-reload.
- **JS timers don't run in the background on Android.** Use `after()`/`onTick()` from `src/lib/heartbeat.ts` for anything periodic or delayed that must work with the screen off.
- **Flex children shrink here.** A column taller than its container squashes its children to 0px (seen with the lyrics). Take overflowing content out of flex layout (`position: "absolute"`) or set `flexShrink: 0`. Text in a view with no height gets clipped: give it `alignSelf: "stretch"`.
- **Shared values written from many JS callbacks at once** (e.g. `onLayout` of a list) lose writes: collect in a ref and publish once per frame.
- **This phone's Link volume is its media volume** (`DeviceVolume.kt`): the one the volume keys change. A remote's volume sets it, and every change (keys, headphones, other apps) is reported. Never turn the player itself down for Link: nothing on the phone can turn it back up once the remote has gone. Each device keeps its own volume when playback moves (like the web), so don't take it from Link state.
- **Harmoni Link is shared, live state** for the whole account. A test device that plays something takes playback away from the person's other devices. Run Metro with `EXPO_PUBLIC_DISABLE_LINK=1 EXPO_PUBLIC_NO_REPORTS=1 bunx expo start --dev-client --clear` when testing against a real account (`--clear` matters: Metro caches env vars).
- Tests: `bun test src` (pure logic only). Typecheck: `bunx tsc --noEmit`.
