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
