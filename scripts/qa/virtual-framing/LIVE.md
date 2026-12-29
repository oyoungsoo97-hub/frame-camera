# Automatic guide checks

## Following the dot in v29

The browser composition suite now includes a dark synthetic room with a competing highlight. It starts a fresh stream with the model workers stalled, reads the positions of both rendered circles and pans the camera toward the visible correction every 100 ms. It uses no detector output, target coordinates, taps or camera motion injected into application state.

The check requires visible travel from an off-center start, ten consecutive observations with a visible check mark, continued confirmation during six small perturbations and a return to the guide after a larger pan. The separate skyline sequence covers switching between a scene and ambiguous content. The unit tests cover a long sweep, exposure changes, a short detection gap, a blank frame, a flyby and ring placement.

```sh
npm run build
node --test tests/guide-lock.test.mjs
FRAME_ONLY_SUITE=composition npm run test:browser
```

Video playback with a predetermined path tests motion and visibility. It cannot test how a person responds to a different cue. Use the feedback test above for that purpose. Keep local recordings, image crops and replay traces outside the repository. See the [Korean test notes](../../../docs/AIM-v29.ko.md).

## Table and object scenes in v27 and v28

For the v28 release check, run the same scorer with `FRAME_TABLE_RELEASE=1` after replay. This enables failure exits, preserves all earlier checks, requires all three checkpoints in each positive run and fails on a single false person sample, small reversal or quick cue return. Run both browsers on all 15 clips. Two successive dot displacements greater than 0.01 with a negative dot product count as a reversal. A return to the preceding cue within 900 ms of a change counts as a switchback. Both metrics use the regular timeline. The faster timeline also measures large jumps and relocations. See the [v28 results](../../../docs/TABLE-GUIDE-v28.ko.md).

Use the 12 entries in `table-clips.json` and the three additional entries in `table-extra.json`. Source pages, offsets, horizontal crop centres, durations and rates are in the manifests. The second set exposed further defects and was used for refinement. It is not a blind benchmark. Test only with authorized local footage. Do not copy clips or reports containing screenshots to the public app.

Place the combined manifest at `artifacts/table/clips.json`. For each local movie, prepare JPEGs in `artifacts/table/frames/<id>/` using its manifest parameters. The crop is fixed for the duration. Substitute the numeric value of x, the centre fraction, for X.

```sh
ffmpeg -ss START -i INPUT -an -t DURATION -vf "fps=16,crop='min(iw,ih*3/4)':'min(ih,iw*4/3)':iw*X-ow/2:(ih-oh)/2,scale=540:720" -q:v 2 -start_number 0 OUTPUT/%04d.jpg
node scripts/build-native-bridge.mjs
export FRAME_VIDEO_DIR=artifacts/table
node scripts/qa/virtual-framing/live.mjs artifacts/table/run webkit
node scripts/qa/virtual-framing/live.mjs artifacts/table/run chromium
FRAME_LIVE_ASSERT=1 node scripts/qa/virtual-framing/score-objects.mjs artifacts/table/run/webkit artifacts/table/run/chromium
FRAME_BURST_TEST=1 node scripts/qa/virtual-framing/live.mjs artifacts/table/burst webkit waffle,breakfast
FRAME_BURST_TEST=1 node scripts/qa/virtual-framing/live.mjs artifacts/table/burst chromium waffle,breakfast
```

The test substitutes only the camera stream, exposes internal values for observation and samples rendered elements. `table-scenes.json` is read by the offline scorer only. The three checks per engine use the nearest regular observation at 20%, 50% and 80% of a clip. Target regions are coarse and a match requires distinct centres. Names are not checked. Two model proposals, a proposal plus visual support, and visual support alone are tallied separately. A short tracked match retains its origin. A cut or a lost observation is not a valid match.

