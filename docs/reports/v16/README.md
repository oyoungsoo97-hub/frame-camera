# FRAME v16 verification records

[한국어 보고서](../CAMERA-V16-QA.md) · [Version notes](../../RELEASE-v2.2.0.md) · [Checksums](SHA256SUMS.txt)

These are local results for 2.2.0 (build 20200). The subject images in the screenshots come from the bundled demo. The camera, permission and sharing fixtures run inside isolated browser contexts. No personal gallery is included.

| Evidence | What it covers |
|---|---|
| [Summary](summary.json) · [Build](build.log) | Web build repeated twice, matching SHA-256 for 60 web files in each platform project |
| [Node](unit.log) | 138 passing tests |
| [Headless runs](browser-release.log) · [Chromium](browser/chromium) · [WebKit](browser/webkit) | 71 checks per browser, including camera start, permissions, localization, interaction, accessibility, filters and storage recovery |
| [Recovery in Chromium](browser/chromium/recovery/report.json) · [Recovery in WebKit](browser/webkit/recovery/report.json) | 53 pre-upgrade records, deletion, interrupted capture, guided portrait, still capture, timing, paired exports, quota failure |
| [Projection summary](virtual-distance.json) · [All simulated cases](virtual-distance.csv) | 1,275 synthetic cases. The maximum depth error in the highest-noise group was 17.32 cm before display rounding. This cannot predict accuracy on a phone. |
| [Campaign cue replay](ad-replay.json) | A 97-sample landmark trace. With 45 ms samples the short hold qualifies at sample 90. The default 2 s hold never completes in the trace. Eye and motion checks are separate. |
| [Earlier files](previous-builds.txt) · [Rejection checks](packaged-check.log) | Four historical native artifacts failed the new web-content comparison as expected |
| [Submission gate](submission.log) | Local packaging checks pass. Submission remains blocked with exit code 2. |

## How to interpret the results

The recorded headless tests exercise browser code. They do not establish native installation, camera sensor performance, thermal behavior, physical distances or store acceptance. The historical 2.1 packages predate this change. Machine-specific paths and private campaign inputs are excluded.

The [build manifest](../../../bundle-integrity.json) records source and web hashes. To check the files in this evidence directory, run the following command here.

```sh
shasum -a 256 -c SHA256SUMS.txt
```
