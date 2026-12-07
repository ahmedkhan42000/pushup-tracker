# Pushup Tracker: free setup on your iPhone

Everything here is **free**. No Apple Developer account, no credit card.

| Part | What it does | Free service |
|---|---|---|
| The app | Opens from your home screen like a normal app, works offline | GitHub Pages |
| Cloud sync | Lets the widget and reminders see your count; keeps a backup | Supabase (free plan) |
| Widget | Today's pushups, what's left, streak on your home screen | Scriptable app |
| Reminders | Notifies you at set times **only if you're behind** | Shortcuts app (built in) + Scriptable |

Takes about 20–30 minutes the first time.

---

## Step 1: Put the app online (GitHub Pages)

1. Create a free account at **github.com** (skip if you have one).
2. Click **+ → New repository**.
   - Name: `pushup-tracker`
   - Visibility: **Public** (GitHub Pages is free only for public repos. Only the app's code goes there; your pushup data never does.)
   - Don't add a README. Click **Create repository**.
3. Tell Claude the repository address (looks like `https://github.com/YOUR-NAME/pushup-tracker.git`). Claude pushes the code. Windows will open a GitHub sign-in window the first time: sign in there yourself.
4. In the repository on github.com: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
5. Open the **Actions** tab and wait for "Deploy to GitHub Pages" to turn green (about 1–2 minutes).
6. Your app is now at: `https://YOUR-NAME.github.io/pushup-tracker/`

## Step 2: Free cloud database (Supabase)

1. Create a free account at **supabase.com** and click **New project**.
   - Name: `pushup-tracker`, pick the region closest to you.
   - Database password: make one up and keep it somewhere safe (you won't need it day to day).
   - Plan: **Free**. Click **Create** and wait a minute or two.
2. In the left menu open **SQL Editor → New query**. Open the file `supabase/setup.sql` from this project, copy **all** of it, paste it in, and click **Run**. You should see "Success. No rows returned".
3. Open **Project Settings → API** (or **API Keys**). Copy two things:
   - **Project URL** (like `https://abcdefgh.supabase.co`)
   - **anon / publishable key** (the *public* one). **Never** use the `service_role` / secret key.
4. Back on GitHub, in your repository: **Settings → Secrets and variables → Actions → Variables tab → New repository variable**. Add two:
   - `VITE_SUPABASE_URL` = the Project URL
   - `VITE_SUPABASE_ANON_KEY` = the anon/publishable key
5. **Actions** tab → **Deploy to GitHub Pages** → **Run workflow**. Wait for it to turn green.

## Step 3: Install the app on your iPhone

1. On your iPhone open **Safari** (it must be Safari) and go to `https://YOUR-NAME.github.io/pushup-tracker/`
2. Tap the **Share** button → **Add to Home Screen** → **Add**.
3. Open **Pushups** from your home screen. Always use this icon from now on: the home-screen app keeps its own data, separate from Safari.
4. Go to **Settings → Widget & reminders**. It should say **Synced just now** with a green dot.

## Step 4: Home-screen widget

1. Install **Scriptable** from the App Store (free).
2. In the Pushups app: **Settings → Copy widget script**.
3. Open Scriptable → tap **+** → paste → tap the title at the top and rename it `Pushup Widget` → **Done**.
4. Tap the script once to preview it. You should see your count.
5. Go to your home screen → press and hold an empty spot → **Edit → Add Widget** → **Scriptable** → choose **small** or **medium** → **Add Widget**.
6. While the icons are wiggling, tap the new widget → **Script: Pushup Widget**. Tap outside to finish.

Open the app from the **Pushups** icon, not by tapping the widget (iPhone can't open a home-screen web app from a widget, so a tap would open an empty copy in your browser). iPhone refreshes widgets on its own schedule, usually every 15–30 minutes.

## Step 5: Smart reminders

1. In the Pushups app: **Settings → Copy reminder script**.
2. Scriptable → **+** → paste → rename to `Pushup Reminder` → **Done**.
3. Tap **Pushup Reminder** once. Allow notifications when asked. If you're behind today you'll get a test notification.
4. Open the **Shortcuts** app → **Automation** tab → **+** (or **New Automation**).
   - **Time of Day** → set **12:00**, **Daily** → choose **Run Immediately** → **Next**.
   - **New Blank Automation** → **Add Action** → search **Scriptable** → **Run Script** → tap *Script* and choose **Pushup Reminder** → **Done**.
5. Repeat step 4 for each reminder time you want (for example **17:00** and **20:00**).

At each time, the script checks your real count. If you've already hit your target, it stays quiet. If not, you get something like **"60 pushups to go: 40/100 done today. Keep your 3-day streak alive 🔥"**.

## Step 6: Check it all works

- [ ] Log 10 pushups in the app → **Settings** shows *Synced just now*
- [ ] Run **Pushup Widget** in Scriptable → it shows the new number
- [ ] Run **Pushup Reminder** in Scriptable → you get a notification (if below target)
- [ ] Put the phone in **Airplane mode** → the app still opens and logs pushups → turn it off → it syncs again
- [ ] Settings → **Save backup** saves a file to the Files app

---

## Moving to a new phone

Old phone: **Settings → Your sync key → Copy**. Keep it somewhere private.
New phone: install the app (Step 3) → **Settings → New phone? → paste the key → Restore**.
The copied widget/reminder scripts contain your key too, so set those up again from the new phone.

## Good to know

- **Privacy:** your data is only readable with your secret sync key. The database refuses direct access; it only answers questions that include the key. Don't post the scripts or key anywhere.
- **Supabase pauses** free projects after about a week of no use. If the widget says it can't load, log in at supabase.com and click **Restore project** (free).
- **Updates:** when Claude changes the app and pushes it, the app updates itself the next time you open it (sometimes it takes two opens).

## For development on the PC

```powershell
cd D:\CLAUDE_CODE\Pushup-Tracker
copy .env.example .env.local   # then fill in the two Supabase values
npm run dev                    # local app on http://localhost:5173
npm test                       # run all automated tests
```
