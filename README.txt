HSE Swary V15.0.0 — Approval Center UI Fix

Included files:
- index.html: approval center layout and pagination update
- sw.js: service-worker cache version bump to hse-v363

Deployment:
1. Back up the current index.html and sw.js.
2. Replace both files in the repository root with these files.
3. Commit and push to the branch used by GitHub Pages.
4. After deployment, hard-refresh the site. If the old view persists, close the installed PWA and reopen it after the service worker activates.

Changes:
- Wider approval-center panel on desktop and full-width layout on mobile.
- Approval cards use a responsive grid so titles and details have usable width.
- Arabic words wrap at word boundaries instead of breaking into narrow vertical fragments.
- Approval list initially shows 8 records and adds a clear “عرض المزيد من الاعتمادات” button for the remaining filtered records.
- Search and filter changes reset the visible batch to 8.

Note: This is a front-end presentation and pagination update. It does not change database records, approval permissions, or notification delivery rules.
