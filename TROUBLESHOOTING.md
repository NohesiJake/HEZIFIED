# Troubleshooting

| Symptom | Offline diagnostic path |
| --- | --- |
| Build says SDK missing | Run `python3 tools/validate.py` for an offline build. SDK-linked build needs a lawful local SDK donor. |
| Store source shows no app | Check the repository path, subscribed branch, manifest and numeric version. Actual discovery still requires a vehicle test. |
| Cluster or HUD unavailable | Check the required renderer component and its status in HEZIFIED Settings. Keep experimental overlays off until compatibility is qualified. |
| Values appear as `--` | The source value is unavailable, invalid or stale. Production never fills gaps with samples. Preview layouts only in the isolated offline simulator. |
| Oil pressure, KNOCK or KR AVG shows `--` | Check Signal Health and Help. Both engine families are unqualified in DEV04. A status flag gives no severity rating. A zero average cannot exclude an individual cylinder correction. |
| Renderer connected but display blank | Check the requested target, owner, layer status and last rejection in Cluster Diagnostics. The connection can survive a layer failure. Restore factory display and confirm the instruments. Never force ownership. |
| Settings locked or temporary | Check System Health. An unreadable file prevents changes. Temporary settings do not persist. Preserve saved data for recovery. Parking alone cannot restore storage. |
| HEZIFIED paused with unreadable settings | Keep the original and any damaged-file copies. Contact support before resetting or reinstalling. Changes stay locked until valid settings are restored and reloaded. |
| USB export unavailable | Requires `mdev-usb` and writable mounted media; never manually change the head-unit mount during offline tests. |

Retain logs privately and redact VINs, credentials and other vehicle-specific details before sharing diagnostics.
