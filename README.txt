HSE Swary V16.0.0 — GitHub Pages Release
Build: 2026-12-13

This is a full deploy package, not a three-file patch. Upload/replace the repository root with the contents of this ZIP. Keep the existing Supabase project and its data unchanged.

Main fixes:
- APP_VER is now 16.0.0 and APP_BUILD is 2026-12-13; the in-app header and version card read this value.
- Service-worker cache key changed to hse-v16-0-0 to force an update cycle.
- Includes the complete forms/ official image set referenced by INSP_SPECS, including all 66 equipment-specific company templates.
- Service worker now recognizes and caches /forms/*.jpg and forms2.json.
- Inspection viewers no longer silently replace a missing official company template with a generic layout. They show a clear error instead.
- Approval refresh keeps the viewer open and refreshes only with the official template.

Important:
- This package does not change Supabase schema, credentials, or existing records.
- Do not upload only index.html and sw.js; the forms/ folder is required for the official company inspection layouts.
- After deployment, open the site and use “تحديث وتنضيف الكاش” or close/reopen the PWA.
