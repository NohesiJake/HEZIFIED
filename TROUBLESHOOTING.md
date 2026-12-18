# Troubleshooting

| Symptom | Offline diagnostic path |
| --- | --- |
| Build says SDK missing | Run `python3 tools/validate.py` for an offline build. SDK-linked build needs a lawful local SDK donor. |
| Store source shows no app | Check private-source authentication, repository path, branch, manifest and supported numeric version. Actual discovery still requires a vehicle test. |
| Cluster or HUD unavailable | Check the required renderer component and its status in HEZIFIED Settings. Keep experimental overlays off until compatibility is qualified. |
| Values appear as `--` | The source value is unavailable, invalid or stale. Use explicitly labeled demo mode to preview layouts. |
| USB export unavailable | Requires `mdev-usb` and writable mounted media; never manually change the head-unit mount during offline tests. |

Retain logs privately and redact VINs, credentials and other vehicle-specific details before sharing diagnostics.
