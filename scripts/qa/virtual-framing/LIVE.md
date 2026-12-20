# Automatic guide checks

The required browser test in `tests/browser/composition.mjs` uses the repository cityscape with the model workers stalled. It requires a visible ring and dot on all 32 readings, limited movement between samples and measurable progress in the direction of the pan. A hidden or stationary target fails. This runs alongside the portrait, camera recovery and capture tests.

## Optional photo sweep

The full sweep requires the local originals. They are excluded from the app and public test artifacts. Use the same 28 entries and ordering as `inputs.example.json` in `artifacts/v19/files.json` plus the original city images 0, 1, 3, 4, 5, 7 and 8 in `artifacts/v21/stuttgart/<number>.jpg`. The output contains photos. Keep it local.

```sh
npm run build
node scripts/qa/virtual-framing/live.mjs artifacts/live webkit
node scripts/qa/virtual-framing/live.mjs artifacts/live chromium
node scripts/qa/virtual-framing/score-live.mjs artifacts/live/webkit artifacts/live/chromium
```

Set `FRAME_LIVE_ROOT` to an independent built dist directory for a comparison. The last optional argument to live.mjs is a comma-separated list of case IDs. Use a fresh output directory for each build. Set `FRAME_LIVE_ASSERT=1` on the scoring command to run the stricter per-case checks. Do not mix partial reruns with a full pass.

- Each fresh page gets camera pixels from a moving 900 × 1200 canvas at 16 fps. It runs the actual on-device models. Two read-only probes expose target and cue state. The runner asserts a single camera request, zero pointer-down events and no page exceptions.
- Each scene has roughly 5.5 seconds of motion. The camera oscillates about 1% horizontally and 0.6% vertically. From 3.1 to 3.9 seconds the crop shifts horizontally by an amount constrained by the image margins. DOM readings every 100 ms include the actual SVG positions, visible instruction and current camera offset. Timing starts at the usable camera view, not at page navigation. These are moving crops of photos, not independent human motion or physical camera measurements.
- Coverage includes startup, interruptions and failures in the denominator. A correct guide needs visible action text, the corresponding on-screen marks for aiming, and the expected target. Light warnings, a prompt to tap, missing tracking and settling are excluded from the numerator. For close-ups the allowed nose-to-annotation displacement is 0.22, otherwise 0.13. Distant-person boxes use 0.10. The nine visual zones in score-live.mjs are approximate crop regions, not pixel masks or a test of photographic taste.
- A jump is the larger of dot and ring displacement using Euclidean distance after dividing x by finder width and y by finder height. Report both 0.05 and 0.10 thresholds, number of adjacent visible pairs, plus separate loss and reappearance statistics. Missing pairs are unmeasurable. A direction change can legitimately move the ring. Reported changes include entry and transitions to capture readiness.
- Compare mean target displacement from 1.8–2.95 s to 4.65–5.45 s against the known displacement of the source. Require three usable samples per interval, the same direction and less error than both 0.035 frame widths and 65% of the expected movement. Repeat for the displayed dot when present in both windows. Missing evidence is reported separately. A guide that sticks in place cannot pass this motion test.

## Continuous video protocol

Keep the input movies and screenshots outside the published bundle in a gitignored directory. Set `FRAME_VIDEO_DIR` to a directory with `clips.json` and `frames/<id>/0000.jpg`, `0001.jpg` and so on. The manifest is a JSON array, for example

```json
[{"id":"walk","name":"Walking","type":"person","duration":9,"fps":16}]
```

Use real consecutive frames, one fixed 3:4 crop and a constant sampling rate. Use 16 fps for higher-rate sources or native 10 fps. Do not pan a still, stabilize the video, insert repeated frames or supply target coordinates. Choose types and intervals before running. For each clip the runner checks one camera request, zero pointer-down events, advancing playback, changes in the actual preview pixels and no page exceptions.

```sh
export FRAME_VIDEO_DIR=artifacts/footage
node scripts/qa/virtual-framing/live.mjs artifacts/playback webkit
node scripts/qa/virtual-framing/live.mjs artifacts/playback chromium
FRAME_LIVE_ASSERT=1 node scripts/qa/virtual-framing/score-video.mjs artifacts/playback/webkit artifacts/playback/chromium
```

The scorer checks a visible cue and the expected category (portrait, distant person or group on people clips, scenic guidance on landscape clips). This checks mode selection, not identity, aesthetics or metric accuracy. Both startup and interruptions count against coverage. A separate position test requires moving markers and checks the larger normalized displacement of dot and ring at approximately 100 ms and 33 ms intervals. It reports consecutive pairs and returns after gaps separately. A missing marker cannot supply a pair. The strict gate rejects freezes, wrong modes, insufficient coverage, gaps over 200 ms between regular samples and jumps over 5% on either timeline. Read the actual timelines before interpreting scene changes.
