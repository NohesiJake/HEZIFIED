# HEZIFIED display gallery

[Overview](../README.md) · [Dashboards](#dashboards) · [iDrive 7 vs 8](#center-screens) · [Cluster and HUD](#cluster-and-hud) · [Engine monitoring](#engine-monitoring) · [Settings and support](#settings-and-support)

**0.5.3-DEV05** · The DEV05 desktop renderer supplies simulated readings for this gallery, including oil pressure and knock data. Those channels remain disabled in the vehicle build. The HUD appears on a dark background for readability. Actual display availability and visibility depend on the car.

## Dashboards

Compare the same sample across all twelve layouts at **55 mph, sixth gear and 2,600 RPM**. On a phone, turn the screen sideways or open an image to inspect the small readings. In HEZIFIED, choose **Settings → Quick settings → Dashboard layout** while parked.

[PHANTOM](#phantom) · [APEX](#apex) · [VELOCITY](#velocity) · [STEALTH](#stealth) · [CIRCUIT](#circuit) · [DRAG](#drag)<br>
[TWIN](#twin) · [TRACE](#trace) · [TWIN PRO](#twin-pro) · [RACE PRO](#race-pro) · [VECTOR](#vector) · [HALO](#halo)

### PHANTOM

Start here for large speed and gear readouts with fuel and temperature readings grouped on either side.

![PHANTOM center dashboard at 55 mph in sixth gear](dev05/phantom.png)

### APEX

A sweeping tachometer surrounds the gear indicator. Speed sits to the left and power and torque sit to the right.

![APEX center dashboard at 55 mph in sixth gear](dev05/apex.png)

### VELOCITY

A wide RPM band leaves the lower screen free for a grid of readings.

![VELOCITY center dashboard at 55 mph in sixth gear](dev05/velocity.png)

### STEALTH

A slim rev indicator and open spacing put the numbers first.

![STEALTH center dashboard at 55 mph in sixth gear](dev05/stealth.png)

### CIRCUIT

Three vertical bars compare boost, power and torque. Look above the blue fill for the earlier peaks.

![CIRCUIT center dashboard at 55 mph in sixth gear](dev05/circuit.png)

### DRAG

Two vertical RPM ladders frame the gear. The fuel and boost readings stay together on the left.

![DRAG center dashboard at 55 mph in sixth gear](dev05/drag.png)

### TWIN

Paired arcs separate road speed from engine speed with the current gear in between.

![TWIN center dashboard at 55 mph in sixth gear](dev05/twin.png)

### TRACE

Choose a signal and follow its recent history over 4, 8 or 12 seconds. This example plots boost for eight seconds.

![TRACE center dashboard at 55 mph in sixth gear](dev05/trace.png)

### TWIN PRO

Two analog dials include digital insets. The eight side positions are configurable, with additional readings along the bottom.

![TWIN PRO center dashboard at 55 mph in sixth gear](dev05/twinpro.png)

### RACE PRO

A single tachometer puts gear and speed inside the dial. Shift lights run across the top.

![RACE PRO center dashboard at 55 mph in sixth gear](dev05/racepro.png)

### VECTOR

Choose four gauges in Dashboard designer. A horizontal tachometer spans the top, with a marker for the selected shift point.

![VECTOR center dashboard at 55 mph in sixth gear](dev05/vector.png)

### HALO

Use the same four-position designer with a circular scale around speed. HALO keeps its own saved choices.

![HALO center dashboard at 55 mph in sixth gear](dev05/halo.png)

[Back to the layout picker](#dashboards)

## Center screens

Here is the same RACE PRO layout at **6,100 RPM and 21.6 psi**. Both screens show fourth gear and an AFR of 12.35. The wider iDrive 8 screen adds the shortcut rail at the left.

**iDrive 7**

![RACE PRO on iDrive 7 with the boost and fuel readings on the left](dev05/id7-race.png)

**iDrive 8**

![RACE PRO on iDrive 8 with the left shortcut rail](dev05/id8-race.png)

## Cluster and HUD

### iDrive 7 panel

TWIN PRO across the optional panel. Compare it with the [center display](#twin-pro). The renderer controls the usable area, and BMW warnings retain priority.

![Full-width iDrive 7 TWIN PRO panel](dev05/id7.png)

### iDrive 8 widgets

The same RACE PRO design at four sizes. Compact is the default. Availability depends on the vehicle and current layout. Larger previews do not guarantee a clear view around the factory instruments.

| Compact · 600 × 470 | Wide · 780 × 480 |
| :--- | :--- |
| ![Compact RACE PRO widget](dev05/compact.png) | ![Experimental wide RACE PRO widget](dev05/id8.png) |
| **Big · 840 × 480** | **Panorama · 1140 × 480** |
| ![Big RACE PRO widget](dev05/large.png) | ![Experimental panoramic RACE PRO widget for layout 4](dev05/panorama.png) |

Wide and Panorama are experimental. Panorama requires a suitable layout 4. The images scale to fit the page. [See the placement limits](CLUSTER_CAPABILITIES.md).

### Head-up display

![Experimental TWIN PRO HUD preview with RPM, gear, speed, boost and temperature readings](dev05/hud.png)

The HUD reduces the dashboard to a few fields. Display requests can wait while BMW uses the surface. Check **Settings → Cluster → Diagnostics** before assuming that a widget or HUD is visible.

## Engine monitoring

### Marking a recording

The graph tracks **RPM**, **boost** and **AFR** together. Two marks have been added to this example. Use **Mark event** to find a moment later without having to remember its timestamp.

![Datalogger recording three traces with two event marks](dev05/log.png)

### Reading a peak

Compare the number at the top of each [CIRCUIT bar](#circuit) with the peak below it. The colored fill tracks the current reading. A peak can stay visible after the current value drops.

For a missing gauge, open **System Health → Signal Health**. It shows how old the reading is and whether the source is available.

## Settings and support

### Simple

Quick settings puts the layout, widget, measurements and help on one page. Select **Advanced** at the bottom left to open the complete sidebar.

![Quick settings on iDrive 8 with six navigation entries and an Advanced button](dev05/quick.png)

### Appearance

Open **Driver profiles** to switch between saved setups. Use **Dashboard designer** to assign gauges in VECTOR and HALO. **Preview dashboard** lets you check the result.

![Appearance with profile, designer, preview and accent controls](dev05/appearance.png)

### Advanced

The full sidebar adds Recording, Gauges, System and Developer & Support. Use **Simple settings** to go back. Your hidden choices stay saved.

![Advanced Appearance menu with display profile, shift indicator and contrast controls](dev05/advanced.png)

[Phone reporting guide](../README.md#report-a-problem) · [Software report reference](DEBUG.md) · [Back to overview](../README.md)
