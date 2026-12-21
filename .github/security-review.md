# Security review log

Kept by the weekly security upkeep. Each CodeQL finding (or deeper-review item) is listed once with the decision, so later weeks do not redo the same work. Findings are identified by rule + file (line numbers move).

| Date | Finding | Decision |
|---|---|---|
| 2026-12-07 | js/missing-origin-check docs/app/sw.js, mobile/sw.js (message handler) | False alarm: a service worker only receives messages from pages of its own origin, and the handler only calls skipWaiting() for {type:'SKIP_WAITING'}; nothing is read from the message. |
| 2026-12-07 | Hardening: mobile/sw.js message handler | Now checks the sender's origin anyway (only Yliop's own pages can ask a new version to take over), so the finding is closed rather than explained. |
| 2026-12-07 | java/android/websettings-javascript-enabled android/…/MainActivity.java | By design: the app is Yliop's web page; only its own https origin loads inside, the native helpers answer only that origin, no file/content access, no mixed content, debugging off. Left. |
| 2026-12-18 | CodeQL week 51: java/android/websettings-javascript-enabled (MainActivity) | Already decided above (by design); JavaScript 0 findings. |
| 2026-12-18 | Hardening: Android "Save as" (MainActivity) | Before, the backup was written to whatever URI came back; now only to a content:// document from the system picker whose authority is not one of this app's own providers, opened with "wt" (truncate). |
| 2026-12-18 | Android build: targetSdk/compileSdk 36 (Google Play's required level since 31 Aug 2026), Android Gradle Plugin 9.5.3 + Gradle 9.6.0, fragment 1.9.1, biometric 1.4.0, Kotlin BOM 2.5.0 (Dependabot's grouped update #9, which failed only for the Gradle version) | Done; WebView rules unchanged. |
| 2026-12-21 | npm audit: semver < 7.8.6 (ReDoS in range parsing, GHSA-rfgr-cjwv-66j6), pulled in by electron-updater 6.8.11 (pins ~7.7.3) | Fixed: package.json "overrides" gives electron-updater semver ^7.8.6 (same API); npm audit of what ships: 0. Remove the override once electron-updater moves on by itself. |
| 2026-12-21 | CodeQL week 52: JavaScript 0, java-kotlin 1 (websettings-javascript-enabled, MainActivity) | Already decided (by design); nothing new. |
