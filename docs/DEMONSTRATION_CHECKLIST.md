# TrustShare – Milestone 1 Demonstration Checklist
**Infosys Springboard Internship Program**  
**Student:** Cibi K  
**Branch:** `Cibi-K`  
**Date of Evaluation:** Tomorrow

---

## 1. Quick Launch Summary

| Component | Directory | Command | Port / URL |
|---|---|---|---|
| **Backend API** | `trustshare/backend` | `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload` | `http://127.0.0.1:8000` |
| **API Documentation** | Browser | Visit Swagger UI | `http://127.0.0.1:8000/docs` |
| **Frontend Web App** | `trustshare/frontend` | `npm run dev` | `http://localhost:5173` |

---

## 2. Working Demonstration Credentials

The application automatically seeds three working accounts on startup. You can either type these credentials or click the **one-click quick-fill buttons** directly on the Login page:

| Role Tier | Email | Password | Allowed Capabilities |
|---|---|---|---|
| **Standard User** | `intern@trustshare.io` | `UserPassword123!` | Upload, download, create folders, share links, delete owned files |
| **Administrator** | `admin@trustshare.io` | `AdminPassword123!` | Full governance, list all users (`/api/v1/auth/users`), system audits |
| **Guest Auditor** | `guest@trustshare.io` | `GuestPassword123!` | Read-only inspection, download files, view details (Upload & Delete blocked) |

---

## 3. Step-by-Step Demonstration Walkthrough for Your Mentor

Follow this 8-step sequence during your evaluation:

### Step 1: Open the Application
- Open Chrome or your browser to `http://localhost:5173`.
- Point out the **TrustShare brand styling**: Clean white background canvas, Dark Green (`#166534`), Primary Green (`#15803D`), Light Green (`#DCFCE7`), with responsive layout and clear typography.

### Step 2: Login as Standard User
- On the Login screen, click the **"Standard User"** chip (or type `intern@trustshare.io` / `UserPassword123!`).
- Click **"Sign In to Vault"**.
- Explain: *"Passwords are never stored in plaintext. They are salted and hashed using 12-round Bcrypt. On login, the backend issues an HS256 JWT access token attached to every outbound request."*

### Step 3: Explore the Main Dashboard
- Point out:
  1. **Storage Usage Gauge**: Visual progress bar showing used bytes against the 1 GB quota.
  2. **Data Infrastructure Status**: Indicators showing relational database active, with MongoDB and Redis service awareness.
  3. **File Category Cards**: Documents, Images, Media, Archives, Code. Click any card to filter files.
  4. **Recent Security Audit Trail**: Live log showing your recent login event.

### Step 4: Folder Creation & Organization
- Click **"New Folder"** in the top navigation bar.
- Enter name: `Internship Reports`, choose an accent color (e.g., Forest Green), and click **Create Folder**.
- Navigate to the folder to show breadcrumb hierarchy: `Vault Root > Internship Reports`.

### Step 5: File Upload & Cryptographic SHA-256 Checksum
- Click **"Upload File"**.
- Drag and drop or browse to select a file (PDF, TXT, DOCX, PNG, ZIP, etc.).
- Select destination folder: `Internship Reports`.
- Click **"Upload to Vault"**. Show the streaming upload progress.
- Click the file's **Info icon** to open the **File Information Drawer**:
  - Show the **64-character SHA-256 cryptographic digest**.
  - Explain: *"Every file has a streaming SHA-256 hash computed during ingestion. This guarantees tamper detection and data integrity."*

### Step 6: Duplicate Filename Handling
- Upload the exact same file to the same folder again.
- Show that TrustShare automatically resolves the conflict by renaming it to `filename (1).ext` while maintaining a distinct physical UUID disk storage file.

### Step 7: Secure Expiring Link Sharing
- Click the **Share icon** next to the uploaded file.
- Choose permission (`Viewer`) and expiration (e.g., `72 Hours`).
- Click **"Generate Expiring Link"**.
- Click **"Copy"** and paste the link into a new incognito/private tab to show public download verification without needing login credentials.

### Step 8: User Role Restrictions (RBAC) & Logout
- Click your profile icon at the top right and click **"Log out of TrustShare"**.
- On the login screen, click the **"Guest Auditor"** chip (`guest@trustshare.io` / `GuestPassword123!`) and log in.
- Attempt to upload or delete a file: explain that the backend RBAC guard (`require_not_guest`) blocks write operations for Guest users.

### Step 9 (Bonus): Automated Test Suite
- In your backend terminal, run:
  ```bash
  python -u test_e2e.py
  ```
- Show all **16/16 comprehensive verification checks** passing in real time.

---

## 4. Word Documentation Files for Submission

Three formal Microsoft Word (`.docx`) documents have been generated and saved in `docs/word_documents/`:

1. `TrustShare_Project_Objectives_and_Secure_Collaboration_Workflows.docx`
2. `TrustShare_System_Architecture_and_Database_Schema.docx`
3. `TrustShare_UI_Wireframes_and_Workflow_Planning.docx`
