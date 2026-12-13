# Profile Curator

A Google Apps Script Web App built for **Triwin** to securely select a Google Drive folder containing candidate resumes and submit a Job Description (up to 50,000 characters).

## Features

- **Triwin Domain-Only Access**: Enforces server-side authentication (`Session.getActiveUser().getEmail()`) on both page load and every backend RPC call. Unauthorized or non-Triwin accounts are shown a clean access-restricted gate with a Google Account Switcher link.
- **Google Drive Folder Picker**: Built-in Drive folder browser modal with breadcrumb navigation, Drive-wide folder search, direct folder URL/ID paste support, and live resume file detection (PDF, DOC, DOCX, Google Docs, TXT).
- **Job Description Editor**: Spacious textarea supporting up to **50,000 characters** with real-time character/word counters, capacity progress indicator, paste-from-clipboard support, and automatic truncation alerts.
- **One-Command Deployment**: Automated `deploy.sh` script powered by `@google/clasp` that handles login, project creation, source push, and stable Web App deployments.

## Project Structure

```text
├── deploy.sh               # Automated clasp deployment script
├── package.json            # npm scripts & clasp devDependency
├── .claspignore            # Files excluded from Apps Script push
└── src/
    ├── appsscript.json     # Apps Script manifest & OAuth scopes
    ├── Config.gs           # Allowed domains & application limits
    ├── Auth.gs             # Domain authentication & RPC guard
    ├── DriveService.gs     # Drive folder browsing, search & file stats
    ├── Code.gs             # Web App entry point (doGet) & submission RPC
    ├── Index.html          # Main HTML template (Access Gate + Workspace + Modal)
    ├── Styles.html         # Professional UI styling
    └── Scripts.html        # Client-side state, picker & JD validation
```

## Configuration

Before deploying, verify the allowed domain in `src/Config.gs`:

```javascript
ALLOWED_DOMAINS: ['triwin.com'],
```

If your Google Workspace uses another domain (for example `triwin.in`), update `ALLOWED_DOMAINS` accordingly.

> **Workspace-Only Access Note**: `src/appsscript.json` uses `"executeAs": "USER_ACCESSING"` and `"access": "ANYONE"` so that non-Triwin users see the custom branded **Triwin Account Required** screen instead of a generic Google 403 error, while server-side guards in `src/Auth.gs` block all unauthorized access. If you prefer Google Workspace itself to block external users at the Google login layer, change `"access"` to `"DOMAIN"` in `src/appsscript.json`.

## Prerequisites

1. **Node.js 18+** installed locally.
2. Enable the **Google Apps Script API** once in your Google account settings:
   <https://script.google.com/home/usersettings>

## Deploy

Make the script executable (already done) and run:

```bash
./deploy.sh
```

Or via npm:

```bash
npm run deploy
```

### Deployment Options

- `./deploy.sh` — Pushes `src/` and creates or updates the saved Web App deployment (keeps the URL stable).
- `./deploy.sh --new` — Forces a brand-new Web App deployment URL.
- `./deploy.sh --description "Release v1.1"` — Attaches a custom version description.
- `./deploy.sh --open` — Opens the Apps Script project in the browser after deploying.
