# দোকান খাতা · প্ল্যাটফর্ম (platform admin web app)

Small web app for the platform admin: create shops, choose each shop's menus, upload each shop's starting
data from Excel, and download the shop's **setup file** for the offline tester APK.
Read `AGENTS.md` and `docs/PLAN.md` first; the approved design is `docs/ui-reference.html`.

## Run
```
cp .env.example .env     # only the API address goes in .env
npm install
npm run dev              # http://localhost:5174  (also on the LAN)
npm test                 # unit and screen tests (Vitest, API mocked)
npm run build            # static files in dist/
```
The backend must be running (`backend/`, default `http://localhost:5500/api/v1`) and its `CORS_ORIGINS` in
`backend/.env` must list this app's address (e.g. `http://localhost:5174`); restart the backend after changing it.

Log in with the platform admin of the backend (`ADMIN_EMAIL` / `ADMIN_PASSWORD` in `backend/.env`).

## What it does (screens → backend)
| Screen | Backend |
|---|---|
| Login, session, log out | `POST /auth/platform-admin/login`, `/refresh`, `/logout` |
| Shop list (search, filters) | `GET /platform-admin/shops` |
| New shop (+ quick menu choice) | `POST /platform-admin/shops`, `PATCH .../:id/features` |
| Menus tab | `GET/PATCH /platform-admin/shops/:id/features` |
| Suspend / reactivate / reset owner PIN | `POST .../suspend`, `.../reactivate`, `.../owners/:staffId/reset-pin` |
| Data tab: Excel upload, last imports | `POST/GET /platform-admin/shops/:id/imports` |
| Setup file | `POST /platform-admin/shops/:id/setup-file` |

The app can call platform-admin endpoints only (`src/api.js` refuses any other path); it never uses a shop token.

## Notes
- One layout switches at 768px (sidebar and table above, top bar and cards below). Styles are copied from
  `docs/ui-reference.html` into `src/styles.css`.
- Excel templates and file reading are copied from the shop app (`src/importer.js`); the backend checks every row.
  Files over 1000 rows are sent in parts of 1000. "Update rows that already exist" is off by default (rows that
  exist are skipped).
- The setup file is saved as `<owner mobile>.json` (a `.setup` name is not accepted by WhatsApp; the shop app reads the content, not the name). It holds the owner's PIN hash and the device key: send it
  only to the owner. Every download uses up one device code of the shop.
- Shop address is not collected (the backend has no address on shop creation).
- Login tokens are kept in this browser's local storage so a reload keeps you logged in; the password is never stored.
