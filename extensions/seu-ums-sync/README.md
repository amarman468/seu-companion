# SEU Companion — UMS 1-Click Sync Extension (Manifest V3)

Zero-password academic sync from `https://ums.seu.edu.bd` into `https://seu-companion.vercel.app`.

## Privacy & Security Guarantees
- **Never handles your UMS password or cookies:** Extraction refuses automatically on any page containing a visible password input.
- **Strictly on-demand:** No script runs automatically on `ums.seu.edu.bd`. Data is only read when you click **Capture Current UMS Page** inside the popup.
- **Preview before sending:** Inspect exact record counts and the full JSON payload before clicking **Sync Selected to SEU Companion**.
- **Short-lived single-use sync token:** Paired tokens live only in temporary browser session memory (`chrome.storage.session`), expire after 10 minutes, and are deleted immediately after syncing.

## Install (Chrome / Edge / Brave)
1. Open `chrome://extensions` (or `edge://extensions`).
2. Toggle **Developer mode** ON.
3. Click **Load unpacked** and select this extracted folder.
4. Open `https://seu-companion.vercel.app/dashboard/ums-sync` and click **Connect Extension**.
