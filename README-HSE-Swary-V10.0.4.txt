HSE Swary V10.0.4 — Smart Approvals activation

Files:
- index.html: application UI and approval-center filtering
- sw.js: service worker cache version bump (hse-v362)

Activated in this build:
1. Pending / approved / all tabs remain interactive and recalculate counts.
2. Scope tabs: all categories, forms & records, equipment inspections.
3. Working record-type filter: incidents, inspection, training, observations/violations, permits, equipment, other.
4. Search across form/equipment title, employee/inspector, date, place/description, approval type and approver name.
5. Approved rows display the approving person's name when stored or resolvable from the profile.
6. Equipment queue's "عرض الكل" opens the approval center pre-filtered to equipment inspections.
7. Responsive list/card layout for desktop and mobile.

Install:
- Back up the current index.html and sw.js.
- Replace both files in the repository root.
- Commit to the deployed branch and wait for deployment.
- Reload the app and clear/update the service-worker cache if needed.

Validation:
- Inline JavaScript blocks passed Node syntax checks.
- Service worker passed Node syntax check.
- Live Supabase approval workflows and multi-user concurrency were not tested.
- Existing backend permission rules remain authoritative. This build does not alter database schema or claim atomic duplicate-approval protection across multiple users.
