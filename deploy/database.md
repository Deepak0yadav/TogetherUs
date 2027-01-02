# PostgreSQL deployment

Local development uses PostgreSQL from `docker-compose.yml` and the URL in `backend/.env`. The production VM reads `DATABASE_URL` from `/opt/TogetherUs/.env.deploy`. Both use the same Node.js `pg` driver and `backend/src/db/schema.sql`.

## TiDB Cloud Starter with PostgreSQL compatibility

1. Open the instance's **Connect** dialog and copy the PostgreSQL connection URI. Use the username, endpoint, port, database and any routing options shown there. The instance ID and display name do not specify the endpoint. [TiDB connection guide](https://docs.pingcap.com/tidbcloud/pg-quickstart/)
2. Back up the existing database and keep the old URL securely for rollback. Use a dedicated database for this app. Set the following variable in the VM's `.env.deploy`, substituting the values from the dialog. Percent-encode special characters in credentials once. Keep the real URI out of Git and frontend variables.

   ```dotenv
   DATABASE_URL=postgresql://USERNAME:PASSWORD@HOST:PORT/DATABASE?sslmode=verify-full
   ```

3. Deploy the backend image and updated VM scripts together. The deploy script checks connectivity, UUID generation and interval support before replacing the running app. The server verifies TLS certificates and hostnames for external hosts. Redis is still required.
4. The server applies the schema on startup. The database role needs permission to create and modify tables, indexes, functions and triggers. Check `/api/health` and test the application on a staging database before switching live traffic. The connection check alone does not validate schema permissions or all SQL. [TiDB PostgreSQL compatibility](https://docs.pingcap.com/tidbcloud/postgresql-compatibility/?compatibility=postgresql&plan=starter)

## Checks and rollback

- `npm run test:db -w backend` runs offline tests with fake URLs and an in-memory PostgreSQL database.
- `npm run db:check -w backend` runs read-only queries against the environment's `DATABASE_URL` or the fallback in `backend/.env`. Inside the running VM container, use `docker compose --env-file .env.deploy -f docker-compose.prod.yml exec app node test-db.js`.
- `npm run db:migrate -w backend` applies the schema, including historical migrations. Switching the URL does not transfer accounts or other data. Migrate and verify existing data separately before cutover.
- The VM scripts activate the `bundled-postgres` Compose profile only for the original `postgres` service hostname. Manual Compose operations on that service need `--profile bundled-postgres`. Use Docker Compose with [optional dependency support](https://docs.docker.com/reference/compose-file/services/#depends_on).
- To switch back, restore the previous PostgreSQL URL and bundled service credentials if applicable, then redeploy. The scripts preserve the old volume. Writes made after switching databases do not sync back automatically.
