# Platform admin app + offline tester APK — plan

Status: decided with the owner on 11/12/2026. Nothing built yet.
UI: `ui-reference.html` (approved: laptop + mobile).

## 1. Goal
The platform admin sets up each client's shop — menus and starting data — and the client gets an app that
shows **only his shop, his menus, his data**. Hosting comes later; early known testers start **before the
server is live**.

## 2. Decisions
| # | Decision |
|---|---|
| 1 | Platform admin app = **separate web app**, desktop first and **responsive for mobile**. |
| 2 | "Menu permission" = **shop feature switches** (backend `disabled_features`, plan 18). |
| 3 | Master data by **Excel upload** (মাল, বায়ার, সাপ্লায়ার) — same templates as the shop app's import. Categories and লাইন are created from the files. |
| 4 | Version 1 screens: login, shop list, new shop + owner, suspend / reactivate, reset owner PIN, menus, Excel upload, setup file. Shop settings and payment accounts: the owner sets them in his app. |
| 5 | **One shop app for all clients.** Each sees only his shop after login. |
| 6 | Two APK ways: **Capacitor APK now** (app code inside; updates need a new APK) and **TWA APK later** (when frontend + backend are hosted; updates automatic). |
| 7 | The Capacitor APK has the future server URL built in (e.g. `https://api.dokan-khata.com/api/v1`). Until the server is live, the app works **as if offline** ("pre-live"). |
| 8 | Each shop starts from a **setup file** made by the backend (platform admin: "সেটআপ ফাইল নামান"), sent with the APK on WhatsApp. |
| 9 | Setup file has the **owner only** (no staff). The owner adds staff after go-live. |
| 10 | One phone per shop until go-live. Data loss if the app is removed before go-live is accepted. |
| 11 | Actions that need internet today stay unavailable until go-live ("সার্ভার চালু হলে করা যাবে"). |
| 12 | At go-live the **same database** (from the admin's laptop) moves to the server — shops are never re-created. Every phone uploads its queue: **full history kept**. |
| 13 | The setup file acts like a first login: it carries a reserved **device code** and a **rights snapshot** so the server accepts the queued work at go-live. |
| 14 | The setup file carries the **owner's PIN hash** (exception to auth.md rule 36), used only until go-live, deleted from the phone after the first server login. |
| 15 | The owner keeps the PIN the admin set (no forced change). |
| 16 | Go-live connect: when the server answers, the app shows **"সার্ভার চালু হয়েছে — যুক্ত হোন"**; the owner enters his PIN once; then the queue uploads. |
| 17 | Date-mismatch flags on pre-live records are accepted. |
| 18 | The queue may be very long (weeks); the upload must be safe (order, retries, batches). |
| 19 | Admin app: Bangla + English in brackets; new-shop quick menu buttons (সব / শুধু মূল / মূল + অর্ডার); "সেটআপ বাকি" label until the setup file was downloaded once. |
| 20 | The APK signing key is kept by the owner (file + password) with two backups; never in a repository. |

## 3. User flow
**Phase 1 — set up (admin, on the laptop):** run backend + admin app → নতুন দোকান (shop, owner, PIN, quick menus)
→ মেনু tab (fine-tune) → ডেটা tab: Excel মাল / কাস্টমার / সাপ্লায়ার → সেটআপ ফাইল নামান → send APK + file on WhatsApp.

**Phase 2 — client uses the app (server not live):** install APK → "দোকান চালু করুন" → pick the `.setup` file →
summary → "চালু করুন" → login with owner phone + PIN → his shop, menus, data. Work is queued as if offline.

**Phase 3 — go-live:** move the laptop database to the server; `api.dokan-khata.com` answers → app shows
"সার্ভার চালু হয়েছে — যুক্ত হোন" → owner PIN → queue uploads in order → everything works, staff can be added.

## 4. Screens → API
| Screen | Uses | Status |
|---|---|---|
| Login | `POST /auth/platform-admin/login`, `/refresh`, `/logout` | exists |
| Shop list | `GET /platform-admin/shops` (+ setup flag) | exists (flag new) |
| New shop | `POST /platform-admin/shops` (+ features from the quick button) | exists |
| Menus | `GET/PATCH /platform-admin/shops/:id/features` | exists |
| Suspend / reactivate | `POST /platform-admin/shops/:id/suspend`, `/reactivate` | exists |
| Reset owner PIN | `POST /platform-admin/shops/:id/owners/:staffId/reset-pin` | exists |
| Excel upload | new: platform-admin import for a shop | **new** (backend plan 20) |
| Setup file | new: download setup file + download record | **new** (backend plan 20) |

## 5. Work split
- Backend: `backend/docs/module-plans/20-platform-setup-plan.md`
- Shop app: `frontend/dokan-pos/docs/SETUP_FILE_PLAN.md`
- This app: screens in `ui-reference.html`, API in section 4.

## 6. Still to decide (ask before building)
- Exact setup file format and what "summary" shows.
- Excel templates download inside the admin app (same files as the shop app?).
- Admin app stack confirmation and where it is hosted later.
