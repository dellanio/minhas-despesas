<div align="center">

<img src="play-store/icon-512.png" alt="Minhas Despesas icon" width="128" />

# Minhas Despesas

**Personal expense tracker for Android: monthly dashboard, categories, recurring bills and installments, automatic capture of purchases from bank SMS and notifications, with optional Firebase sync**

[![Platform](https://img.shields.io/badge/Platform-Android%2010%2B-3DDC84.svg?style=flat&logo=android)](https://developer.android.com)
[![Release](https://img.shields.io/github/v/release/dellanio/minhas-despesas?label=Download&color=2ea44f)](https://github.com/dellanio/minhas-despesas/releases/latest)
[![Language](https://img.shields.io/badge/Language-Kotlin%20%2B%20WebView%20(HTML%2FJS)-7F52FF.svg?style=flat&logo=kotlin)](https://kotlinlang.org)
[![Backend](https://img.shields.io/badge/Sync-Firebase%20Firestore%20(optional)-FFCA28.svg?style=flat&logo=firebase)](https://firebase.google.com)
[![Offline](https://img.shields.io/badge/Works-Offline-success.svg?style=flat)](#-key-features)

*Your data stays on the phone. The cloud is opt-in.*

[Português (README.pt-BR.md)](README.pt-BR.md)

</div>

---

## ⬇️ Download

- **Android APK (`v1.2.0`, `direct` flavor — SMS + Notifications):** download [`MinhasDespesas-v1.2.0-direct.apk`](https://github.com/dellanio/minhas-despesas/releases/download/v1.2.0/MinhasDespesas-v1.2.0-direct.apk) or open the [latest GitHub Release](https://github.com/dellanio/minhas-despesas/releases/latest).
  - Works offline out of the box (no Firebase key bundled). For cloud sync, the wizard in **More → Cloud (Firebase)** helps you create and connect your own project.
  - To install on Android 10+, open the downloaded `.apk` and allow **Install unknown apps** if prompted.
- **Google Play (`play` flavor — Closed Testing / Alpha):** join via [Google Play Testing](https://play.google.com/apps/testing/com.planoplusdev.minhasdespesas) (Push notifications only; SMS permissions removed to comply with Play policy).

## 📸 Screenshots

<div align="center">
  <table>
    <tr>
      <td align="center"><b>Overview</b></td>
      <td align="center"><b>Statement</b></td>
      <td align="center"><b>Recurring</b></td>
    </tr>
    <tr>
      <td><img src="play-store/screenshots/01-home.png" alt="Overview" width="220" /></td>
      <td><img src="play-store/screenshots/02-extrato.png" alt="Statement" width="220" /></td>
      <td><img src="play-store/screenshots/03-fixas.png" alt="Recurring" width="220" /></td>
    </tr>
  </table>
</div>

The screenshots use demo data.

## ⚡ The Problem

Spreadsheets are tedious, and bank apps only show their own accounts. Small purchases go unrecorded, installments and monthly bills get lost, and by the end of the month nobody knows where the money went.

## 💡 The Solution: Minhas Despesas

An Android app that records spending with as little typing as possible. It reads purchase alerts that arrive on the phone, suggests the store and category, and shows the month as a single dashboard with a running total.

## 🚀 Key Features

- **Monthly overview:** month selector, income, expenses and balance, budget progress and a cumulative daily chart (solid line up to today, dashed for known future bills).
- **Categories and subcategories:** editable, with icon, color and budget.
- **Recurring bills and installments:** monthly items, installment plans, paid/received marking, per-month value overrides.
- **Purchase capture (optional):** from SMS (`direct` build) and from notifications (all builds), with an app filter to ignore chat apps.
- **Editable SMS layouts:** templates with `{valor}`, `{loja}`, `{data}`, `{hora}`, `{cartao}`, `{parcelas}`, `{*}` markers or regex with named groups; unrecognized messages go to a review queue.
- **Learns merchants:** when you fix a name or category, it applies the fix to past and future entries from that store.
- **Optional Firebase sync:** email login, Firestore, offline-first, local changes kept on conflict.
- **Export:** JSON backup and CSV.

## 🏗️ Architecture

- **Native shell (Kotlin):** `MainActivity` hosts a WebView, and receivers/services handle SMS (`SmsReceiver`), notifications (`PushNotificationListener`) and background sync (`FirestoreBgSync`).
- **UI and logic (`app/src/main/assets/index.html` + `app.js`):** a single page with all screens and local storage, under a strict Content-Security-Policy (no inline or remote scripts).
- **Firebase SDK:** the official `firebase` npm package, pinned in `package.json`/`package-lock.json` and bundled into the APK at build time (`web/firebase-sdk.js` → `app/src/main/assets/firebase-sdk.js`). Nothing is downloaded at runtime.
- **Cloud (optional):** Firestore under `/users/{uid}/...`; `firestore.rules` restricts each account to its own path.
- **Two flavors:**
  - `direct`: sideloaded APK, application id `com.minhasdespesas.app`, SMS enabled.
  - `play`: Google Play build, application id `com.planoplusdev.minhasdespesas`, SMS permissions removed.

## 🔧 Setup

### 1. Firebase (only if you want sync)

No Firebase project is bundled with the app: each person connects their own. In **More → Cloud**, a wizard walks through 4 steps:

1. Create a project in the [Firebase console](https://console.firebase.google.com) (the free Spark plan is enough).
2. Enable **Authentication → Email/password**.
3. Create the **Firestore** database and publish the rules. The **Copy the rules** button copies this repository's `firestore.rules`, which ships inside the app.
4. Register a **Web app** and paste its `firebaseConfig` into the app.

The configuration stays on the device. The build never packages a `firebase-config.js`, even if one exists in the assets folder, and `ci/verificar-apk.sh` rejects any APK that contains one.

The web `firebaseConfig` is a public identifier; security comes from the Firestore rules and login. Never commit a service account key.

### 2. Build

Requires Node.js 20+, JDK 17+ (tested with JDK 21), Android SDK 36 and Gradle 8.11.1.

```bash
npm ci --ignore-scripts   # installs the pinned Firebase SDK and esbuild
npm run build:web         # bundles the SDK into app/src/main/assets/firebase-sdk.js
gradle :app:assembleDirectDebug
```

The Gradle build stops with a message if the SDK bundle is missing. Dependabot opens pull requests when Firebase, the GitHub Actions or the Gradle dependencies get updates.

Signing is read from `local.properties` or environment variables, never from the repository:

| Purpose | `local.properties` | Environment |
| --- | --- | --- |
| Personal key (`direct`) | `pessoal.storeFile`, `pessoal.storePassword`, `pessoal.keyAlias`, `pessoal.keyPassword` | `PESSOAL_STORE_FILE`, `PESSOAL_STORE_PASSWORD`, `PESSOAL_KEY_ALIAS`, `PESSOAL_KEY_PASSWORD` |
| Play upload key | `play.storeFile`, `play.storePassword`, `play.keyAlias`, `play.keyPassword` | `PLAY_STORE_FILE`, `PLAY_STORE_PASSWORD`, `PLAY_KEY_ALIAS`, `PLAY_KEY_PASSWORD` |

Without a key, release builds come out unsigned.

### 3. Enable SMS (`direct` build)

Open the app, tap **Enable SMS reading** and grant the SMS and notification permissions. Check the first entry of each bank message format: the bundled Nubank and Itaú templates are examples and must be confirmed against real messages.

## 🔒 Privacy

- No ads, no data sale.
- SMS and notification text is processed on the device.
- With Firebase enabled, entries, layouts and the review queue (which includes the SMS text) sync to your own account.
- The privacy policy page is in `play-store/public/privacidade.html`.

## ⚠️ Honest limitations

- The `direct` APK on GitHub Releases is signed with a debug key unless personal signing secrets are configured in GitHub Actions; the `play` flavor is distributed separately via Google Play Closed Testing.
- The repository has no automated tests.
- `.github/workflows/gerar-apk.yml` runs automatically on pushes/PRs to `main` (uploading the `direct` APK artifact) and publishes a GitHub Release on `v*` tags or manual dispatch (`publish_release=true`), using signed release when `PESSOAL_KEYSTORE_BASE64` and related secrets are set, otherwise `directDebug`.
- No license has been chosen yet.
