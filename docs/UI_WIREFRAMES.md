# TrustShare – UI Wireframes & Layout Planning
**Infosys Springboard Internship Program**  
**Design System:** Enterprise SaaS Design Language  
**Target Theme:** Clean White Canvas (`#FFFFFF`) with Dark Green (`#166534`), Primary Green (`#15803D`), and Light Green (`#DCFCE7`).

---

## 1. UI/UX Design Tokens & System Guidelines

* **Canvas:** High-contrast pure white (`#FFFFFF`) with ultra-subtle slate canvas backgrounds (`#F8FAFC`).
* **Palette:**
  * Dark Green: `#166534` (Headers, brand badges, high-contrast active tabs).
  * Primary Green: `#15803D` (Interactive CTA buttons, progress gauges, active highlights).
  * Light Green: `#DCFCE7` (Status pills, tag badges, card accent highlights).
* **Typography:** Inter sans-serif (400 Regular, 500 Medium, 600 Semibold, 700 Bold).
* **Elevation & Borders:** 1px fine borders (`border-slate-200/80`), `rounded-2xl` for primary cards, `rounded-xl` for interactive elements.
* **Accessibility:** WCAG AA compliant contrast ratios, visible focus outlines (`focus:ring-2 focus:ring-[#DCFCE7]`), explicit labels, and screen-reader accessible forms.

---

## 2. Screen 1: Login Interface (`/login`)

```
+-----------------------------------------------------------------------+
|  [Lock Icon] TrustShare Secure Vault           [Infosys Springboard]  |
+-----------------------------------------------------------------------+
|                                                                       |
|                     +---------------------------+                     |
|                     |     [TrustShare Logo]     |                     |
|                     |   Welcome to TrustShare   |                     |
|                     |   Sign in to your vault   |                     |
|                     |                           |                     |
|                     |  WORK EMAIL ADDRESS       |                     |
|                     |  [ name@company.com     ] |                     |
|                     |                           |                     |
|                     |  PASSWORD                 |                     |
|                     |  [ ••••••••••••         ] |                     |
|                     |                           |                     |
|                     |  [X] Remember device      |                     |
|                     |  Forgot password?         |                     |
|                     |                           |                     |
|                     |  [  Sign In to Vault   ]  |                     |
|                     |   (Primary Green #15803D) |                     |
|                     | ------------------------- |                     |
|                     |  New to TrustShare?       |                     |
|                     |  Create an account ->     |                     |
|                     +---------------------------+                     |
|                                                                       |
+-----------------------------------------------------------------------+
```

---

## 3. Screen 2: Registration Interface (`/register`)

```
+-----------------------------------------------------------------------+
|                     +---------------------------+                     |
|                     |     [TrustShare Logo]     |                     |
|                     | Create TrustShare Account |                     |
|                     |                           |                     |
|                     |  FULL NAME                |                     |
|                     |  [ Alex Morgan          ] |                     |
|                     |  WORK EMAIL ADDRESS       |                     |
|                     |  [ name@company.com     ] |                     |
|                     |  MASTER PASSWORD          |                     |
|                     |  [ ••••••••••••         ] |                     |
|                     |  CONFIRM PASSWORD         |                     |
|                     |  [ ••••••••••••         ] |                     |
|                     |                           |                     |
|                     |  ACCOUNT ROLE TIER        |                     |
|                     |  [ User ] [ Admin ] [Guest]                     |
|                     |                           |                     |
|                     |  [ Complete Registration ]|                     |
|                     | ------------------------- |                     |
|                     |  Already registered?      |                     |
|                     |  <- Sign in instead       |                     |
|                     +---------------------------+                     |
+-----------------------------------------------------------------------+
```

---

## 4. Screen 3: Main Dashboard Overview (`/dashboard`)

```
+---------------------------------------------------------------------------------------------------+
| [Sidebar]          | [Search files, tags, hashes...]   [+ Folder] [+ Upload File] [User Avatar v] |
|--------------------+------------------------------------------------------------------------------|
| [TrustShare Logo]  | +--------------------------------------------------------------------------+ |
|                    | | [Sparkles] Milestone 1 Active Prototype                                  | |
| Workspace:         | | Welcome back, Alex Morgan                                                | |
| [*] Dashboard      | | Encrypted vault operational. Files verified with SHA-256 integrity.     | |
| [ ] All Files      | | Data Infrastructure: [SQL Connected] [MongoDB Ready] [Redis Ready]       | |
| [ ] Starred Files  | +--------------------------------------------------------------------------+ |
| [ ] Trash Bin      |                                                                              |
|                    | [Total Files: 12]  [Storage: 14.5 MB / 1 GB] [Bcrypt+JWT Active] [Modular S3]  |
| Capacity:          |                                                                              |
| [====       ] 1.4% | FILE CATEGORIES:                                                             |
| 14.5 MB of 1 GB    | [ Documents (5) ] [ Images (3) ] [ Media (1) ] [ Archives (2) ] [ Code (1) ] |
|                    |                                                                              |
|                    | RECENT FILES TABLE (2 Cols)             | SECURITY AUDIT TRAIL (1 Col)       |
|                    | [Star] Name   Size   Uploaded   Actions | [Upload] q3_report.pdf (10:15 AM)  |
|                    | [*] q3_report.pdf 1.2MB Today   [D][S][X]| [Login] User authenticated (09:30) |
|                    | [ ] arch.zip      8.4MB Yesterday [D][S][X]| [Share] Created token (Yesterday)  |
+---------------------------------------------------------------------------------------------------+
```

---

## 5. Screen 4 & 5: File Upload & Folder Management Modal

```
+---------------------------------------------------+
| Upload File to Vault                          [X] |
+---------------------------------------------------+
|                                                   |
|   + - - - - - - - - - - - - - - - - - - - - - +   |
|   |             [UploadCloud Icon]            |   |
|   |   Drag and drop your file here, or browse |   |
|   |   Supports all formats up to 50 MB        |   |
|   + - - - - - - - - - - - - - - - - - - - - - +   |
|                                                   |
|   DESTINATION FOLDER:                             |
|   [ Root / Vault Directory                   v ]  |
|                                                   |
|   Streaming & computing SHA-256 hash... 100%      |
|   [=========================================]     |
|                                                   |
|                     [ Cancel ]  [ Upload to Vault]|
+---------------------------------------------------+
```

---

## 6. Screen 6 & 7: File Details Drawer & Share Modal

```
+------------------------------------------------------+
| File Information & Integrity                     [X] |
+------------------------------------------------------+
| ASSET NAME:                                          |
| q3_financial_report.pdf                              |
| [application/pdf]                                    |
|                                                      |
| [ShieldCheck] SHA-256 Cryptographic Checksum         |
| +--------------------------------------------------+ |
| | e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b9... | |
| +--------------------------------------------------+ |
| [Copy Checksum Button]                               |
| Guarantees file integrity and detects tampering.     |
|                                                      |
| STORAGE ATTRIBUTES:                                  |
| Size: 1,048,576 bytes (1.00 MB)                      |
| Status: Encrypted / Healthy on Local Disk Volume     |
| Uploaded: Nov 30, 2026, 10:15 AM                     |
|                                                      |
| [ Download Binary ]           [ Generate Share Link] |
| ---------------------------------------------------- |
| [ Move to Trash Bin ]                                |
+------------------------------------------------------+
```
