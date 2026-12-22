![MyDay cover art](.github/readme/cover.png)

# MyDay

A private daily check-in for Android and desktop. Tap **Positive** or **Negative** to color today's square green or red. Tap the selected button again to undo, or tap the other button to switch. Select a past square to correct or clear it. Missing days stay blank.

![MyDay screenshots](.github/readme/screenshots.png)

## Desktop and sync

Use Node 24 and npm. From the repository root, run the following commands on the Mac.

```sh
cd web
npm ci
npm run build
npm start
```

Open [MyDay](http://127.0.0.1:3020) locally. The TanStack Start desktop and pairing screen listen on loopback. Run the following command separately to publish **only the sync endpoint** to your tailnet. Use a free HTTPS port and leave the Node server running.

```sh
tailscale serve --bg --https=8460 http://127.0.0.1:3021
```

Select **Pair phone** on desktop. In Android settings enter the HTTPS address printed by Tailscale (including the port) and the private pairing code. The phone must be on your tailnet. The address can be prefilled at build time via EXPO_PUBLIC_SERVER in mobile/.env.local. Never put the code there.

The Mac stores days and the pairing secret under ~/.myday by default (override with MYDAY_HOME). Back up days.json privately. Stop the service and remove the pair file to generate a new code on restart. Pair again on your devices. The phone stores its code in SecureStore and days in app-local storage. Sync runs on open, after changes and periodically while active. Offline phone edits retry on reconnect. The latest device timestamp wins per date, including clears. Keep device clocks synchronized.

## Android

```sh
cd mobile
npm ci
npx expo run:android
```

Requires an Android SDK, JDK 17 and an ARM64 device or emulator. Use your own signing key for distribution. Allow notifications at first launch for the daily 7 PM local reminder. Android power management can delay delivery. Toggle the reminder in Settings.

## Google backup

Android backs up days and the reminder setting to the phone's Google account about once a day, through `mobile/plugins/DailyBackup.kt`. This needs backup turned on in Android settings. The pairing code is not included, so pair again after a restore. To back up now, run `adb shell bmgr backupnow com.kalenwallin.myday`. Android restores the backup when the app is installed again with the same signing key. Run `npx expo prebuild --platform android --no-install` from `mobile` after changing the plugin.

## Import

In HabitKit choose **Backup & Restore → Export a copy**. Select the JSON file with **Import HabitKit** on desktop or in Android settings. Review the count and confirm. The importer maps Positive Day and Negative Day by habit ID and uses the recorded timezone offset. It ignores zero counts, deduplicates dates, skips conflicts, and preserves existing MyDay edits. Only the date and check-in are retained.

## Statistics

Week (Sunday through Saturday), month, quarter, year and custom ranges are inclusive. Percentages divide by recorded days. The outlook estimates today until you check in, then tomorrow.

For each of the preceding 365 calendar days, count the length and sign of the streak immediately before it. Missing days break streaks. Let p be the overall positive fraction and let w of n recorded days following the same streak as the current one be positive. The estimate is (w + 48 × p) / (n + 48). The negative estimate is its complement. Rare streaks stay close to the annual rate. With no records, the outlook stays blank.

Run checks from the repository root.

```sh
node --test shared/day.test.mjs
node shared/backtest.mjs ~/.myday/days.json
(cd mobile && npm run check)
(cd web && npm run build && npm run check)
```

The optional backtest prints the baseline weight, sample count and mean squared probability error, using only earlier dates for each forecast. Lower is better. Infinity gives the annual rate alone. Results on historical data do not guarantee future accuracy.
