# HSE Swary — V16 Integration Review

Review date: 2026-12-13
Repository: hse-manzoma/hse-manzoma.github.io
Review branch: integration/v16-review
Production branch: main

## Decision

Do not deploy the supplied HSE-Swary-V16.0.0-GitHub-Ready.zip over the current site.
The archive is not a complete replacement for the current repository and the candidate application files have not been shown to be a newer, safer release.

## Verified file comparison

Git blob SHA comparison against the current main branch:

| File | V16 archive blob | Current main blob | Result |
|---|---|---|---|
| index.html | ae16014df59d884b74e05bcd2f7fea659a73a2e6 | 2f28ca3f98e07593a6dc796667d266f092c8eb85 | Different |
| sw.js | 273cb0cebf0d080a103e612e59e51d40638194fa | df9548a939aaa9111e70405c7efd9ef9e01b4841 | Different |
| supa.js | 4eb5b02e315aafff306e37f43a5d573ae920ec27 | 4eb5b02e315aafff306e37f43a5d573ae920ec27 | Identical |
| forms.json | 3213626fa59459bbb98992e03697c62ea3f75637 | 3213626fa59459bbb98992e03697c62ea3f75637 | Identical |
| forms2.json | 277ba91f8ad71354c1e6bd0f654637dcc50d1d21 | 277ba91f8ad71354c1e6bd0f654637dcc50d1d21 | Identical |
| forms-index.json | 37dee72109228cc9f4b26642bf2c03362dc80f3f | 37dee72109228cc9f4b26642bf2c03362dc80f3f | Identical |
| manifest.json | 23b39589fd37c8b38ead1e9d40843b4c28a6e627 | 23b39589fd37c8b38ead1e9d40843b4c28a6e627 | Identical |

## Repository content that must be preserved

The current repository contains additional root-level and nested content not present in the V16 archive, including:
- Documents/
- form-specs/
- forms/
- supabase/ (including Edge Function source and SQL migration/configuration files)
- hse_database_schema.sql
- hse_mission_system.js
- hse_system_advanced.js
- mission-related HTML files
- incident import/data files and supporting documentation

## Archive checks

- ZIP integrity check passed.
- JSON syntax checks passed for forms.json, forms2.json, forms-index.json, and manifest.json.
- 15 inline JavaScript blocks extracted from the candidate index.html passed Node syntax checks.
- These checks validate archive integrity and syntax only; they do not prove correct runtime behavior or Supabase compatibility.

## Safe next steps

1. Keep main unchanged while reviewing.
2. Compare the actual behavioral changes in candidate index.html and sw.js against current main.
3. Port only verified fixes into the current main-based branch.
4. Preserve the existing forms, Supabase functions, SQL, assets, and documentation.
5. Test login/session persistence, permissions, approvals, work permits, uploads, notifications, and service-worker cache behavior.
6. Merge only after the staging tests pass.

No production files were replaced by this review.


## Follow-up analysis and isolated fix

The candidate V16 service worker and current main service worker share the same core network-first strategy and the same 8.9.227 incomplete-HTML cache guard. The candidate's cache identifier was not adopted because its cache cleanup would otherwise remove the current site's cache during activation without any need to replace the application shell.

Verified omission in the current service worker:
- The application code references forms2.json, but the current service worker shell did not precache it.
- The current service worker's special cached-image route did not include the forms/ inspection-image directory.

Fix applied on this review branch only:
- Cache version advanced from hse-v374 to hse-v375.
- Added forms2.json to the install shell cache.
- Added forms/<filename>.jpg and forms/<filename>.png to the form/image cache-first-with-background-refresh route.

Not changed:
- index.html was not replaced.
- supa.js and form JSON data were not modified.
- Supabase database, RLS, Edge Functions, and live main branch were not modified.

Validation status:
- The committed service worker content was fetched back from GitHub and manually inspected; all three intended edits are present.
- Full browser/PWA offline testing and live Supabase workflow testing remain outstanding.
