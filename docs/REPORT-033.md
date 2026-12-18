# HEZIFIED v0.3.3-beta.3 release review

**READY FOR OFFLINE REVIEW**

The candidate is on local branch `development/v0.3.3`. The Store manifest uses `0.3.3`. Confirm `0.3.3-beta.3` in the app's software report before comparing results. The previous beta.2 checkpoint was `2486b32`. The first beta.3 integration checkpoint was `8efe286`. Use the source archive's Git revision and the recovery bundle's branch head to identify the packaged revision. No beta.3 public upload or vehicle test is claimed here.

## Findings from the two vehicles

The earlier G80 M3 photos 1–9 belong to iDrive 8. Photo 10 is the X3 on iDrive 7. Both earlier installs launched on the central display. Neither set of photographs records the live sequence of target events, submitted layers or renderer acknowledgements needed to diagnose physical nonappearance.

| Observation | Confirmed finding | What remains open |
| --- | --- | --- |
| G80 M3 showed “Widget taken by none · HUD taken by none” | Older code compared the holder string with an application ID. The reviewed renderer uses `none` for no reported holder and `us` for the renderer service. This explains the misleading message. The principal comparison fix was already in the 0.3.3 baseline. | The target might have lacked selection, been masked, suspended or refused, or been in another unavailable state. No evidence identifies Queensland as the holder. |
| X3 showed live dashboard data and reported a connection to cluster-render 0.9.11, but the BMW cluster remained visible | Replaying the older holder check with a free target reproduced waiting with no retained layer. A connection alone cannot establish panel support, signal eligibility or layer acceptance. | The actual target dimensions, selector data, BMW priority and layer state at the time are unknown. |
| A widget could appear acknowledged yet remain invisible | A separate reproducible beta.2 defect set opacity to zero while a welcome popup was pending. With no popup layer the widget could stay hidden. Beta.3 waits for an actual welcome layer before hiding content and expires a pending welcome after six seconds. | This was reproduced in software. Its involvement in either field report is unproven. |
| A delayed exception was captured while Sensors was open | The offline replay reached the recorded point without a spontaneous failure. A separate injected rejection verified the event category, current page, callback, recognized source location and redaction. | The original error and its initiating component remain unknown. The active page alone cannot identify a delayed callback's source. |

## Changes and limits

**X3 · iDrive 7.** A full panel requires the expected 1920 × 720 surface, eligible ownership and fresh speed, RPM and unambiguous gear. Valid zero values are acceptable. Missing or ambiguous selector information cannot create a guessed gear. Incomplete panel sets are released. A separately enabled map widget can operate on a compatible surface when permitted.

**G80 M3 · iDrive 8.** The supported route is a widget within the BMW layout. Menu mode waits for selection. Automatic mode explicitly requests an available popup, and BMW decides focus. The ID7 panel choice is hidden. Start with Compact. The renderer canvas can be larger than the visible area, particularly in the M layout.

**Both platforms.** Settings now expose the request, offered targets, owner category, progress, blocking reason, HUD state and layer evidence. Unknown owners block output. A shown target and this app's shown layers provide renderer evidence only. Suspended or parked offers are not repeatedly recreated to obtain focus. The client limits outage handling and transient retries and honors peer HUD claims and safety holds.

**Production startup.** The selected dashboard uses vehicle sources. Simulated inputs remain on the desktop. System Health distinguishes inactive, initializing, waiting, reconnecting, disconnected, partial and live states. Live requires fresh speed and RPM. Check individual channels in Signal Health. The app retries failed subscription setup after 1, 4, 15 and 60 seconds. Late callbacks from retired subscriptions are ignored. A pause revokes optional grants and releases owned work.

**Queensland coexistence.** Distinct IDs, file locations and renderer registrations support keeping both apps installed. No uninstall requirement was identified. They can still contend for the same display, HUD or diagnostic gateway. OBD sharing responds to local evidence such as busy or missing replies. A participating app can place a global hold. HEZIFIED masks its stop-other-apps option until explicitly granted and preserves pre-existing holds on pause. Use one active controller for a resource. Concurrent hardware operation remains unverified.

## Offline results

The following checks passed against staged software and fixtures. The peer is a test double using the kit's file protocols. The display tests use a simulated renderer and the pinned JavaScript decoder. Counts from different tests may overlap.

