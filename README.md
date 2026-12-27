# Innora Rent Watch

A simple website that tracks monthly money in and money out, and warns in plain language when there isn't enough left to pay the office rent.

## What it does

- Record **money in** (sales, services) and **money out** (salaries, software, marketing) for each month.
- For every month it works out what's left before rent and compares it with the monthly rent ($833K, or $10M a year, by default).
- Each month gets one of three verdicts, explained in a plain sentence:
  - 🟢 **Covered**: rent is paid with plenty to spare.
  - 🟡 **Covered, barely**: what's left is under your comfort level (1.5 × rent by default).
  - 🔴 **Can't cover rent**: shows the shortfall and how many months your savings could cover it.
- A "Looking ahead" line estimates next month from the last 3 months.
- A chart shows each month against the rent line.

## How to use it

Open `index.html` in any browser. There's nothing to install and no account needed.

On the first visit the site loads six months of **example numbers** (tagged "example"). Use **Remove example data** when you're ready to enter real figures.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page layout |
| `style.css` | Styling (light and dark mode, works on phones) |
| `script.js` | Rent check, plain-language warnings, chart, saving |

## Where data is saved

Entries are saved in the visitor's own browser (localStorage). They stay on that computer and browser only, and clearing browser data removes them. Each visitor has their own separate copy.
