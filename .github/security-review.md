# Security review log

Kept by the weekly security upkeep. Each CodeQL finding (or deeper-review item) is listed once with the decision, so later weeks do not redo the same work. Findings are identified by rule + file (line numbers move).

| Date | Finding | Decision |
|---|---|---|
| 2026-12-07 | js/missing-origin-check docs/app/sw.js, mobile/sw.js (message handler) | False alarm: a service worker only receives messages from pages of its own origin, and the handler only calls skipWaiting() for {type:'SKIP_WAITING'}; nothing is read from the message. |
| 2026-12-07 | Hardening: mobile/sw.js message handler | Now checks the sender's origin anyway (only Yliop's own pages can ask a new version to take over), so the finding is closed rather than explained. |
| 2026-12-07 | java/android/websettings-javascript-enabled android/…/MainActivity.java | By design: the app is Yliop's web page; only its own https origin loads inside, the native helpers answer only that origin, no file/content access, no mixed content, debugging off. Left. |
