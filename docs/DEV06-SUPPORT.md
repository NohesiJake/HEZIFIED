# DEV06 issue reporting

## In the car

While parked, open **Support → Report an issue**. The same tools appear under **Advanced settings → Developer & Support → Report an issue**. Active vehicle sessions need fresh zero speed and a stationary interval. Stop All, session changes and leaving the page dismiss the review. Inactive sessions can display the public drafts. Isolated and inactive sessions cannot upload.

- **Report a bug** generates a GitHub draft on the display. Scan with a phone, sign in, add reproduction steps and review before posting. Treat the link as public. It contains the software build, ID7 or ID8, layout, cluster and HUD phases and a software category. A phase describes renderer state only. Keep VINs, raw logs, locations and personal details out of GitHub.
- **Request a feature** uses a separate draft with the platform and build. The app makes no request to generate either QR. The existing Quick Report QR continues to carry offline text.
- **Diagnostic log** previews the current session, including up to 32 filtered software events, the last error and rendering metrics. The earlier local debug export remains separate.
- **Saved datalog** selects one completed HEZIFIED recording from the latest 30. Stop the recorder first. The limit is 512 KiB and 20,000 samples. Review the channel list and first filtered sample, including any speed and acceleration values. Exported measurements retain relative time and blanks. Absolute time, filenames, marks and trailing quality metadata are excluded. Unrecognized formats are rejected. The original CSV stays unchanged.
- With no relay, the active vehicle session can save the latest selected CSV or software JSON in the app data directory as `support-latest.csv` or `support-latest.json`. Each replaces the previous local copy of that type. There is no automatic upload or retry. Existing USB exports have separate contents and can include original files.
- With a configured relay, **Send private email** sends the reviewed software data and optional single CSV to support. **Public GitHub summary** defaults off on every new report. Opting in allows the service to publish just the software summary. A private email can succeed even if the public issue fails. Cancelling after sending cannot recall a delivered request.
- **Report history** keeps the last ten email acceptance receipts and available GitHub issue numbers in app data. A receipt confirms provider acceptance. It cannot prove inbox delivery. Phone submissions are tracked on GitHub.

## Operator setup

Uploads are disabled in source. Run `node tools/support_relay.js` on a separate Node 22+ host with this checkout. Never package server secrets or the service in the app. Configure a verified sender and one support inbox through server-only environment variables `REPORT_FROM`, `REPORT_TO` and `RESEND_API_KEY`. The implementation uses the [Resend email API](https://resend.com/docs/api-reference/emails/send-email). Approve the provider, storage policy and user disclosures before enabling. Configure `REPORT_GITHUB_TOKEN` only for opt-in posting using a server-side credential scoped to [issue creation](https://docs.github.com/en/rest/issues/issues#create-an-issue) on NohesiJake/HEZIFIED. Without it the relay delivers email only.

The server binds to loopback port 8787. Expose only HTTPS POST /v1/reports through an owner-controlled TLS proxy. Require JSON, at most 576 KiB, per-client rate limits, abuse filtering, no request body logging and a retention policy. This is an anonymous intake service. No secret in a distributed app can authenticate customers. Keep it offline until anti-abuse controls are verified. Rate limiting in the service caps distinct attempts at 30 per rolling hour. One process coalesces identical submissions for 10 minutes and groups public summaries for 24 hours. Restarting clears these in-memory caches. There is no search of previously opened issues.

Only after deployment and authorization, set the hostname constant in `apps/hezified/hz_reports.js` in a reviewed build. Verify TLS and reachability from the target runtime, cancellation, email acceptance and issue linking with synthetic data. An unconfirmed delivery can have reached the server. Check before retrying.

## Offline verification

Run the preview build, then `node tests/test_support_reports.js dist/hezified preview/tests/test_support_reports` and the project validator. The tests use simulated head units, synthetic files, an in-memory HTTP exchange and mocked providers. Both draft types use the local 0.5.4-DEV06 identity. Late callbacks cannot clear cancellation for a later send. A transport startup exception leaves delivery unconfirmed. Phone camera scanning, live services, actual vehicle connectivity, installation and release qualification remain separate.
