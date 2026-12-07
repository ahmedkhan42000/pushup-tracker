# Pushup Tracker

A free iPhone fitness app (installable web app) for daily pushups, gym workouts and streaks,
with a home-screen widget and smart reminders.

- **Setup on your iPhone:** see [SETUP.md](SETUP.md)
- **Stack:** React + TypeScript + Vite, data on the phone in IndexedDB (Dexie), offline via a service worker
- **Cloud (optional, free):** Supabase. Only a small daily summary and a backup, locked behind a secret sync key (`supabase/setup.sql`)
- **Widget & reminders:** Scriptable scripts in `scriptable/`, generated with your keys from the app's Settings

```powershell
npm install
npm run dev     # develop
npm test        # 80+ automated tests
npm run build   # production build in dist/
```
