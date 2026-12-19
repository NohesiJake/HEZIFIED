# DEV04 stationary verification for ID7 and ID8

See the [qualification checklist](../BETA_TEST_PLAN.md). Keep DEV02 on hold. Pending owner authorization and a verified installable Store build. Do not execute as part of offline development.

1. Record the actual head-unit generation and firmware, Store/renderer versions and healthy factory warning/HUD behavior. Preserve existing user configurations and avoid vehicle-identifying data in reports.
2. With the vehicle parked, qualified power support as appropriate, and all other tools accounted for, install only the verified HEZIFIED source. Check real-data startup, missing readings shown as unavailable, screen fit, navigation, controls disabled, Store restart, one tile, retained settings and a separately approved second update, and normal shutdown.
3. If separately authorized, make read-only comparison checks with established diagnostic/display readings. Verify RPM, speed at rest, gear, pressure/temperature values, units and unavailable signals. Leave write features disarmed.
4. Test the optional cluster and HUD one at a time and compare stock warning, Check Control, navigation and other critical display behavior. Immediately turn an overlay off if those functions are impaired.
5. Verify OBD sharing and sleep behavior without leaving the vehicle's network awake. Stop if qualification fails, verify restoration of factory displays and preserve settings. Removal requires its own authorization.
6. Feature-specific tests involving lighting, tuning, fault clearing or control changes require their own conditions and owner authorization. Do not use public roads for performance testing.
