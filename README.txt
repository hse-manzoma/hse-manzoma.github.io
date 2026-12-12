HSE Swary V15.1.4

GitHub Pages deployment:
1) Back up the existing index.html and sw.js.
2) Replace the repository-root index.html with this package's index.html.
3) Replace the repository-root sw.js with this package's sw.js.
4) Commit and wait for GitHub Pages deployment.
5) Reopen the app and hard refresh (Ctrl+Shift+R).

Only these two files are replaced. Keep supa.js, forms, JSON files, icons, manifest, and other project assets.

Changes:
- Inspection company-form viewer now has a top action button "اعتمد الفحص" when the current user is the authorized approver.
- Opening an equipment inspection linked to a company inspection record opens the company form viewer directly instead of the separate summary approval list.
- Quick inspection preview also shows the top approval action when the user is authorized.
