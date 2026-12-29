# On-demand Notion source

GitHub Pages cannot directly access a private Notion integration without exposing its credentials. This optional Google Apps Script web app provides a filtered, read-only feed using the owner's account. No scheduler is required. It queries the Notion 일지 database on each request and only refetches bodies whose edit timestamps changed. Its JSON contains only completed timed repair records, not whole diary pages or Notion IDs.

1. Create a dedicated **read-content-only** Notion integration. Connect it only to the 일지 database.
2. Create a Google Apps Script project under the owner's account and copy `Code.gs`. Set Script Properties `NOTION_READ_TOKEN` and `NOTION_DATA_SOURCE_ID` (the source ID from Notion, not the database ID). Do not put credentials in the source, GitHub, or browser.
3. Deploy a web app executing as the owner. If selecting anyone access, only the same public maintenance-history fields are returned. Confirm this scope is intended. Copy the `/exec` URL.
4. Test anonymous browser JSON, verify CORS and source count against the existing seven records, and confirm no unrelated fields are present. Only then apply `sync/frontend.patch` to the v1.4 frontend, replace the null URL in `data/notion-live-config.json` with the verified HTTPS deployment URL, run `node tests/notion-faults.test.cjs` and commit both. Leave the GitHub history snapshot as fallback.

The web app checks on page entry, manual refresh and returning to the page, without periodic Notion polling. If the live source isn't configured or fails, the site displays its last known saved records and a clear status.
