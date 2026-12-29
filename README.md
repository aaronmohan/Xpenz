# Xpenz

An offline expense tracker for Android. It turns your monthly salary into one number: what you can spend today.

**[Download the latest Xpenz.apk](https://github.com/aaronmohan/Xpenz/releases/latest/download/Xpenz.apk)** (about 1 MB, Android 8 or newer)

Open the file on your phone and allow installing from this source when asked. There is no login, and everything you enter stays on your phone.

## Screenshots

| Today | Adding an expense | Over the limit | Spending |
| :---: | :---: | :---: | :---: |
| <img src="docs/today.png" width="200" alt="Today screen: 1,040 rupees left for today, with a bar for every day until payday"> | <img src="docs/add.png" width="200" alt="Adding a 1,900 rupee expense, with a preview of how the coming days drop"> | <img src="docs/over.png" width="200" alt="Today screen turned lime: 860 rupees over the limit"> | <img src="docs/spending.png" width="200" alt="Spending for the month by day and by category"> |

| Plan | Bills every 1, 2 or more months | Loans | Recording a loan |
| :---: | :---: | :---: | :---: |
| <img src="docs/plan.png" width="200" alt="Emergency fund shown as a filling heart, with savings goals and bills"> | <img src="docs/bill.png" width="200" alt="Electricity bill set to come every 2 months"> | <img src="docs/loans.png" width="200" alt="Money lent to people, with one loan overdue and part paid"> | <img src="docs/lend.png" width="200" alt="A loan slip: 1,500 rupees lent to Kabir, due in a week"> |

| Split by amount | Day report | Light mode | The tour |
| :---: | :---: | :---: | :---: |
| <img src="docs/split.png" width="200" alt="Exact amounts for wants, savings and emergency, with the rest going to needs"> | <img src="docs/report.png" width="200" alt="Evening report comparing today's spending with yesterday"> | <img src="docs/light.png" width="200" alt="Today screen in light mode"> | <img src="docs/tour.png" width="200" alt="A guided tour with the app pages side by side"> |

The data shown is made up.

## What it does

- **Daily limit.** Spend too much today and the extra comes off the coming days, evenly. Spend less and they go up.
- **Salary day.** Asks if your salary has arrived, adds what you have left, and splits the total again.
- **Your own split.** Share your salary by percentage, or set exact amounts such as ₹2,000 for savings. Needs gets the rest.
- **Day report.** From 10 pm, see how today's spending compares with yesterday, and what your savings gained.
- **Emergency fund.** Builds up to a target of 3 to 12 months of needs, then sends its share to savings.
- **Goals.** Splits your savings between them and shows what each needs a month.
- **Bills.** Every month, every 2 months or less often. Money for a bill is held back from your daily limit until you pay it.
- **Loans, both ways.** Who owes you and what you owe, with due dates, part payments and monthly payments.
- **Reminders.** Every 6 hours and quiet at night, unless you choose other times. They mention any bill, loan or salary that is due.
- **Light and dark mode.** Switch from the Today screen or Settings.
- **Guided tour.** Shows every page the first time you open the app, and again from Settings.
- **Forecast.** Warns you if the money will run out before payday.

## The maths

- Free money `S = needs + wants - payments due before payday`, days to payday `D` (today included), spent today `x`.
- Today's limit is `(S + x) / D`. Going over by `e` lowers each remaining day by `e / (D - 1)`.
- Salary day: `pool = salary + what is left`, split by percentage with the largest-remainder method, so no paisa is lost. With exact amounts, needs gets the pool minus those amounts.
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

To release a version, commit the new `Xpenz.apk` and push a tag such as `v1.6`. GitHub then publishes it under Releases and removes the older release. Signing needs `android/runway.keystore` and `android/keystore.properties`, which are not in this repository.

---

Developed by Aaron. © 2026 Aaron. All rights reserved.
