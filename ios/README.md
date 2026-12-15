# BoneSpin for iPhone and iPad

A native SwiftUI app (iOS 17 and later) built the same way as TileDrop's iOS app in tuckerbrennan/bapstackgames: a UI-free Swift package with the rules, and a thin SwiftUI app on top. It plays every live mode solo or against bots, and online rooms on the same servers as the website, with the same BapStack Games account.

## Layout

| Path | What it is |
| --- | --- |
| `BoneSpinKit/` | Swift package, no UI. A port of `public/engine.js`, every mode in `public/modes/`, `public/bot.js`, the online client (`net.js`, `auth.js`) and the table logic from `main.js`. |
| `BoneSpinKit/Tests/` | Replays games recorded from the JavaScript engine (`Fixtures/`), so the Swift rules and bots must match the website move for move, plus online, saving and presentation tests. |
| `App/` | The SwiftUI app: start menu, dice tray, scorecard (fills the height above the tray), rules, game over, online rooms. |
| `project.yml` | XcodeGen spec. The `.xcodeproj` is generated, not committed. |
| `tools/make-fixtures.mjs` | Records the replay fixtures from the JS engine. Run it after changing any rules file, bot or mode. |
| `tools/capture-online.mjs` | Records real server messages (needs a local server on port 8788). |
| `tools/app-icon.svg` | Source of the app icon (ivory die with the purple moon). |

## Build and run

On a Mac with Xcode 16 or later and [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`):

```bash
cd ios
xcodegen
open BoneSpin.xcodeproj
```

Pick your team under Signing & Capabilities (the bundle id is `com.bapstack.bonespin`), then run on a simulator or a device. To point the app at the Dev server, add the launch argument `-bonespin.server dev` in the scheme.

## Test

```bash
node ios/tools/make-fixtures.mjs      # only when rules changed
cd ios/BoneSpinKit && swift test -c release
```

The rules tests also run on Linux (for example in the `swift:6.0` Docker image). `LiveHubTests` play against a real server and run only when `BONESPIN_HUB` is set (for example `ws://localhost:8788/ws`) on a Mac. The GitHub workflow `.github/workflows/ios.yml` checks the fixtures, runs the package tests and builds the app for the simulator on every PR that touches `ios/` or the rules.

## Saving and coming back

A solo game is saved on the device after every move, in the same format as the website's save, and resumes on launch. An online seat is kept by the session token and the account, and the app reconnects as soon as it comes back to the front. So games survive switching apps, closing the app and rebooting the phone.

## Sign-in

Sign-in uses the shared BapStack Games pool (`tiledrop-players`, client `tiledrop-web`) with code + PKCE in an `ASWebAuthenticationSession`, redirecting to `bonespin://auth`. That address must be on the client's callback and sign-out lists: `deploy/cognito-urls.sh` adds it. The app keeps tokens in the Keychain and never stores or shows the player's email.

## Still to do

- Register `bonespin://auth` on the Cognito client (run `deploy/cognito-urls.sh`).
- Set the Apple team, then TestFlight and App Store listing.
