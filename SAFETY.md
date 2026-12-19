# Safety and protection

HEZIFIED retains the source diagnostic gate (`qm_guard.js`), feature-specific write allowlists, existing confirmations, OBD sharing, sleep guard, parked restrictions and Stop all. The contract pins the original diagnostic gate, fault write allowlist, 1.1.8 read-only configuration and [DEV03 interlocked scanner](docs/DEV03.md) separately. Appearance settings affect visual presentation only. Optional overlays and vehicle-control features retain conservative defaults. Native BMW warning priority requires hardware verification.

Pull grades require explicit data completeness, source freshness and sufficient sampled duration. Individual warning findings still appear on incomplete data. See `qm_coverage.js`. The desktop replay renderer loads drawing modules in isolation.

All verification was conducted against local fixtures or the head-unit stub. No vehicle connection, actual diagnostic commands, factory warning changes, programming, coding or module flashing occurred.

Future vehicle qualification is separate. See [stationary validation plan](docs/VEHICLE_VALIDATION_PLAN.md).
