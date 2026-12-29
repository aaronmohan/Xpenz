# Xpenz

An offline expense tracker for Android. It turns a monthly salary into one number: what you can spend today.

- `src/core` is the money engine. No UI, all amounts in whole paise.
- `src/screens`, `src/sheets.tsx`, `src/ui` are the interface.
- `android` is the native shell (Capacitor).

## Download

[**Download Xpenz.apk**](https://github.com/aaronmohan/Xpenz/raw/main/Xpenz.apk) (version 1.3, about 1 MB, Android 8 or newer)

Open the file on your phone and allow installing from this source when asked. Everything you enter stays on your phone.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Run in a browser |
| `npm test` | Test the money engine |
| `npm run build` then `npm run test:app` | Drive the whole app in Chrome |
| `.\build-apk.ps1` | Build the signed `Xpenz.apk` |

## The maths

- Free money `S = needs + wants - unpaid bills`, days to payday `D` (today included), spent today `x`.
- Today's limit is `(S + x) / D`. Going over by `e` lowers each remaining day by `e / (D - 1)`.
- Salary day: `pool = salary + what is left`, split by percentage with the largest-remainder method, so no paisa is lost.
- When the emergency fund reaches its target, its share overflows into savings.
- Goals share the savings in proportion to what each needs per month.
- Spending pace is an exponentially weighted mean of finished days (weight 0.3).

## Keep these safe

`android/runway.keystore` and `android/keystore.properties` sign the app. Without them you can't install an update over the existing app. They are ignored by git, so back them up yourself.

---

Developed by Aaron. © 2026 Aaron. All rights reserved.
