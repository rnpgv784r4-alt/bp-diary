# My BP Diary 🩺

A simple, private blood pressure diary for twice-a-day readings, built for older adults: large text, big buttons and no clutter.

- **Private by design:** readings are stored only in the phone's browser (`localStorage`). There's no login and no server. Everyone who opens the link gets their own separate diary.
- **Installs like an app:** use "Add to Home Screen" on iPhone or Android.
- **Works offline** once it has been opened.

## Features
- Morning and evening checklist, with a streak for days where both readings are logged
- Checks that catch typos, plus optional notes (Took Meds, Rested 5 Min, Felt Dizzy, Headache)
- Instant feedback based on American Heart Association (AHA) categories, with crisis steps and a one-minute re-test timer
- Doctor Report: a PDF for MyChart and other patient portals, a copyable text summary, and a print view
- Evening Blessing: a comforting verse each night (KJV, with a link to the NKJV) and saved favorites
- Reminders: daily calendar alarms (`.ics`) and app notifications
- Backup and restore (JSON)
- Day / Night mode and family profiles on one phone
- **Family sharing (optional):** family members can follow her readings live, view only, using a private family code (Supabase)

---

## Publish it on GitHub Pages (free)

You need a free GitHub account. GitHub builds the site for you, so you don't have to install anything to publish.

### Option A: from a computer with Git
```bash
# 1. Unzip the project and open a terminal in the folder
cd bp-diary

# 2. Create the repository on GitHub first: github.com → New repository →
#    name it "bp-diary", make it Public, and DON'T add a README.

# 3. Push the code (replace YOUR-USERNAME)
git init
git add .
git commit -m "My BP Diary"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/bp-diary.git
git push -u origin main
```

### Option B: no terminal
On github.com, open your new empty repository, choose **uploading an existing file**, and drag in everything inside the `bp-diary` folder.
Also upload the hidden `.github` folder. On a Mac, press **Cmd + Shift + .** in Finder to show hidden files.

### Turn on Pages (one time)
1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Open the **Actions** tab and wait for the green check (about 1–2 minutes). If the first run failed because Pages wasn't turned on yet, click it and choose **Re-run all jobs**.
4. Your app is live at **https://YOUR-USERNAME.github.io/bp-diary/**

Every time you push a change, the site rebuilds automatically.

---

## Family sharing with Supabase (optional, free)

Her phone stays the source of truth and works offline. When sharing is on, new readings upload in the background,
and family phones that follow her code update within seconds. Family members can only **view**: adding and deleting
need a hidden key that exists only on her phone.

### 1. Create the database (about 5 minutes)
1. Sign up at **supabase.com** (the free plan is plenty) and click **New project**. Pick any name and a strong database password.
2. When the project is ready, open **SQL Editor → New query**, paste everything from `supabase/schema.sql`, and click **Run**.
   You should see "Success. No rows returned".
3. Open **Project Settings → API** (or the **Connect** button) and copy:
   - **Project URL**, for example `https://abcd1234.supabase.co`
   - **anon public** key (newer projects call it the **publishable** key)

These two values are meant to be public. The tables are locked, and the database functions check the family code and owner key.

### 2. Give the keys to GitHub
In your repository on github.com, open **Settings → Secrets and variables → Actions → New repository secret** and add:

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | your Project URL |
| `VITE_SUPABASE_ANON_KEY` | your anon / publishable key |

Then rebuild: **Actions → Deploy to GitHub Pages → Run workflow** (or push any change).

Or with the GitHub CLI:
```bash
gh secret set VITE_SUPABASE_URL --body "https://abcd1234.supabase.co"
gh secret set VITE_SUPABASE_ANON_KEY --body "your-anon-key"
gh workflow run "Deploy to GitHub Pages"
```

### 3. Use it
- **On Mom's phone:** Me → Family sharing → **Turn on family sharing** → **Share the code**.
- **On a family phone:** open the same app link, tap the name at the top → **Follow with a family code** → type the code.
- If the code ever gets out: Me → Family sharing → **Make a new code** (the old one stops working right away).
- **Stop sharing** removes her synced readings from Supabase. They stay on her phone.

### Quick check after setup
1. Turn sharing on with Mom's profile. The badge should say **Synced just now**.
2. In Supabase → **Table Editor → readings**, her readings appear as rows.
3. Follow the code on a second phone. Log a reading on her phone, and it appears on the second phone within a few seconds.

To run it on your computer with sync: copy `.env.example` to `.env.local`, fill in the two values, then `npm install && npm run dev`.

---

### 4. Family notifications (optional)

Followers can get a notification on their phone whenever the diary owner saves or edits a reading.

1. Run the latest `supabase/schema.sql` again in **SQL Editor** (it adds the notification tables).
2. In Supabase, open **Edge Functions → Deploy a new function → Via Editor**. Name it `notify-family`,
   replace the sample code with everything in `supabase/functions/notify-family/index.ts`, and tap **Deploy**.
3. Open the function's **Details** and turn **off** "Verify JWT with legacy secret" (the function checks
   the family code and owner key itself). Save.
4. On a follower's phone: open the app **from the Home Screen** (required on iPhone, iOS 16.4 or later),
   switch to the person you follow, and tap **Turn on notifications** on Today.

No keys to copy: the function makes its own notification keys the first time and keeps them in the database.

## Put it on Mom's phone
- **iPhone:** open the link in **Safari**, tap **Share**, then **Add to Home Screen**. Always open the app from that icon: it keeps her data safe from Safari's clean-up and makes notifications possible (iOS 16.4 or later).
- **Android:** open the link in **Chrome**, tap **⋮**, then **Install app**.

Then:
1. Tap **Me** and enter her name, her doctor's name and phone number, and her target, if her doctor gave her one.
2. Tap the shaking **⏰** and then **Add Reminders to My Calendar**. On iPhone, tap **Add All**.
3. Now and then, save a backup with **Me → Save Backup File**.

## Reminders: what to expect
| Method | Reliability |
|---|---|
| 📅 Calendar alarms (`.ics`) | Rings every day, even with the app closed. **Use this one.** |
| 🔔 App notifications | Fire while the app is open or was used recently. On Android, the installed app may also check about once an hour in the background. |

Notifications at an exact time with the app fully closed would need a small push server. `public/sw.js` already handles `push` events, so you can add one later.

## Work on it locally (optional)
```bash
npm install
npm run dev      # opens a local preview
npm run build    # production build in /dist
```

## Updating
After you change `public/sw.js` or want phones to pick up a new version quickly, bump `VERSION` at the top of `public/sw.js`.

---
*For personal tracking only. Not a substitute for professional medical advice, diagnosis or treatment.*
*Bible verses: King James Version (public domain).*
