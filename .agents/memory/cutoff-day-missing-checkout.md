---
name: Cutoff-day missing checkout
description: Payroll handling for workers with a cutoff-day check-in but no checkout.
---

Workers may have only a check-in on the final day of a weekly or monthly payroll period, so the imported total can omit that day's hours. The user wants to enter that duration manually and add it to the imported hours.

The user does not want to enter a date for the manual hours; a nonzero manual duration represents one missing workday. When a workbook contains several workers, they want to view and calculate one worker at a time to keep the screen compact.

The user prefers the manual duration in one `HH:MM` field (for example, `02:30`), readable totals in hours and minutes, and Western digits (`0–9`) throughout the interface. Keep decimal-hour conversion internal to payroll calculations.

**Why:** Some workers do not record an exit punch on the last day of the pay period; the user wants clear minute totals, English numerals, and fewer fields with no horizontal scrolling.

**How to apply:** Keep imported hours and manually added hours visible as separate amounts. Count the manually added missing day without asking for its date; use any detected incomplete-punch date internally to avoid double-counting. For multi-worker workbooks, let the user select one worker at a time and preserve the rest for later selection. Never assume a shift length or silently invent missing hours.
