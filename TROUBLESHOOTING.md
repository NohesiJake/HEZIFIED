# Troubleshooting

**Can’t find a setting?** Open **Advanced** below the Settings sidebar to find System, Recording, Gauges and Developer & Support. Older instructions call this **Show all settings**. Select **Simple settings** to return. [Compare both menus](docs/GALLERY.md#settings-and-support).

If settings are locked or unreadable, open **System Health** and record the warning. Keep the existing file. A prompt to turn on HEZIFIED cannot override a settings lock. A temporary menu choice made while paused may stay visible when the app resumes. The next start loads the saved view.

The undo list holds ten changes. Repeatedly switching between Simple and Advanced can displace older entries. Restoring an earlier snapshot can also restore its menu choice.

| Symptom | Offline diagnostic path |
| --- | --- |
| Build says SDK missing | Run `python3 tools/validate.py` for an offline build. SDK-linked build needs a lawful local SDK donor. |
| Store source shows no app | Check the repository path, subscribed branch, manifest and numeric version. Actual discovery still requires a vehicle test. |
| Cluster or HUD unavailable | Check the required renderer component and its status in HEZIFIED Settings. Keep experimental overlays off until compatibility is qualified. |
| Values appear as `--` | The source value is unavailable, invalid or stale. Production never fills gaps with samples. Preview layouts only in the isolated offline simulator. |
| Oil pressure, KNOCK or KR AVG shows `--` | Check Signal Health and Help. Both engine families are unqualified in DEV05. A status flag gives no severity rating. A zero average cannot exclude an individual cylinder correction. |
| Renderer connected but display blank | Check the requested target, owner, layer status and last rejection in Cluster Diagnostics. The connection can survive a layer failure. Restore factory display and confirm the instruments. Never force ownership. |
| Settings locked or temporary | Check System Health. An unreadable file prevents changes. Temporary settings do not persist. Preserve saved data for recovery. Parking alone cannot restore storage. |
| HEZIFIED paused with unreadable settings | Keep the original and any damaged-file copies. Contact support before resetting or reinstalling. Changes stay locked until valid settings are restored and reloaded. |
| USB export unavailable | Requires `mdev-usb` and writable mounted media; never manually change the head-unit mount during offline tests. |

Retain logs privately and redact VINs, credentials and other vehicle-specific details before sharing diagnostics.

## Saved choices and display delays

- **Waiting for vehicle speed** means HEZIFIED cannot confirm a stationary vehicle. Check Signal Health. Editing stays locked while the required reading is missing.
- **Changes not saved** means the screen may show a temporary choice. Check available storage before restarting. If settings are locked, preserve the existing file and contact support. Avoid reset or uninstall.
- After a restart or pause, enable the Cluster or HUD again while parked. Saved design choices do not grant permission to take a display.
- **Renderer link delayed** means frames are pending. Wait for BMW or another display app to release priority. Check cluster-render in Store. If the link fails completely and automatic recovery stops, use Cluster → Diagnostics → Retry once while parked. Verify the physical display. If uncertain, choose Restore factory display and leave output off.
