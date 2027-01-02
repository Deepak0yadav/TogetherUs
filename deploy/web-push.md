# TogetherUs browser notifications

## Setup

Run `npm run push:setup -w backend` once for local development, then restart the API. The script saves the VAPID key pair in the Git-ignored `backend/.env`. It leaves existing keys alone.

For production, generate a separate pair with `npx --no-install web-push generate-vapid-keys` in a private terminal with the project dependencies installed. Put both values in the VM's `/opt/TogetherUs/.env.deploy` as `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. Keep the private key out of the frontend, logs and Git. Use the same pair across API instances and deployments. A change requires users to subscribe again. The optional `VAPID_SUBJECT` defaults to `https://www.togetherus.in`.

The production Compose file forwards the settings to the API. Without valid keys the rest of the app works and the Account screen reports that notifications are unavailable. Deploy the frontend over HTTPS and check that `/sw.js` and `/manifest.webmanifest` serve their respective files.

## Verify

1. Run `npm run test:discovery -w backend` and `npm run build`. The API tests build encrypted requests locally and simulate the push service.
2. Sign in with a Discover profile. Under **Account**, turn on notifications and grant permission. On iPhone or iPad, add TogetherUs to the Home Screen first and open the installed app.
3. Close the recipient's tab. Use a second eligible account to like the recipient. Check the notification opens Received. For a match, the original liker receives the notification and the person liking back sees the match dialog.
4. Send a message and invite the recipient to a room. Both alerts open the conversation. The recipient still chooses whether to accept.
5. Turn off notifications or log out on this device and repeat. Other subscribed devices should continue to receive alerts.

Alerts are best effort. Delivery failures leave the underlying like, match, message or invite intact. Expired endpoints are removed when a push service returns HTTP 404 or 410. The installed app requires connectivity for private content and shows a reconnect screen offline.
