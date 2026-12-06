# iPhone: audio ducking, background navigation and a native companion

## What the website can and cannot do (Safari / home-screen PWA)
- Speech uses the Web Speech API (`speechSynthesis`). It plays through the current audio route,
  including Bluetooth headphones, while Safari is in the foreground with the screen on.
- A web page cannot set `AVAudioSession` options, so it cannot duck (lower) or pause Spotify or
  Apple Music. Depending on iOS version, speech may mix over music or briefly interrupt it; this is
  not controllable from JavaScript.
- Geolocation stops when Safari is backgrounded or the phone locks. There is no background GPS for
  web pages on iOS. The Screen Wake Lock API (Safari 16.4+) can keep the screen on while navigating.
- Offline: the service worker caches the app, the ski network and visited map tiles, so route
  planning and on-device GPS keep working without signal. iOS voices are on-device, so speech works
  offline for installed voices.

## Native companion (recommended next step, does not block the website)
Capacitor wrapper around the same React app and the same `src/services/skiNetwork.ts` and
`navigation.ts` (pure TypeScript), plus a small Swift plugin:
- `AVAudioSession.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers])`
  before each instruction, `AVSpeechSynthesizer` with `en-GB` / `fr-FR` voices, then
  `setActive(false, options: .notifyOthersOnDeactivation)` so music returns to full volume.
- Background location: `UIBackgroundModes` `location` + `audio`, `CLLocationManager` with
  `allowsBackgroundLocationUpdates = true`, `activityType = .otherNavigation`,
  `showsBackgroundLocationIndicator = true`; "While Using" permission is enough with the indicator.
- Lock screen: `MPNowPlayingInfoCenter` or a Live Activity showing the next instruction.
- Battery: `distanceFilter` ~10 m, `desiredAccuracy = kCLLocationAccuracyBest` only while navigating,
  pause when stationary.
- Offline: bundle `ski-network.json`; tiles via MapLibre offline packs if licensing allows.
- Needs: Apple Developer account (Simon), Xcode on the Mac, TestFlight for installing on the iPhone.
