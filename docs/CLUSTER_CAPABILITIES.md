# Cluster capability report · HEZIFIED 0.3.3-beta

Reviewed on 17 December 2026 against [cluster-render 0.9.11, f726a23](https://github.com/robertnisipeanu/idrive-apps/tree/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render). The renderer is a community dependency. Its exposed targets are evidence of the client contract, without BMW endorsement or proof of compatibility with any particular car. The recent changes address connection diagnostics and backpressure during delayed map uploads. [Upstream change log](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/CHANGELOG.md)

## ID7 investigation

An owner reported that 0.3.2-beta.2 could display live data on the main screen while a selected TWIN PRO panel never appeared. The old app compared the renderer holder token with its own app ID. Replaying the 0.9.11 idle event with holder `none` in a stationary fixture reproduced “Widget waiting for the cluster” and zero retained layers. The original report lacks target and layer events, so the exact vehicle cause is still unconfirmed.

The [renderer holder definitions](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/src/slots.cpp#L39-L46) distinguish a free slot (`none`) from the service's slot (`us`), stock and foreign content. The [server](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/src/server.cpp#L2427-L2482) reports targets and layers independently. The [protocol](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/PROTOCOL.md#L1144-L1166) distinguishes subscription state. The pinned client exposes target and layer status only. The [Queensland Motorsport 1.1.11 reference](https://github.com/schnimo/qm-apps/blob/744941f926235fcbfe47e16be1e668b95e77bd47/apps/qm_motorsport/qm_cluster.js) uses discovered targets and does not require a literal app ID as holder. HEZIFIED retains its own stricter size, signal and ownership checks.

The hotfix derives panel size from hello. Missing target state, a generation conflict, disabled output, competing ownership or a slot lock prevents drawing. The full panel requires fresh speed, RPM and unambiguous gear. Zero speed and a valid Park selector qualify. No speed-based inference is used. An absent or incompatible panel can use the separately enabled map widget if available. A warning or competitor blocks alternate map requests. Theme changes discard stale references. A rejected upload or an incomplete set after eight seconds releases the panel. A fresh renderer handshake or explicit design change clears the fault. No forced takeover, warning suppression or platform changes are used.

See [diagnostics](DEBUG.md) and the [stationary plan](../BETA_TEST_PLAN.md). Hardware display, automatic recovery and warning visibility still require separate qualification.

## iDrive 7

The panel target covers 1920 × 720 at 0x203. The inherited client divides it into three native 480 × 540 bitmaps, each scaled to 640 × 720. This covers the full panel while keeping the existing upload cost. The gallery includes actual bitmap layers and the scaled composite. The panel is an overlay. Original race, ring, dials and factory options remain accessible. Other targets include map 1088 × 480 and HUD 800 × 480 or 480 × 240. Exact capabilities depend on the installed variant, library compatibility and target discovery. Legacy GPU effects are outside the bitmap preview.

## iDrive 8

[The renderer target list](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/src/settings.cpp#L211-L245) exposes map, HUD, guide, widget and popup. There is no ID8 panel target. A RAMSES widget or popup can be composed on 2240 × 896, but factory geometry masks much of that surface. A popup is temporary. The map and guide are separate surfaces, not extensions of a widget. HEZIFIED does not combine them to take over the display.

According to [upstream geometry notes](https://github.com/robertnisipeanu/idrive-apps/blob/f726a238ff0fd5933f6be4c9b9d73b533b4a7c73/native/cluster-render/README.md#idrive-8), the approximate visible envelope is x400–1720, y143–765 in normal mode and x690–1530, y185–700 in the narrower M arrangement. The notch extends to about y167. Visible and unobstructed areas differ. Reported safe regions include 630 × 570 at (805,125) for layout 4 and 612 × 527 at (814,170) for layout 5. The client cannot query the exact safe rectangle. Driving mode alone cannot identify it.

Option | Size | Upper left | Purpose
---|---|---|---
Compact | 600 × 470 | 820,215 | Default, first choice for qualification
Wide | 780 × 480 | 745,220 | Experimental, check side occlusion
Big | 840 × 480 | 740,210 or 690,210 | Normal or M offset per layout preference
Panorama | 1140 × 480 | 550,220 | Experimental for suitable normal layout 4 only. Normal, Comfort or Eco drive hints permit expansion. Other or unknown hints select the 840 × 480 M position.

The gallery fit views illustrate the footprint on the renderer canvas. They do not predict factory compositing, active gauges, dimming or the trim on a specific car. HUD drawings use 352 × 203 within the reported 353 × 203 ID8 target for aligned width. ID8 map is 874 × 749 and guide is 702 × 213. HUD previews are logical content before vehicle-specific placement or projection. iDrive 8.5 remains unqualified.

## Ownership and release

Keep the factory arrangement until separately qualified. A competing target, unavailable panel or missing core speed, RPM or gear must return the full panel. Stop all disconnects the renderer and prevents retries while active. Mocks exercise availability, delivery, interruption, restart and HUD release. No offline test establishes real telltale, check-control, legal instrument, warning or HUD priority. Confirm restoration on disable, failure, shutdown and restart under supervision. Any blocked warning, instrument, stale value or failed restoration ends testing. Do not use the overlay on the road pending qualification.
