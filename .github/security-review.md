# Security review log

Kept by the weekly security upkeep. Each CodeQL finding (or deeper-review item) is listed once with the decision, so later weeks do not redo the same work. Findings are identified by rule + file (line numbers move).

| Date | Finding | Decision |
|---|---|---|
| 2026-12-07 | js/missing-origin-check docs/app/sw.js, mobile/sw.js (message handler) | False alarm: a service worker only receives messages from pages of its own origin, and the handler only calls skipWaiting() for {type:'SKIP_WAITING'}; nothing is read from the message. |
