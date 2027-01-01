# Weight & Calorie Tracker (Android + Static Next.js)

A personal, single-user weight, calorie, and step tracker built with Next.js (App Router, static export), TypeScript, Tailwind CSS, Framer Motion, Recharts, and Capacitor for Android. No backend server and no external database — your data stays on your device and syncs directly to a private GitHub repository.

## Features & Screens

1. **Today**: Calories left, calories eaten vs target, maintenance estimate (Mifflin-St Jeor initially, adaptive 14–28d after 14 days of data), required daily deficit, provisional actual deficit (`Day not finished yet`), current weight, and synced steps (with a `✓ 10k` milestone badge once 10,000 steps are reached while continuing to count extra steps).
2. **Log**: Daily weight entry, calorie entries with optional food names (add, inline edit, delete with tombstone preservation), date switcher, and Health Connect step sync with manual fallback.
3. **Deficit**: Day-wise calorie deficit breakdown, weekly total deficit, and comparison against the weekly deficit target required by your goal weight loss pace (supports Last 7 days and Mon–Sun calendar weeks).
4. **Steps**: Past daily steps log, weekly average steps, weekly step bar chart, and 10k milestone counts (supports Last 7 days and Mon–Sun calendar weeks).
5. **Progress**: Daily logged weight chart and day-wise logged entries (with 7-day trend average context), average intake, average deficit, 7-day average steps, distance to goal, and projected goal date, plus quick access to Weekly overview.
6. **Weekly overview** (opened from the top-right calendar icon, Progress screen, or tapping the recurring Sunday notification): Full weekly summary covering weight change, calorie deficit pace, estimated fat change, 7-day trend & goal trajectory, steps consistency, combined day-by-day breakdown, and customizable Sunday reminder schedule with test notification trigger.
7. **Goal & Themes** (opened from the top-right palette & profile icons): 7 frosted-glass UI themes (Cobalt, Crimson, Emerald, Violet, Amber, Cyan, and Neutral Gray) plus height, age, sex, activity level, current weight, goal weight, weekly loss rate presets/custom input, and daily step goal with live safety floor clamping (`1500 kcal` male / `1200 kcal` female), achievable rate calculation, `> 1% body weight/week` warning, and automatic maintenance switch at goal weight.

## Architecture & Build Order

1. **Calculations** (`src/lib/calculations.ts`, `src/lib/calculations.test.ts`): Pure functions for 7-day trend weight, Mifflin-St Jeor initial maintenance, adaptive 14–28 day maintenance (`average intake - trend weight change * 7700 / days`, excluding unlogged days and keeping prior estimates on sparse data), safety floors, >1% rate warnings, weekly deficit/steps/overview aggregations, and goal projections.
2. **Screens** (`src/components/screens/TodayScreen.tsx`, `LogScreen.tsx`, `DeficitScreen.tsx`, `StepsScreen.tsx`, `ProgressScreen.tsx`, `WeeklyOverviewScreen.tsx`, `GoalScreen.tsx`): Dark glass mobile UI with bottom navigation (`src/components/BottomNav.tsx`).
3. **Storage & Sync** (`src/lib/storage.ts`, `src/lib/githubSync.ts`, `src/lib/githubSync.test.ts`): Local-first storage (`localStorage` + `@capacitor/preferences`), offline sync queue, SHA-verified GitHub Contents API updates for `profile.json` and `data/YYYY-MM.json`, and 409/422 conflict re-fetch + merge by entry ID & timestamp (keeping deletions).
4. **Steps & Notifications** (`src/lib/steps.ts`, `src/lib/steps.test.ts`, `src/lib/notifications.ts`, `src/lib/notifications.test.ts`, `android/app/src/main/java/com/personal/healthtracker/RealtimeStepsPlugin.java`): `@capgo/capacitor-health` integration reading deduplicated daily step totals from Android Health Connect (today + past days) synced on open, resume, and foreground polling, combined with a native Android `Sensor.TYPE_STEP_COUNTER` listener (`ACTIVITY_RECOGNITION`) for real-time step updates, manual fallback, and recurring Sunday local notifications via `@capacitor/local-notifications`.
5. **Animations** (`src/components/ui/GlassCard.tsx`, `ProgressBar.tsx`, `AnimatedNumber.tsx`, `src/app/page.tsx`): GPU-friendly Framer Motion transforms (`scaleX` progress bars, count-ups, page transitions, button presses) honoring `prefers-reduced-motion`.

