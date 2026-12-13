# AGENTS.md — Dokan Khata platform admin app (read this first)

## What this is
A small **web app for the platform admin** (you and your team) of দোকান খাতা: set up shops, choose each
shop's menus (feature switches), upload each shop's starting data from Excel, and download the shop's
**setup file** for the offline tester APK. Not part of the shop app; never shipped in the clients' APK.

Sibling projects: `../backend` (NestJS API, already has most endpoints) and `../frontend/dokan-pos` (shop app).

## Read in this order
1. This file
2. `docs/PLAN.md` — decisions, user flow, screens, which API each screen uses
3. `docs/ui-reference.html` — **the approved design**. Open it in a browser; match it (laptop + mobile).

## Working rules from the owner (MUST follow)
1. Never decide anything yourself. Unclear / conflicting / a choice needed → ask first: one question at a time,
   short real example, 2–3 options + your recommendation. Wait.
2. Before writing files, restate your understanding and show a plan; start only after "confirm".
3. Step by step; let the owner review each part.
4. Short answers. English chat, Bangla UI terms.
5. Simple over clever. Do not redesign the approved UI reference.
6. Admit mistakes plainly; never hide an edge case.
7. A message starting "Note: no update/edit" = read-only. Answer only.
8. If the UI reference, PLAN.md and the backend disagree, stop and ask.

## Stack (to confirm with the owner before scaffolding)
Proposed: React + Vite (same as the shop app), plain CSS, responsive (one layout switch at 768px).
Talks only to the backend's platform-admin endpoints with a platform admin token. No shop endpoints.

## Language
Bangla labels with English in brackets, e.g. "ডেলিভারি (Delivery)". Longer explanations as ⓘ hover/tap hints.
Menu names must match the shop app's words exactly.
