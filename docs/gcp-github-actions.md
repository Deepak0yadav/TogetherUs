# TogetherUs on Compute Engine and Vercel

The [backend workflow](https://github.com/Deepak0yadav/TogetherUs/actions/workflows/backend-cicd.yml) checks out the GitHub revision, builds a backend image and pushes it to Docker Hub. It copies the Compose file, Caddyfile and scripts over SSH. The VM pulls the image tagged with that commit's SHA. No repository checkout, GitHub token or source archive is needed on the VM.

## 1. Prepare the Debian 13 VM once

Skip this section if `docker ps` works as `togetherus_support` and the deployment directory exists. Membership in the [Docker group](https://docs.docker.com/engine/install/linux-postinstall/) gives administrator-level access.

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl nano openssl docker.io docker-cli docker-compose
sudo systemctl enable --now docker
sudo usermod -aG docker "$(id -un)"
sudo install -d -m 750 -o "$(id -un)" -g "$(id -gn)" /opt/TogetherUs
```

Reconnect over SSH. Run `docker ps`, then `cd /opt/TogetherUs && mkdir -p deploy`.

## 2. Set up the backend domain

In [Google Cloud IP addresses](https://console.cloud.google.com/networking/addresses/list), find the VM's external IPv4 address. If ephemeral, [reserve that address](https://docs.cloud.google.com/vpc/docs/reserve-static-external-ip-address) so the hostname and SSH target stay stable. Check applicable charges. At the DNS provider for togetherus.in point the `api` A record at that IP. Keep `www` on Vercel. Remove an obsolete conflicting IPv6 record only if it belongs to this API and points elsewhere.

Allow inbound TCP 80 and 443 to this VM for [Caddy HTTPS](https://caddyserver.com/docs/automatic-https). Keep 4001 and 6379 private. The workflow also needs SSH connectivity on TCP 22 from the deployment runner. Browser SSH can work through IAP even when the runner cannot connect. If SSH is restricted, use a runner with approved network access or a static outbound IP allowed by the [firewall](https://docs.cloud.google.com/firewall/docs/using-firewalls). Do not open SSH globally just to fix a timeout.

## 3. Store production settings on the VM

Use a dedicated [TiDB PostgreSQL-compatible database](https://docs.pingcap.com/tidbcloud/pg-quickstart/). Back up any existing data before the first deployment. Startup runs the schema, including historical data changes. Switching URLs does not copy data.

Run in Bash on the VM. Paste the URI alone at the hidden prompt. Use the complete URI with URL-encoded credentials and any routing options from Connect.

```bash
cd /opt/TogetherUs && (
  set -eu
  umask 077
  if [ -e .env.deploy ]; then echo 'Existing file kept'; exit 0; fi
  read -rp 'Email for HTTPS certificates: ' email
  read -rsp 'TiDB PostgreSQL URL: ' db; echo
  [[ "$db" == postgresql://* || "$db" == postgres://* ]] || { echo 'Expected a PostgreSQL URL'; exit 1; }
  cat > .env.deploy <<EOF
ACME_EMAIL=$email
DATABASE_URL='$db'
BACKEND_HOST=api.togetherus.in
FRONTEND_URL=https://www.togetherus.in
FRONTEND_URLS=https://togetherus.in,https://www.togetherus.in
NODE_ENV=production
PORT=4001
REDIS_URL=redis://redis:6379
SESSION_SECRET=$(openssl rand -hex 32)
JWT_SECRET=$(openssl rand -hex 32)
APP_IMAGE=docker.io/deepak0yadav/togetherus-backend:latest
EOF
  ls -l /opt/TogetherUs/.env.deploy
)
```

Use `nano /opt/TogetherUs/.env.deploy` to add feature credentials from the backend settings. Save with Ctrl+O, Enter, Ctrl+X. Keep the file mode at 600. Avoid duplicate keys and quoted multiline values.

- For Google login use `FIREBASE_PROJECT_ID` matching the frontend Firebase project. For service account authentication add `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` with literal `\n` on one line.
- For uploads add `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. For verification emails use `EMAIL_USER` and `EMAIL_PASS` with an app password. Add other feature keys as needed.
- For a private Docker Hub repository, run `docker login -u deepak0yadav` as the deployment user with a separate read-only token at the prompt. Keep the write token in GitHub.
- The app deployment starts Redis, the API and Caddy. TURN relay service for calls across restrictive networks requires separate configuration. Warnings about unset TURN variables are expected until then.

## 4. Configure GitHub's SSH access

Use an existing dedicated deployment key if you have its matching public key. Otherwise run this in **Windows PowerShell** on your own PC. Choose a new filename if the path exists. Press Enter twice at the passphrase prompts for this noninteractive key.

```powershell
$key = "$HOME\.ssh\togetherus_gcp_actions"
New-Item -ItemType Directory -Force "$HOME\.ssh" | Out-Null
ssh-keygen -t ed25519 -C togetherus_support -f $key
Get-Content "$key.pub" | Set-Clipboard
```

For a VM using metadata SSH, open Compute Engine → VM instances → togetherus → Edit → SSH keys → Add item. Paste the public key ending in `togetherus_support` and save. Keep existing keys. If OS Login is enabled, use [Google's OS Login process](https://docs.cloud.google.com/compute/docs/connect/add-ssh-keys) with the correct IAM identity and corresponding Linux username. Metadata keys are ignored under OS Login.

In the VM terminal run `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`. Save only the SHA256 field. Open [repository Actions secrets](https://github.com/Deepak0yadav/TogetherUs/settings/secrets/actions) and create or update the following [repository secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets).

| Name | Value |
| --- | --- |
| VM_HOST | Reserved external IPv4 address, without a scheme or username |
| VM_USER | togetherus_support |
| VM_SSH_PORT | 22, optional |
| VM_HOST_ED25519_FINGERPRINT | SHA256 field from the VM host public key |
| VM_SSH_PRIVATE_KEY | Full private key including both boundary lines. Use `Get-Content -Raw $key \| Set-Clipboard` on your PC and paste only into this secret. Clear the clipboard afterward. |
| VM_SSH_KEY_FINGERPRINT | Optional. If set, match the SHA256 field from `ssh-keygen -lf "$key.pub"` on your PC. This is different from the VM host fingerprint. |
| DOCKERHUB_USERNAME | Account with push access to deepak0yadav/togetherus-backend |
| DOCKERHUB_TOKEN | [Docker Hub token](https://docs.docker.com/security/access-tokens/personal-access-tokens/) with read and write access |

## 5. Release and check

After the VM and secrets are ready, review and merge the local deployment changes to `main`. The first push starts the workflow. Monitor [Backend CI/CD](https://github.com/Deepak0yadav/TogetherUs/actions/workflows/backend-cicd.yml). To retry after changing secrets, [run the workflow manually](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow) on main. Future pushes touching backend, deploy, production Compose, package manifests, the root lockfile or the workflow trigger it automatically.

```bash
cd /opt/TogetherUs
docker compose --env-file .env.deploy -f docker-compose.prod.yml ps
curl -fsS http://127.0.0.1:4001/api/health
curl -fsS https://api.togetherus.in/api/health
```

Expect `{"status":"ok"}` from both. For startup failures use `docker compose --env-file .env.deploy -f docker-compose.prod.yml logs --tail 50 app redis caddy`. Redact secrets before sharing. If local health works but HTTPS fails, check DNS, ports 80 and 443, and Caddy logs.

## 6. Connect Vercel

Import [TogetherUs](https://github.com/Deepak0yadav/TogetherUs) into Vercel or edit its existing project. Use production branch `main`, root `frontend`, Vite, Node 22, `npm run build`, and output `dist`. Enable [source files outside the root directory](https://vercel.com/docs/monorepos/monorepo-faq) for npm workspaces. Set the production variable `VITE_API_URL=https://api.togetherus.in` without an API path. Add the six public `VITE_FIREBASE_*` values from the frontend settings. Keep backend credentials off Vercel. Add `www.togetherus.in` to [Firebase authorized domains](https://firebase.google.com/docs/auth/faq-and-troubleshooting). [Redeploy after changing variables](https://vercel.com/docs/environment-variables/managing-environment-variables), then test login, file uploads and a two-browser live chat.
