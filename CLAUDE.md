# Fixed rules for this site (set by the developer, 24 Dec 2026)

These hold for every session and every page.

1. **Every table of records has a serial number 1, 2, 3** on the reading side (the right in Arabic), so its length shows at once.
2. **Every table has filters**, with several choices that fit each column: a date column offers periods (last 24 hours, 3, 7, 30 days, older…), not only
   "newest" or "most". Sorting comes besides the filters, never instead of them. Show how many rows are shown, and a button to clear.
3. `assets/tables.js` gives both to any table with a heading row on the dashboards and account pages: write a `<thead>` and nothing else.
   A new dashboard page is added to the path list in `assets/sitenav.js` (tests/tables.test.cjs checks it). A table with filters of its own takes class `own-f`.
4. Every new role gets its permissions in `exam/role-perms.js` (tests/role-perms.test.cjs checks it).
5. Labels are official and explicit Arabic terms, with English beside them.
6. Run `python3 scripts/build_pages.py` before every commit; `firestore.exam.rules` and `firestore.exam.deploy.rules` stay identical.
7. **Choose, don't type.** A field whose answers are known (university, college, department, specialisation, course, year, title…) is a search list:
   `data-combo="<list>"` with `assets/combo.js` and `exam/profile-lists.js`. The first letter shows the suggestions, and «غير ذلك» is always the last line, to write the
   full name. Fill in what the account already has. A role request has its own page, `exam/role-request.html`, apart from the exams.
