# Known issues and qualification limits

**HEZIFIED 0.3.3-beta.3 · iDrive 7 and iDrive 8**

Keep the factory display arrangement until qualified. The following items remain open after offline tests. If a warning is obscured, information freezes, data appears invented or factory content fails to return, stop the test. Use **Settings → Cluster → Restore factory display**, then **Settings → Quick settings → HEZIFIED active → Off**. Confirm the physical result and leave shared holds intact.

## Display and data

| Open item | What to check while parked |
| --- | --- |
| X3, iDrive 7 | A connected renderer may lack a compatible panel, fresh core signals or all three visible layers. Check the reported target, dimensions, priority and acknowledgements against the actual instruments. A map widget is a separate output. |
| G80 M3, iDrive 8 | The reviewed renderer offers widgets and popups inside the BMW cluster. No full-panel target was found. Start with Compact and select the widget in the BMW cluster menu. The exact visible rectangle can change. Wide, Big and Panorama may be masked. Popup requests do not guarantee focus or persistence. |
| HUD and BMW priority | A fresh peer claim can block output. Missing or expired claims cannot establish exclusive ownership. The installed variant, masking, navigation interruptions, check-control priority and recovery all need observation. Never suppress BMW warnings to test an overlay. |
| Connection and acknowledgement | The center GPU, renderer connection, target availability, selection and layer acknowledgement are separate signals. A shown layer is a renderer state change. It cannot establish that the driver saw each frame. |
| Vehicle signals | Data availability, timing, engine-reported ethanol and some calculated values vary by provider and vehicle. Missing inputs may leave dashes. A live connection does not imply every channel is valid. Configured polling intervals are not measured update rates. |
| Installation and performance | An offline preview cannot verify Store discovery, SDK linking, head-unit startup, physical USB transfer, real frame times, thermal behavior or recovery after power loss. The Store version alone cannot distinguish the beta revisions. |

## Delayed software exception

The earlier Sensors-session failure did not recur naturally in the offline replay. An injected delayed rejection verified attribution and privacy. It gives no evidence that the injected error was the original cause. If the symptom recurs, park and use **Settings → Advanced → Developer & Support → Mark software issue**. After a restart, select the affected session and capture the **Quick report** and numbered **Full software report** pages. Add the **Cluster report** if display output was involved. History is bounded and can disappear when storage is unavailable.

## Queensland and shared services

Separate installations use different IDs and app data paths. Simultaneous resource use can still interfere. Diagnostic timeouts or busy replies can trigger OBD sharing. They do not identify a particular peer. Keep a single app in charge of each display and avoid simultaneous diagnostic or actuator operations.

**Stop All** is shared across cooperating apps. A previous global hold may remain after HEZIFIED pauses or exits. Turning HEZIFIED off does not clear that hold or undo an accepted vehicle command. Reactivation requires fresh grants for optional outputs. Neither a closed page nor the disappearance of a claim confirms that the other app has stopped.

## Scope

The simulator, synthetic fixtures and peer tests support offline evaluation only. New driver profiles, comprehensive presentation backup and restore, and the larger customization expansion are outside this reliability build. Existing appearance controls remain available.

For the separate supervised checks use the Hardware Test Plan in the local release or `docs/HARDWARE-033.md` in the source archive. The detailed software report guide is `docs/DEBUG.md`.
