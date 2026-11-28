# Backups that have never been restored, or no backups at all

**Risk:** The day you need a backup is the day you find out there isn’t one, it is too old, or nobody knows how to restore it.

## What it means

What you get depends on your Supabase plan ([Supabase database backups](https://supabase.com/docs/guides/platform/backups), checked 2026-11-28):

- **Free plan:** no automatic backups. Supabase recommends exporting your data regularly with the CLI `db dump` command and keeping copies somewhere else.
- **Pro, Team and Enterprise:** daily backups, kept for 7, 14 and up to 30 days. Point-in-Time Recovery is a paid add-on if a day is too much to lose.
- **Not in any backup:** files in Storage (the database only holds their metadata), and passwords for custom database roles.
- **Deleting a project** deletes its backups too, permanently.

A backup you have never restored is a hope, not a plan. The usual surprises are missing Storage files, the wrong time zone on the restore point, and a restore that takes far longer than anyone expected.

## Check it yourself

Answer these four questions:
1. Which plan is the project on?
2. What does Database, Backups in the dashboard actually list?
3. Where is your most recent copy that does **not** live inside this Supabase project?
4. When did someone last restore a copy and open the app against it?

If the answer to the last one is “never”, this finding applies.

```bash
# confirm a dump can be produced at all (needs the Supabase CLI and your database password)
supabase db dump --db-url "$DATABASE_URL" -f schema.sql
supabase db dump --db-url "$DATABASE_URL" -f data.sql --data-only
```

## The fix

1. **Free plan:** schedule a dump of schema and data at least daily to storage you control, such as a GitHub Actions job writing to a private bucket elsewhere. Keep several days of copies, not just the latest.

   ```bash
   supabase db dump --db-url "$DATABASE_URL" -f "backup-$(date +%F)-schema.sql"
   supabase db dump --db-url "$DATABASE_URL" -f "backup-$(date +%F)-data.sql" --data-only
   ```

2. **Paid plans:** keep the daily backups, and still take an off-site dump weekly, because deleting the project deletes its backups.

3. **Storage files:** copy important buckets on the same schedule. A database restore will not bring them back.

4. **Restore drill, once now and then every quarter:** create a fresh throwaway project, load the dump into it, point a local copy of your app at it, log in as a test user and check that the data is there. Write down how long it took.

   ```bash
   psql "$RESTORE_DB_URL" -f backup-YYYY-MM-DD-schema.sql
   psql "$RESTORE_DB_URL" -f backup-YYYY-MM-DD-data.sql
   ```

5. Write the steps and the time it took into your runbook, along with who can do it.

## What can break

Dumps contain all your users’ data, so the place you keep them needs the same protection as the database: private, encrypted and access-controlled. A dump job holding your database URL is a secret to guard. Restoring a dashboard backup over a live project replaces the current data, so newer rows are lost. Restore into a separate project first unless you mean it. After a restore, custom role passwords need resetting.

## Undo it

Nothing here changes your live project except a dashboard restore. Delete the throwaway restore project after the drill so it stops billing.

> Commands and plan details are examples; check the current Supabase docs for your plan. This is general guidance for one finding; it does not make an app safe on its own.
