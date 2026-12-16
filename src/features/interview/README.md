# AI Interviewer (parked)

Not shipped. These screens are kept out of `src/app`, so the app has no route to them, and the `interview` Edge Function refuses `start` unless the secret `INTERVIEW_ENABLED=1` is set.

To bring it back: move this folder to `src/app/interview`, add `interview/index` and `interview/[id]` to APP_SCREENS in `src/app/_layout.tsx`, add an entry card (for example on the Learn tab), and set `INTERVIEW_ENABLED=1`.
