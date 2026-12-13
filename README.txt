HSE Swary Safety System — V15.1.9

Release notes:
- Fix quick equipment inspection preview: resolve the official company form from the equipment/form metadata instead of passing the storage category (tower/machine) as a form key.
- Show a clear user message when an inspection record or form cannot be found/opened; catch and report preview failures instead of silently returning.
- Normalize inspection/equipment IDs when opening records to avoid string/number ID mismatches.
- Admin inspection approval is no longer blocked by the general canWrite flag; self-approval remains blocked.
- Approval center now shows equipment-specific pending/total counts and explains when global pending records belong to other categories.
- Generic quick-inspection fallback prints the equipment's stored general checklist when no exact company form is linked.
- Service-worker cache key incremented to hse-v373 so clients fetch the new index.

Deployment:
1. Back up the current GitHub Pages files and Supabase data.
2. Replace index.html and sw.js with the files in this package.
3. Keep all existing forms/, image assets, supa.js, and other project files unchanged.
4. Hard refresh / reinstall the PWA if the old cached version remains.
5. Test with an admin account and a delegated reviewer before using on live records.

Important: Opening and display paths were syntax-checked. Live database permission and record-specific testing still needs to be done in the connected Supabase project.
