# HEZIFIED v0.4.0-alpha

This local development branch builds on v0.3.3-beta.3 at b68190c. Beta release documents and the ID7 and ID8 field observations describe earlier revisions. Verify the revision in the software report before comparing results. This branch has no approved public or vehicle release.

## Try the controls offline

1. Open Settings → Appearance. Choose a dashboard and its supported gauge slots. The available choices depend on the layout. Use the existing unit controls. Unknown readings remain unavailable.
2. Choose Driver profiles and a slot. Save current stores the presentation for that slot. Tap the highlighted action again within five seconds to confirm. Apply profile recalls a saved presentation. Preview current shows the current configuration. Return with Back to settings.
3. Duplicate copies a saved configuration to a chosen slot. Rename offers a fixed list of unique names. Reset profile stores the default presentation. Delete profile clears the selected slot. Reset layout changes the current dashboard's layout-specific choices.
4. Under Backup and restore, Export locally saves the six slots and the active presentation in the app data directory as `hezified-presentation.json`. Import backup restores both. Restore slot and Restore layout apply only that part of the backup. Undo import reads `hezified-before-import.json`. Keep the local files together. The alpha has no USB importer.
5. Try the five startup styles, reduced motion, gauge accents, separate dashboard and cluster themes, and shift illumination options. The shift display requires fresh valid RPM and an available redline. It preserves the over-limit color. Day and Night work manually. Auto needs a supported boolean display state and otherwise uses Night.

## Boundaries and tests

Use presentation controls while parked. The editor uses the existing inactive or zero-speed presentation gate. Inactive mode cannot establish vehicle motion. The title artwork is confined to the app. The controls do not program engine limits, change vehicle brightness or request display ownership.

Version 2 allows only manifest-backed presentation fields and six named slots. A version 1 record may omit fields, with defaults supplied during migration. Input is limited to 32 KiB. Unknown keys, invalid values, duplicate keys and incompatible versions are rejected. A backup excludes grants, diagnostic history and measurements. Preserve a copy of any good backup before replacing it.

Run `python tools/validate.py` for offline stage and regression checks. Run `python tools/check_store_source.py` from the committed tree for the synthetic Store check. The software tests cover profile lifecycle and migration, error recovery, layout bounds, palettes, shift validity, startup motion, and the prior cluster and lifecycle checks. Actual daylight state, physical visibility, platform storage and driver input require separate qualification. Neither the gallery nor the synthetic Store check supplies an installed SDK or a hardware result.

## Reading status

The secondary tiles leave gaps for missing samples and display dashes when a reading is stale or invalid. A valid zero remains visible. In Cluster Diagnostics, a platform mismatch or Stop All takes precedence over a temporary action message. A previous acknowledgement is labeled “Last ack” in UTC and can refer to a different target. A current “Renderer reports shown” message still requires a separate visual check. It cannot establish what appeared on a physical display.
