# Database Backups

Database exports are local-only. `backup/*` is git-ignored and no database
export is included in this public repository, because exports contain real user
records (email addresses, password hashes, push tokens, notifications).

## Creating a backup

```bash
cd backend
node scripts/export-data.js
```

This writes `backup/database-export.json` from the database in `MONGODB_URI`.

## Restoring a backup

```bash
cd backend
node scripts/import-data.js
```

> **Warning:** importing replaces all existing data in the target database.
> Back up the target first.

See `backend/scripts/README.md` for details on the export, import, and
connection-test scripts.

## Public repository rule

Keep `backup/*` in `.gitignore`, never force-add an export, and never paste
export contents into an issue or pull request. If an export is ever committed
by mistake, removing it in a later commit is not enough: rewrite the Git
history and rotate any credentials or tokens it contained.