---

## 1. GitHub Private Repo & Token Setup

There are intentionally **no GitHub settings in the UI**. Repository coordinates and credentials are injected at static build time from your git-ignored `.env` or `.env.local` file.

1. Create a **private** GitHub repository (for example, `your-username/weight-tracker-data`) initialized with a `main` branch.
2. In GitHub, go to **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
3. Configure the token strictly with minimum scope:
   - **Repository access**: *Only select repositories* → choose only your private data repo.
   - **Repository permissions → Contents**: **Read and write**.
   - Leave all other permissions unset.
4. Edit the git-ignored `.env` file (or create `.env.local`, which takes precedence over `.env` in Next.js — never commit either file):

```env
NEXT_PUBLIC_GITHUB_REPO=your-username/weight-tracker-data
NEXT_PUBLIC_GITHUB_TOKEN=github_pat_your_fine_grained_token
NEXT_PUBLIC_GITHUB_BRANCH=main
```

The app stores and syncs:
- `profile.json`
- `data/YYYY-MM.json` (one file per month)

---

## 2. Permissions, Notifications & Health Connect

Android Health Connect integration uses `@capgo/capacitor-health` (`READ_STEPS` and optional `READ_HEALTH_DATA_HISTORY` for >30 day history), and recurring Sunday weekly overview notifications use `@capacitor/local-notifications`:

- Minimum Android SDK is configured as **`minSdkVersion = 26`** (Android 8.0) in `android/variables.gradle`.
- Permissions declared in `android/app/src/main/AndroidManifest.xml`:
  - `android.permission.ACTIVITY_RECOGNITION` (live hardware step counter updates while the app is open)
  - `android.permission.health.READ_STEPS`
  - `android.permission.health.READ_HEALTH_DATA_HISTORY`
  - `android.permission.POST_NOTIFICATIONS` (Sunday weekly progress recap notification; tapping it opens the **Weekly overview** screen)
- The rationale & Android 14+ permission usage activities are registered automatically by `@capgo/capacitor-health`, and load the local privacy policy page bundled from `public/privacypolicy.html` (`file:///android_asset/public/privacypolicy.html`).
- **On your phone**:
  - Android 14+ includes Health Connect in system settings (`Settings → Security & privacy → Privacy controls → Health Connect`).
  - Android 9–13 requires installing the **Health Connect by Android** app from Google Play and linking a step source (e.g., Google Fit, Samsung Health, or Fitbit) that writes steps into Health Connect.
  - On first launch (or via **Allow Health Connect** on the **Log** tab), grant read access for **Steps**. If Health Connect is unavailable or denied, **Manual fallback** on the **Log** tab lets you enter steps directly.

---

## 3. Development, Unit Tests & Static Build

Prerequisites: **Node.js 22+** and **npm 10+**.

```bash
# Install dependencies
npm install

# Run unit tests (calculations, GitHub conflict merge, steps mapping, screens)
npm test

# Run TypeScript check
npm run typecheck

# Build static Next.js export into ./out
npm run build
```

---

## 4. Building the Android APK

Prerequisites for native Android builds:
- **JDK 21** (`JAVA_HOME` configured)
- **Android Studio** (with Android SDK API 36, Build-Tools, and Platform-Tools installed)

### Build & Sync Web Assets into Android

After configuring `.env` (or `.env.local`):

```bash
npm run cap:sync
```

This runs `next build` (embedding `.env` / `.env.local` values into `out/`) and copies the static bundle and Capacitor plugins into `android/`.

### Build Debug APK via Command Line

```bash
cd android
./gradlew assembleDebug
```

On Windows PowerShell:

```powershell
cd android
.\gradlew.bat assembleDebug
```

The debug APK is written to:
`android/app/build/outputs/apk/debug/app-debug.apk`

Install directly onto a USB-connected Android device (with USB Debugging enabled):

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

### Build Signed Release APK via Android Studio

1. Run `npm run cap:open` (or open the `android/` folder in Android Studio).
2. Let Gradle sync finish.
3. Choose **Build → Generate Signed Bundle / APK → APK**, select/create your keystore, and build the `release` variant.