| Area | Observed result |
| --- | --- |
| Cluster and HUD | Passed ID7 panel and map paths, priority release, X3 inset, ID8 menu and focus behavior, HUD claims, 100 conflicts, 100 suspension and resume cycles, 250 enable, loss and recovery cycles, and 240 additional numeric or missing-data frames. |
| Activity and coexistence | Passed 100 pauses and resumptions with 13 data subscriptions and four stable sleep guards in the fixture. Final shutdown released active work. Peer settings, hold, overlay slot and HUD claim remained intact. The desktop isolation test reported zero real transport calls. |
| Settings and signals | Passed 13 session and migration cases, corrupted settings handling, grant reset, delayed callbacks, data expiry, source recovery, 61-second visible sensor refresh, both display widths, 16 scheduler traces of 32 simulated seconds each and all 23 diagnostic sleep checks. |
| Health and navigation | Passed 24 cluster settings frames across both platforms, 55 signal categories and 43 health and help screens including tap targets, navigation and text bounds. |
| Exception replay | Reached +290,606 ms on a virtual clock with 24 original page visits, five additional data fixtures and 20 rapid transitions. No spontaneous exception. One injected delayed failure was attributed and redacted. Zero transport attempts and zero remaining main timers after shutdown. |
| Software reports | Passed 100 full, cluster and quick QR report cycles, history limits, opt-out, scoped clearing, malformed records, simulated storage failure, USB eligibility, a four-file mock USB export and menu recovery after a forced draw failure. |
| Desktop review | All ten dashboard choices remain in the preview. The initial offline gallery and simulator smoke checks passed. The simulator models both cars and can vary ownership, selection, layer delivery, signal loss and recovery independently. |

For reproducibility, run `python3 tools/validate.py --full-gallery` from the source root. Run `node tests/test_debug_replay.js dist/hezified` to inspect the delayed-error case. The desktop preview uses fixtures and provides no installable SDK-linked package.

## Performance and endurance

Use `node --expose-gc tools/profile033.js --dir dist/hezified` in a fresh process per staged build. The comparison uses the same missing-signal input and software display. Startup includes harness setup. Desktop image submissions, heap samples and render durations do not measure physical head-unit latency or prove a sustained in-car frame rate.

The first local run used Node 26.15.0 with five cycles per build and 200 frames each. Times are milliseconds.

| Build | Ready with frame | Mean | Median | P95 | P99 | Worst |
|---|---|---|---|---|---|---|
| 0.3.2-beta.2 | 387.00 | 28.47 | 20.78 | 61.03 | 169.45 | 339.69 |
| 0.3.3-beta.3 | 326.89 | 27.62 | 23.35 | 54.39 | 158.54 | 210.46 |

Median frame time rose 2.57 ms. The upper tail fell in this run. Background load and host scheduling vary. The separate endurance pass recorded zero application errors across 1,000 dashboard switches, 1,000 page switches, 100 reconnects, 100 recordings and eight fresh processes. Listener and timer counts stayed at 13 and 2 during the run. The main timer count returned to zero on shutdown. A simulated 30-minute trace processed 14,400 samples and retained at most 97 entries.

## Stationary qualification

After separate authorization, work on one parked vehicle at a time. Keep controls disarmed and start with other display clients inactive. Do not use a shared Stop All command to isolate HEZIFIED.

1. Open **Settings → System Health** and record the build, platform, data status and errors. Open **Cluster → Diagnostics** before enabling optional output.
2. On the **X3**, check the offered panel and core inputs. With the widget off, select **Cluster → Cluster theme → TWIN PRO** if eligible. Compare Diagnostics with the physical panel. Test map output separately with the factory theme.
3. On the **G80 M3**, select **Cluster → Cluster widget (HEZIFIED Boost) → On**, menu mode, **TWIN PRO** and **Compact**. Pick the offered widget in the BMW cluster menu. Photograph Diagnostics and the physical result if they disagree.
4. Use **Cluster → Restore factory display** and check that BMW content returns. Test the HUD separately only when offered and authorized. A blocked warning, frozen view, unexpected command or failed restoration ends the test.
5. Use **Developer & Support → Mark software issue** and photograph **Quick report**. Add all **Cluster report** pages for display problems or **Full software report** for a failure. Keep vehicle identifiers and notifications out of the photographs.

The separate Hardware Test Plan covers A through J, including coexistence, restart and rollback checks. The release also includes the Changelog, Known Issues, Cluster Audit, Coexistence Audit and Upstream Comparison. In the source archive see `docs/HARDWARE-033.md` for the full procedure and `docs/DEBUG.md` for report handling. The larger profiles and presentation backup work is outside this reliability milestone.