Each run requires one camera call, zero pointer presses, changing video signatures, at least 70% coverage, at least ten visible position pairs and no jump or reappearance over 0.05 normalized distance on either timeline. Positive clips must also have two regions for at least 50% of samples, a moving dot and at least one successful checkpoint. Controls require zero grouped samples. Review the full checkpoint count, gaps, small reversals and short text returns even on a passing run. Capture tests use a fresh playback and one shutter click. They must not contribute to zero-input totals.

Playback timing begins when preview is available. It excludes permission and model download latency. Playwright WebKit can reject playback of a canvas stream with NotAllowedError before any user activation. A successful delayed-stream test cannot establish cold launch on a physical iPhone.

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

## Follow the visible guide

The per-clip JSON from `score-follow.mjs` includes `motion` for the 393 × 524 CSS pixel finder. Compare `exits` (crossings from inside the 11 px ring to outside), `pathPx` and `durationMs` together with `pairs` and `steadyMs`. A hidden marker, a check or an interval longer than 200 ms breaks the path. Total travel includes intentional panning. A low value only helps if the guide remains visible and responds to a deliberate change. Use `dotMotion(rows, width, height)` with the actual preview dimensions for a different crop.

Use the continuous video input above with a 3:4 source and a fresh output directory. Compare two built versions with the same unaltered clips. Set `FRAME_LIVE_ROOT` to the build directory. Never include a private screen recording, test film or screenshot in the public bundle.

```sh
export FRAME_VIDEO_DIR=artifacts/footage
FRAME_FOLLOW=1 node scripts/qa/virtual-framing/live.mjs artifacts/feedback chromium
FRAME_FOLLOW=1 node scripts/qa/virtual-framing/live.mjs artifacts/feedback webkit
node scripts/qa/virtual-framing/score-follow.mjs artifacts/feedback/chromium artifacts/feedback/webkit
```

Repeat with another build in a new directory using the same footage and manifest. To compare, run the following command. It reads both engines' raw logs and rejects missing or mismatched cases, duplicate IDs, and simulated zoom. Keep the source footage fixed. Matching IDs alone cannot detect a change of footage.

```sh
node scripts/qa/virtual-framing/compare-follow.mjs artifacts/baseline artifacts/feedback
```

`commonAfter` counts successes after visible steering in both builds' shared set of steered runs (`commonMoved`). `gained` and `lost` compare the one-second threshold across **all** matched runs, including centred starts.

The simulated camera starts with a 68% window into the moving source. It adds a 0.4% oscillation in both axes. From 800 ms on, every 100 ms it pans along the displayed ring-to-dot vector by 29% of its length, capped at 2% of the finder per step. It stops inside 0.021 normalised units. Travel is bounded to ±22% per axis to avoid using unseen pixels. The simulation cannot stop the movement of the original camera or subject. Model boxes, plan coordinates and annotations never drive the pan. An optional separate pass with `FRAME_FOLLOW_DEPTH=1` also follows Korean hold and distance cues by changing the source window from 56% to 97%. This approximates a change in field of view, without parallax or actual depth. Keep those results separate.

The viewport is 393 × 852 CSS pixels and the 3:4 finder is 393 × 524. Score what is rendered, with one camera request, zero pointer-down events and a moving feed. Count an observation only with visible text and the expected people or non-people mode. This distinction cannot establish subject identity. A dot centre within the 11 CSS pixel ring radius or a visible matching alignment confirmation counts toward `steadyMs`. `insideMs` counts only dot-in-ring observations. `checkMs` counts confirmation only. A matching dot can still require an edge, light, distance or pose correction. No score enables the shutter.

Require at least 1,000 ms of continuous observations and break the run on a sampling gap over 200 ms. For `reach`, require a prior visible off-centre instruction and at least 1% movement along it within 700 ms. Count only the time after this move. Report centred starts separately. Log ring drift against the optical centre and displacements above 5% on both timelines. Returns across a gap are reported separately from consecutive steps. Do not equate zero jumps, an absent marker, a transient crossing, or a centred start with successful follow-through. The scorer exports measurements for every clip, including failures.
