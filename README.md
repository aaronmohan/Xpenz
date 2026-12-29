# Xpenz

An offline expense tracker for Android. It turns your monthly salary into one number: what you can spend today.

**[Download the latest Xpenz.apk](https://github.com/aaronmohan/Xpenz/releases/latest/download/Xpenz.apk)** (about 1 MB, Android 8 or newer)

Open the file on your phone and allow installing from this source when asked. There is no login, and everything you enter stays on your phone.

## Screenshots

| Today | Adding an expense | Over the limit | Spending |
| :---: | :---: | :---: | :---: |
| <img src="docs/today.png" width="200" alt="Today screen: 1,131 rupees left for today, with a bar for every day until payday"> | <img src="docs/add.png" width="200" alt="Adding a 1,900 rupee expense, with a preview of how the coming days drop"> | <img src="docs/over.png" width="200" alt="Today screen turned lime: 769 rupees over the limit"> | <img src="docs/spending.png" width="200" alt="Spending for the month by day and by category"> |

| Plan | Your percentages | Salary day | Lent |
| :---: | :---: | :---: | :---: |
| <img src="docs/plan.png" width="200" alt="Emergency fund shown as a filling heart, with savings goals and bills"> | <img src="docs/percentages.png" width="200" alt="Sliders for needs, wants, savings and emergency percentages"> | <img src="docs/salary.png" width="200" alt="Salary added to what was left and split again"> | <img src="docs/lent.png" width="200" alt="Money lent to people, with one loan overdue"> |

The data shown is made up.

## What it does

- **Daily limit.** Spend too much today and the extra comes off the coming days, evenly. Spend less and they go up.
- **Salary day.** Asks if your salary has arrived, adds what you have left, and splits the total again.
- **Your own percentages.** Needs, wants, savings and emergency, changed any time.
- **Emergency fund.** Builds up to a target of 3 to 12 months of needs, then sends its share to savings.
- **Goals, bills and loans.** Saves towards goals, holds bills back from your daily limit, and tracks who owes you.
- **Forecast.** Warns you if the money will run out before payday.

## The maths

- Free money `S = needs + wants - unpaid bills`, days to payday `D` (today included), spent today `x`.
- Today's limit is `(S + x) / D`. Going over by `e` lowers each remaining day by `e / (D - 1)`.
- Salary day: `pool = salary + what is left`, split by percentage with the largest-remainder method, so no paisa is lost.
- Goals share the savings in proportion to what each needs per month.
- Spending pace is an exponentially weighted mean of finished days (weight 0.3).

## For developers

Built with TypeScript, Preact and Capacitor. `src/core` is the money engine, `src/screens` and `src/ui` are the interface, and `android` is the native shell.

| Command | What it does |
| --- | --- |
| `npm run dev` | Run in a browser |
| `npm test` | Test the money engine |
| `npm run build` then `npm run test:app` | Drive the whole app in Chrome |
| `node tools/demo.mjs` | Retake the screenshots |
| `.\build-apk.ps1` | Build the signed `Xpenz.apk` |

To release a version, commit the new `Xpenz.apk` and push a tag such as `v1.3`. GitHub then publishes it under Releases. Signing needs `android/runway.keystore` and `android/keystore.properties`, which are not in this repository.

---

Developed by Aaron. © 2026 Aaron. All rights reserved.
