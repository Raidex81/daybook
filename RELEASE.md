# Releasing a new Daybook version

Daybook lives at **github.com/Raidex81/daybook**. It's a separate repository from Riftgate.
Releases are built on GitHub (first Windows, then macOS) by `.github/workflows/release.yml`.

## The easy way

Double-click these files in `C:\Daybook\scripts`:
- `1-start-daybook.cmd` starts the app for testing.
- `2-link-to-github.cmd` connects the folder to GitHub. You only do this once.
- `3-publish-new-version.cmd` asks for the new version number, then publishes it.

## Every release (by hand)

1. Test the change locally in `C:\Daybook` with `npm.cmd start`.
2. Raise the version in `package.json`: `1.0.0` → `1.0.1` for fixes, `1.1.0` for new features.
3. In PowerShell:
   ```powershell
   cd C:\Daybook
   git add -A
   git commit -m "Daybook 1.0.1: what changed"
   git tag v1.0.1
   git push
   git push origin v1.0.1
   ```
4. Wait about 10 minutes. GitHub › **Actions** › **Release** builds both installers and publishes them to **Releases**:
   - `Daybook-Setup-1.0.1.exe` and `latest.yml`. Windows needs both for automatic updates.
   - `Daybook-1.0.1-x64.dmg` and `Daybook-1.0.1-arm64.dmg`. These are for Mac (Intel and Apple Silicon).

The tag must match the version in `package.json` (`v` + version).

**Without a tag:** after `git push`, you can also open GitHub › **Actions** › **Release** › **Run workflow**. The release and its tag are then named after the version in `package.json`.

## What users see

- **Windows:** Daybook checks for updates when it starts and every 6 hours. It downloads in the background and shows **"Daybook 1.0.1 is ready to install — Restart and update"**. If the user ignores it, the update installs the next time they close the app.
- **macOS:** the builds are unsigned, so the Mac can't update itself. Daybook shows **"Daybook 1.0.1 is available — Download"**, which opens the release page so they can download the new `.dmg` and drag it into Applications.
- **Settings › Updates** shows the version and has a **Check for updates** button.

## If the database changes

Add a new file `supabase/migrations/002_*.sql` and run it in the Supabase SQL Editor **before** publishing the release.

## First-time installs

Send people to **github.com/Raidex81/daybook/releases/latest**.
