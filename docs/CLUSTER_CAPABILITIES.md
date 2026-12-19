# Cluster capability report for DEV04

See [current image pacing and recovery limits](DEV03.md). The target geometry below comes from the earlier protocol review. The current client requires protocol 1 and a recognized backend.

Reviewed on 17 December 2026 against [cluster-render 0.9.11, f726a23](https://github.com/robertnisipeanu/idrive-apps/tree/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render). The renderer is a community dependency. Its exposed targets are evidence of the client contract, without BMW endorsement or proof of compatibility with any particular car. The recent changes address connection diagnostics and backpressure during delayed map uploads. [Upstream change log](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/CHANGELOG.md)

## ID7 investigation

An owner reported that 0.3.2-beta.2 could display live data on the main screen while a selected TWIN PRO panel never appeared. The old app compared the renderer holder token with its own app ID. Replaying the 0.9.11 idle event with holder `none` in a stationary fixture reproduced “Widget waiting for the cluster” and zero retained layers. The original report lacks target and layer events, so the exact vehicle cause is still unconfirmed.

The [renderer holder definitions](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/src/slots.cpp#L39-L46) distinguish a free slot (`none`) from the service's slot (`us`), stock and foreign content. The [server](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/src/server.cpp#L2427-L2482) reports targets and layers independently. The [protocol](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/PROTOCOL.md#L1144-L1166) distinguishes subscription state. The pinned client exposes target and layer status only. The [Queensland Motorsport 1.1.11 reference](https://github.com/schnimo/qm-apps/blob/744941f926235fcbfe47e16be1e668b95e77bd47/apps/qm_motorsport/qm_cluster.js) uses discovered targets and does not require a literal app ID as holder. HEZIFIED retains its own stricter size, signal and ownership checks.

The hotfix derives panel size from hello. Missing target state, a generation conflict, disabled output, competing ownership or a slot lock prevents drawing. The full panel requires fresh speed, RPM and unambiguous gear. Zero speed and a valid Park selector qualify. No speed-based inference is used. An absent or incompatible panel can use the separately enabled map widget if available. A warning or competitor blocks alternate map requests. Theme changes discard stale references. A rejected upload or an incomplete set after eight seconds releases the panel. A fresh renderer handshake or explicit design change clears the fault. No forced takeover, warning suppression or platform changes are used.

See [diagnostics](DEBUG.md) and the [stationary plan](../BETA_TEST_PLAN.md). Hardware display, automatic recovery and warning visibility still require separate qualification.

## iDrive 7

The panel target covers 1920 × 720 at 0x203. The inherited client divides it into three native 480 × 540 bitmaps, each scaled to 640 × 720. This covers the full panel while keeping the existing upload cost. The gallery includes actual bitmap layers and the scaled composite. The panel is an overlay. Original race, ring, dials and factory options remain accessible. Other targets include map 1088 × 480 and HUD 800 × 480 or 480 × 240. Exact capabilities depend on the installed variant, library compatibility and target discovery. Legacy GPU effects are outside the bitmap preview.

## iDrive 8

[The renderer target list](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/src/settings.cpp#L211-L245) exposes map, HUD, guide, widget and popup. There is no ID8 panel target. A RAMSES widget or popup can be composed on 2240 × 896, but factory geometry masks much of that surface. The popup category makes a focus request while its layer is offered. The cluster decides whether to display it. The map and guide are separate surfaces, not extensions of a widget. HEZIFIED does not combine them to take over the display.

According to [upstream geometry notes](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/README.md#idrive-8), the approximate visible envelope is x400–1720, y143–765 in normal mode and x690–1530, y185–700 in the narrower M arrangement. The notch extends to about y167. Visible and unobstructed areas differ. Reported safe regions include 630 × 570 at (805,125) for layout 4 and 612 × 527 at (814,170) for layout 5. The client cannot query the exact safe rectangle. Driving mode alone cannot identify it.

Option | Size | Upper left | Purpose
---|---|---|---
Compact | 600 × 470 | 820,215 | Default, first choice for qualification
Wide | 780 × 480 | 745,220 | Experimental, check side occlusion
Big | 840 × 480 | 740,210 or 690,210 | Normal or M offset per layout preference
Panorama | 1140 × 480 | 550,220 | Experimental for suitable normal layout 4 only. Normal, Comfort or Eco drive hints permit expansion. Other or unknown hints select the 840 × 480 M position.

The gallery fit views illustrate the footprint on the renderer canvas. They do not predict factory compositing, active gauges, dimming or the trim on a specific car. HUD drawings use 352 × 203 within the reported 353 × 203 ID8 target for aligned width. ID8 map is 874 × 749 and guide is 702 × 213. HUD previews are logical content before vehicle-specific placement or projection. iDrive 8.5 remains unqualified.

### What the G80 message meant

In the 0.3.2 source at `65a4976`, the condition `t.holder && t.holder !== appId` treated the literal string `none` as a competing application. The same comparison rejected `us`. This explains the photographed wording on both widget and HUD. The owner identified photos 1–9 as the G80 M3 and 10 as the X3. Neither the photographs nor a live central display establish the actual target offers, subscription state or layer acceptance at the time of the failures.

The 0.3.3 baseline already had the main holder correction in `7c37f12`. The current tests exercise length-prefixed events through the pinned JavaScript decoder. Only exact lowercase `none` means free. Missing, null, empty, mixed case, uppercase, arbitrary client IDs and malformed owners remain unknown and block drawing. A target with `us` belongs to the service. To report shown, HEZIFIED also checks its own visible, submitted layer references. An application sharing the same renderer may have its own layers. The holder alone never identifies Queensland or any other client.

A separate, repeatable visibility bug remained in the beta.2 code. A pending welcome set widget opacity to zero before any actual welcome layer existed. With no popup surface the widget could stay invisible despite acknowledgements. The pending welcome no longer hides a widget and expires after six seconds. This is one possible explanation for an invisible widget, without evidence that it occurred on either physical car.

### Controls and expected behavior

- **Settings → Cluster → Diagnostics** shows the current request, offered targets, dimensions, owner categories, missing core inputs, primary layer counts, HUD state, last queued frame and last shown transition. Times are in UTC and include the output name. A displayed size means the image fits the advertised canvas. Actual layout masks remain unknown.
- **G80, ID8** — Enable the widget and start with Compact. Choose menu mode and pick the offered widget in the BMW instrument cluster's widget menu. A parked offer can wait without reallocation. A layout change can park it again. Automatic mode explicitly requests `popup` if available. It cannot guarantee selection or persistence. No automatic fallback switches from menu to popup. A reported factory or competing owner in either category gates both. No ID7 theme is applied and the saved value is preserved.
- **X3, ID7** — Start with the factory theme and a Compact map widget. Confirm the advertised map and visible output. For a separately approved stationary panel trial, check that the exact panel and fresh speed, RPM and selector data exist before choosing a theme. A parked car can supply valid zero RPM and zero speed. A combined neutral/park code alone does not supply a selector. A stale or ambiguous selector cannot populate a guessed N in the fallback. A map output and panel failure can coexist when the widget is separately enabled.
- **HUD** — Check its advertised dimensions and state separately. The application checks for another cooperative kit HUD claim, yields to it, and asserts its own claim only after renderer acknowledgement. Calls, navigation or another priority event can interrupt visibility. A resumed layer gets a full refresh. No periodic release and reacquisition is used to force a return.
- **Restore factory display** turns off HEZIFIED panel, widget, guide, HUD and popup requests and releases its own resources. Check the actual display. **Settings → Quick settings → HEZIFIED active** suspends this application while preserving the saved display choices. Shared Stop All remains independent.

## Delivery trace

| Stage | Evidence and failure behavior |
|---|---|
| 1–2. Startup and session | `main.js` supplies the active-state and shared-stop gates and a freshness-filtered snapshot. The cluster frame loop has its own lifecycle. Central screen navigation is not a visibility signal. |
| 3–4. Availability and connection | Loading the JavaScript client proves that a client library exists. A successful hello confirms a renderer connection. No semantic version or display subscription state reaches these client callbacks. A missing client and a missing hello are distinct. |
| 5–7. Capabilities, generation and targets | `hz_cluster_diag.js` parses recognized target dimensions on each hello. ID8 also has a map. The documented map sizes differ. Contradictory platform and advertisement information blocks output. Duplicate or invalid dimensions are unusable. No VIN lookup occurs. |
| 8–9. Availability and ownership | `qm_cluster.js` requires a known target state, valid geometry and no competing, factory, disabled or locked condition. The full panel additionally checks a supported design and fresh core inputs. |
| 10–12. Registration, acceptance and drawing | An allocated reference is a client request. Layer errors are distinct from target availability. HEZIFIED creates the selected drawing buffers and native layers, checks the complete panel set and discards superseded references. |
| 13–15. Submission, acknowledgement and visibility | A successful pixel queue advances the delta base. It does not confirm a displayed frame. A shown target and shown, unhidden HEZIFIED layers are the best available evidence. Layer state changes are not per-frame acknowledgements. Physical visibility must be checked separately. |
| 16. Suspension | Blocked targets immediately release affected resources. Parked or suspended offers do not get recycled to request focus. A user pause or shared hold closes only this client's connection. |
| 17. Recovery | After the 45-second deadline or a frame exception, backoff is 5, 15 and 30 seconds. Layer transfer retries are limited to two at 15-second intervals. Sustained acknowledgement resets short limits. A separate six-per-hour cap protects each target and the overall frame retry path. Manual Retry requires normal guards and has three attempts spaced at least 15 seconds apart before healthy reset. Refusals, ownership and native protection still gate output. |
| 18. Cleanup | Detaching and disconnecting discard client replay entries, pending alerts, claims and owned layers. Terminal shutdown also clears timers. Retry never restarts an external service and never issues another client's layer operations. |

Offline checks use `node tests/test_displays.js <stage>` and `node tests/test_cluster_settings.js <stage>`. The first substitutes the renderer and HUD claim in memory. It uses the real client decoder without opening a socket. The second exercises Settings callbacks with temporary in-memory preferences and renders both platform views. The geometry checks cover numeric bounds and missing data, not every possible font, translation or factory mask.

## Ownership and release

Keep the factory arrangement until separately qualified. A competing target, unavailable panel or missing core speed, RPM or gear must return the full panel. Stop all disconnects the renderer and prevents retries while active. Mocks exercise availability, delivery, interruption, restart and HUD release. No offline test establishes real telltale, check-control, legal instrument, warning or HUD priority. Confirm restoration on disable, failure, shutdown and restart under supervision. Any blocked warning, instrument, stale value or failed restoration ends testing. Do not use the overlay on the road pending qualification.
