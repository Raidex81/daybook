# Yliop — your life in one place

An interactive digital diary for your daily routine, in English, Portuguese and Czech. It keeps plans,
routines, expenses, menus, lists and notes in one place, and you can share any of them with the people
you choose. It runs on Windows, on your phone in the browser, and as an Android app, with the same
diary everywhere.

![Yliop's Today page: your tasks, upcoming events, habits and important emails](screenshots/today.jpg)

All data is saved on the device first, so Yliop works offline. With a Yliop account, your diary is the
same on the PC and the phone, and you can share any item with other people.

## Get Yliop

| Where | How |
|---|---|
| **Windows 10/11** | [Download the latest version](https://github.com/Raidex81/daybook/releases/latest): `Yliop-Setup-x.y.z.exe`. The first time, Windows SmartScreen may warn about an app from an independent developer: click **More info › Run anyway** (only once). |
| **Phone, in the browser** | Open **[raidex81.github.io/daybook/app](https://raidex81.github.io/daybook/app/)** on the phone and add it to the home screen (Android: Chrome menu ⋮ › Install app; iPhone: Safari › Share › Add to Home Screen). |
| **Android app** | Open **[raidex81.github.io/daybook/download](https://raidex81.github.io/daybook/download/)** on the phone, tap Download, open `Yliop.apk` and allow the install (Android asks once, because the app doesn't come from Google Play). |

Sign in with the same Yliop account on each one (People & sharing on the PC, Settings on the phone) and
your diary follows you.

**Updates, by themselves.** On Windows, Yliop downloads each new version in the background and
installs it when you close it. On the phone and in the Android app, the new version is fetched in the
background and used the next time Yliop opens. You never reinstall anything to update.

## A look inside

| | |
|---|---|
| ![Plans & calendar](screenshots/plans.jpg) | ![Expenses, with fixed payments and spending by category](screenshots/expenses.jpg) |
| **Plans & calendar**: a month at a glance; click a day to see or add plans. | **Expenses**: wallets, a monthly budget, fixed payments and where the money goes. |
| ![Routines & habits](screenshots/routines.jpg) | ![Weekly menu](screenshots/menu.jpg) |
| **Routines & habits**: tick off the steps that repeat, keep your streaks going. | **Weekly menu**: lunch and dinner for each day, and the week's shopping list. |

<p align="center">
  <img src="screenshots/phone-today.jpg" alt="Yliop on a phone: Today" width="230">
  <img src="screenshots/phone-expenses.jpg" alt="Yliop on a phone: Expenses" width="230">
  <img src="screenshots/phone-plans.jpg" alt="Yliop on a phone: Plans & calendar" width="230">
</p>

*Screenshots made with example data.*

## What's inside

| Section | What it does |
|---|---|
| Today | Your plans, habits, routine, menu and a quick note for the day, on one page |
| Plans & calendar | Month calendar. Plans can have times, colours and repeats. Quick add understands "18:30 Dentist" |
| Lists | To-do and shopping lists you tick off |
| Routines & habits | Morning and evening routines, plus habit streaks for the week |
| Notes | A lined page for each day. Type on it, or write with a pen or finger (pressure-sensitive), and decorate it with stickers |
| Expenses | Wallets, a monthly budget, categories, a 6-month chart and CSV export |
| Weekly menu | Lunch and dinner for each day. Can fill empty days with ideas and turn the week into a shopping list |
| Food ideas | 15 basic recipes, plus your own. "Pick for me", add to the menu or to the shopping list |
| Checklists | Ready-made lists for moving house, travelling, the start of the school year and a party at home |
| Sticker pack | Colours, icons, banners and labels as transparent PNGs, with your name and currency built in |
| Print templates | A4 weekly menu, shopping list, routines, weekly schedule and checklist. Print them, or save them as PDF |
| Tables | An Excel / Google Sheets workbook (expenses and habits, with formulas and charts), plus CSV export |
| People & sharing | Accounts, your people, and what is shared by you or with you |
| Settings | Name, language, currency and categories (you write them once). Choose your sections, keyboard or pen, colour and theme. Backups |
| Welcome guide | How to open Yliop, how to save a copy, and the two ways to use it |

## Fixed payments, reminders and the desktop widget

In **Expenses › Fixed payments** you add what you pay regularly (car payment, rent, child support, insurance…): the amount, whether it's a minimum, the category, the first payment date and how often it repeats — every N days, weeks, months or years (every month, every 2 months, once a year…). If a date falls on a Saturday or Sunday it moves to the Friday before, like most paydays (you can switch that off per payment).

From that day on, the payment shows at the top of **Today** and Yliop sends a computer notification once a day until you tap **Paid**. Paying asks for the amount and date and adds the expense to the wallet. **Settings › Reminders** opens Yliop (minimised) when Windows starts, so the reminders always arrive; it switches on by itself when you add your first fixed payment.

**Settings › Reminders › Desktop widget** puts a small window on the desktop with what comes next — payments (due ones in red, with a **Paid** button), events and today's tasks — and when. Move it by its top bar; it can stay above other windows. Clicking a row opens Yliop on that page. The widget shows while Yliop is running (it starts minimised with Windows).

## Yliop on the phone

**https://raidex81.github.io/daybook/app/** — open it on the phone, sign in with the same account as on the PC, and add it to the home screen (Android: Chrome menu ⋮ › Install app; iPhone: Safari › Share › Add to Home Screen).

- The same app as on the PC (same code from `src/`), laid out for one hand: a bottom tab bar (Today, Plans, Expenses, Lists, More), bigger touch targets, sheets that slide up from the bottom. Same styles and themes.
- Same data, both ways, through the Yliop account: plans, expenses, fixed payments, lists, routines, menus, notes — and now also the settings that follow you (name, currency, categories, sections, language).
- Edits made on two devices at the same time are merged (expenses, payments, list entries… by their id) instead of one copy replacing the other.
- On the phone the diary and the sign-in are stored encrypted (WebCrypto, AES-256-GCM, a key that can't be read out of the browser). With a PIN (Settings › Security) the key is wrapped with the PIN and nothing opens without it; same lock rules as on the PC.
- Works offline and updates by itself: a new version is fetched in the background and used the next time Yliop opens. Built by `scripts/build-mobile.mjs` into `docs/app` (the "Phone app" workflow does it on every push to main).
- Touch: pull down at the top of a page to refresh (sync, Google Calendar events, important emails); swipe left/right to move between Today, Plans, Expenses and Lists. Turns with the phone: sideways it keeps the bottom bar (slimmer) and shows two columns; tablets get two columns upright and the full PC layout sideways.
- **The Android app** (`android/`, package `app.daybook.diary`) is the same phone app in an app of its own: its own icon, notifications for payments and reminders, and unlocking with your fingerprint instead of the PIN. Its content updates with the phone app, by itself.
- Only on the PC: the desktop widget, starting with Windows, Google Calendar connection (its events still reach the phone), attachments, the Excel workbook and the backups folder.

## Security

- **Encrypted on this computer.** The diary file and its 14 daily backups are encrypted with the Windows account (DPAPI). Copied elsewhere or opened by another Windows user, they can't be read. Older plain files are encrypted the first time 1.9.0 starts. The sign-in tokens (Supabase, Google) were already encrypted the same way, and are never written in clear text.
- **PIN lock (Settings › Security).** Yliop opens locked, locks itself after the chosen time without use (or Ctrl+L), and the main process keeps the diary, the sign-in and Google closed until the PIN is right. The PIN is never stored, only a scrypt hash. Wrong PINs: after 5, a pause of 30 s that doubles each time (also across restarts). While locked, the widget shows nothing and reminders can be discreet. Forgot the PIN: Yliop can only start again from zero on that computer; the diary comes back from the cloud after signing in.
- **Forgotten account password.** People & sharing › Forgot password? sends a reset email. Its link opens Yliop by itself (`yliop://reset`); if a browser page opens instead, its address can be pasted into Yliop. Yliop only accepts a link for the email it asked a reset for in the last 2 hours, so a link planted by someone else can't sign the computer into their account. Signed-in people can also change their password (current password asked first). For the link to open Yliop directly, add `yliop://**` under Supabase › Authentication › URL Configuration › Redirect URLs; without it, the paste route still works.
- **Protected copies.** Settings › Save a copy can carry a password (AES-256-GCM, key from scrypt).
- **Cloud.** Every table has row-level security: you read only your own items and those shared with you; only owners share, and a share can't be moved to another item or person; nobody can change the email others find them by; no table can be truncated through the app's API; nothing is callable without signing in; looking someone up by email is limited to 30 times an hour. New accounts need a password with 10+ characters, letters and numbers.
- **The app shell.** Sandboxed pages, strict Content Security Policy, every IPC message checked against the app's own page, no navigation away, no webviews, no permissions except copy-to-clipboard, no developer console in the installed app, and Electron fuses that block running it as Node, Node options/inspector flags and loading code from outside its signed package. Every release opens the real installed build on GitHub before it is published.

## Run it on your computer

1. Install **Node.js 20 or newer** from nodejs.org.
2. In PowerShell:
   ```powershell
   cd C:\Yliop
   npm.cmd install
   npm.cmd start
   ```

To build an installer locally without publishing it: `npm.cmd run dist:win`. To publish a new
version, see **RELEASE.md**.

## Turn on sharing (one time, about 10 minutes)

1. Go to supabase.com and create a **new project** (the free tier is enough). Use its own project rather than one shared with another app.
2. Open **SQL Editor › New query**. Paste everything from `supabase/migrations/001_daybook.sql` and press **Run**.
3. Go to **Project Settings › API**. Copy the **Project URL** and the **anon public** key into `src/js/config.js`.
4. Go to **Authentication › Sign In / Providers › Email**:
   - Leave **Confirm email** on if you want friends to confirm their address. Supabase's built-in mailer only sends a few emails per hour. If that's a problem, turn confirmation off or connect your own SMTP.
   - Under **URL Configuration**, set the Site URL to anything you own (for example the Yliop GitHub page). The confirmation link only needs to open, and then people sign in inside the app.
5. Run `npm.cmd start`, go to **People & sharing** and create your account.

How sharing works:
- Every person creates an account in their own Yliop.
- You add a friend by the **exact email** they signed up with. Nobody can browse or search other users.
- Press the share button on any plan, list, wallet, menu, routine, habit, recipe or note page. Tick who sees it and choose **Can view** or **Can edit**.
- Row Level Security on the server enforces all of this. People with edit rights can change an item, but they can't delete it, take it over, or share it on.

The anon key is meant to be public. It is safe to build into the installer because the database rules decide what each signed-in person can see.

## Google Calendar (two-way sync)

Settings › Google Calendar › **Connect**. Yliop plans go to the chosen Google calendar, and Google events come into Yliop (from 2 months back to a year ahead). Changes are copied both ways every few minutes.

**Several Google accounts.** Settings › Google Calendar › **Add another Google account** connects more accounts (work, personal, a project…). Events from all of them show in Yliop together, each account in its own colour; each account has its own calendar choice and switches. New plans go to the account marked *New plans go here*, or to the one chosen in the plan's **Google account** field. Plans linked before 1.16 belong to the first account.

**Attachments.** A plan can carry files (Edit plan › Attachments › Add file). Yliop keeps its own copy, so the original can be moved or deleted. When Google Calendar is connected, the file is also uploaded to the person's Google Drive and attached to the event; files attached in Google Calendar show up in Yliop and open in the web browser. Programs and scripts (.exe, .bat, .js…) and files over 25 MB are refused. Yliop only sees the Drive files it uploaded itself (`drive.file` permission). People who connected before version 1.4.0 see "Connect again" once in Settings, to give that permission.

One-time setup by the app owner, in Google Cloud Console (console.cloud.google.com):
1. Create a project named **Yliop**.
2. **APIs & Services › Library**: enable **Google Calendar API** and **Google Drive API** (for attachments).
3. **Google Auth Platform › Branding**: app name Yliop, your support email. **Audience**: External. While the app is in *Testing*, add every person who will connect under **Test users** (up to 100).
4. **Data Access › Add scopes**: `.../auth/calendar.events`, `.../auth/calendar.calendarlist.readonly` and `.../auth/drive.file`.
5. **Clients › Create client › Desktop app**. Copy the client ID and secret.
6. Running from source: copy `google.config.example.json` to `google.config.json` and paste them in. Releases: add them on GitHub under **Settings › Secrets and variables › Actions** as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The release build puts them in the app. They are kept out of the repository on purpose.

Note: while the Google app is in *Testing*, Google asks people to connect again every 7 days. To remove that limit, publish the app in Google Auth Platform › Audience. Because calendar access is a sensitive permission, Google then reviews it (privacy policy and a short description needed).

## Several Yliop accounts on one computer

**People & sharing › Yliop accounts on this computer › Add another account** opens an empty diary to sign in to another account. Every account keeps its own diary, sign-in, Google accounts, backups and attachments, and stays signed in, so **Switch** changes account with one click and no password. The account in use has its files in the usual place; the others wait, encrypted as always, in `%APPDATA%\Daybook\profiles\`. **×** removes a waiting account from the computer (its diary stays in the cloud). Forgetting the PIN removes every account from the computer.

## Important emails on the home screen

The home screen has an **Important emails** card. Each row is one important email (school, bank,
bills, health, people writing to you…). Tap it to read a short summary right there; **Open in Gmail**
opens that email only if you want to, and **Seen** removes it from the card.

The summaries are written by Alfredo's email assistant into the `email_digest` table of the Yliop
Supabase project (`supabase/migrations/003_email_digest.sql`). Yliop never reads Gmail itself and
needs no Gmail permission. Emails sent to another of your addresses (for example one forwarded into the main inbox) carry that address in the `account` column, and the card shows it under each email when more than one inbox appears (`supabase/migrations/006_email_digest_account.sql`). Row Level Security lets each account read only its own rows and change
only the "seen" mark; only the assistant (service role) can add rows. You must be signed in to Yliop
for the card to show emails; it shows the last 14 days and refreshes every 10 minutes.

**Events that came from an email** show a small envelope in *Upcoming events*. Tap one to read that
email in a popup (subject, sender, date, the text and the names of its attachments), with **Open in
Gmail** to see it in the inbox. The text comes from the same table (`body` and `attachments`
columns, `supabase/migrations/004_email_digest_body.sql`).

## What's new (notifications)

Whenever something is added to Yliop from somewhere else — an expense the email assistant recorded,
an event from Google Calendar, something shared with you, or anything you added on your other
device — it appears in the **What's new** card on the home screen and as a notification on the phone
or the computer. Tap the check mark to mark one as seen (or **All seen**); it disappears, and it is
marked seen on your other devices too. What you add yourself on a device never notifies that device.
With the PIN set to hide details, notifications only say that there is something new.

## Data and backups

- Your diary is saved in `%APPDATA%\Yliop\daybook-data.json` (Windows).
- The last 14 days are backed up automatically in the `backups` folder next to it.
- **Settings › Save a copy** writes the whole diary to one file. **Open a copy** merges it back in.
- The sign-in token is encrypted with the system keychain (Electron `safeStorage`).

## Project layout

```
main.js                 window, local storage, printing/PDF, file saving (guarded IPC)
preload.js              the small API the page can call
src/index.html          app shell, strict Content-Security-Policy
src/css/app.css         all styles (light/dark, pen mode, print)
src/js/i18n*.js         English / Português / Čeština
src/js/store.js         local-first data store
src/js/cloud.js         Supabase auth, sync and sharing (REST, no SDK)
src/js/mail.js          Important emails card on the home screen (reads email_digest)
src/js/views-*.js       the sections
src/js/stickers.js      sticker pack (SVG → transparent PNG)
mobile/                 the phone app's own files (layout, service worker, manifest)
scripts/build-mobile.mjs  builds the phone app from src/ and mobile/ into docs/app
android/                the Android app (a WebView around the phone app)
docs/                   GitHub Pages: the phone app (app/), the APK (download/), the site
screenshots/            the pictures in this README
supabase/migrations     database tables, rules and functions
templates/              Excel / Google Sheets workbooks (en, pt, cs)
.github/workflows       Windows release, phone app, Android app, CodeQL, security upkeep
tools/make_workbook.py  regenerates the workbooks
```

## Adding a language

Copy `src/js/i18n-pt.js` to a new file and translate the values (the English keys stay the same). Then add the language to `I18N.LANGS` in `src/js/i18n.js` and load the file in `src/index.html`.
