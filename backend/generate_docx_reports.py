import os
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

DOCS_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "docs", "word_documents")
)
os.makedirs(DOCS_DIR, exist_ok=True)

# Colors
DARK_GREEN = RGBColor(0x16, 0x65, 0x34)   # #166534
PRIMARY_GREEN = RGBColor(0x15, 0x80, 0x3D)# #15803D
SLATE_GRAY = RGBColor(0x47, 0x55, 0x69)   # #475569
LIGHT_GREEN_BG = "DCFCE7"
HEADER_BG = "15803D"
ZEBRA_BG = "F8FAFC"

def set_cell_background(cell, hex_color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    tcPr.append(shd)

def set_cell_margins(cell, top=100, bottom=100, left=150, right=150):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'<w:top w:w="{top}" w:type="dxa"/>'
        f'<w:bottom w:w="{bottom}" w:type="dxa"/>'
        f'<w:left w:w="{left}" w:type="dxa"/>'
        f'<w:right w:w="{right}" w:type="dxa"/>'
        f'</w:tcMar>'
    )
    tcPr.append(tcMar)

def style_document(doc):
    for section in doc.sections:
        section.top_margin = Inches(0.8)
        section.bottom_margin = Inches(0.8)
        section.left_margin = Inches(0.8)
        section.right_margin = Inches(0.8)
        
    style_normal = doc.styles['Normal']
    style_normal.font.name = 'Calibri'
    style_normal.font.size = Pt(11)
    style_normal.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)
    style_normal.paragraph_format.line_spacing = 1.15
    style_normal.paragraph_format.space_after = Pt(4)

def add_header_banner(doc, title, subtitle):
    title_p = doc.add_paragraph()
    title_p.paragraph_format.space_before = Pt(0)
    title_p.paragraph_format.space_after = Pt(2)
    run_title = title_p.add_run(title)
    run_title.font.name = 'Arial'
    run_title.font.size = Pt(22)
    run_title.font.bold = True
    run_title.font.color.rgb = DARK_GREEN

    sub_p = doc.add_paragraph()
    sub_p.paragraph_format.space_after = Pt(14)
    run_sub = sub_p.add_run(subtitle)
    run_sub.font.name = 'Arial'
    run_sub.font.size = Pt(12)
    run_sub.font.bold = True
    run_sub.font.color.rgb = PRIMARY_GREEN

    # Metadata Callout Box
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = Inches(6.9)
    cell = table.cell(0, 0)
    set_cell_background(cell, LIGHT_GREEN_BG)
    set_cell_margins(cell, top=120, bottom=120, left=180, right=180)
    
    meta_p = cell.paragraphs[0]
    meta_p.paragraph_format.space_after = Pt(0)
    meta_r = meta_p.add_run(
        "Project: TrustShare – Secure File-Sharing System  |  Program: Infosys Springboard Internship Program\n"
        "Candidate: Cibi K  |  Branch: Cibi-K  |  Milestone: Milestone 1 Technical Deliverable  |  Date: November 2026"
    )
    meta_r.font.name = 'Calibri'
    meta_r.font.size = Pt(9.5)
    meta_r.font.bold = True
    meta_r.font.color.rgb = DARK_GREEN

    doc.add_paragraph().paragraph_format.space_after = Pt(8)

def add_heading_1(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(16)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text)
    r.font.name = 'Arial'
    r.font.size = Pt(15)
    r.font.bold = True
    r.font.color.rgb = DARK_GREEN
    return p

def add_heading_2(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text)
    r.font.name = 'Arial'
    r.font.size = Pt(12.5)
    r.font.bold = True
    r.font.color.rgb = PRIMARY_GREEN
    return p

def add_callout(doc, text, bold_prefix=""):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = Inches(6.9)
    cell = table.cell(0, 0)
    set_cell_background(cell, "F1F5F9")
    set_cell_margins(cell, top=100, bottom=100, left=150, right=150)
    
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    if bold_prefix:
        rb = p.add_run(bold_prefix + " ")
        rb.font.bold = True
        rb.font.color.rgb = DARK_GREEN
    rt = p.add_run(text)
    rt.font.size = Pt(10)
    doc.add_paragraph().paragraph_format.space_after = Pt(4)

def format_styled_table(table, col_widths, headers, rows):
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False

    # Header Row
    hdr_cells = table.rows[0].cells
    for i, header_text in enumerate(headers):
        hdr_cells[i].width = Inches(col_widths[i])
        set_cell_background(hdr_cells[i], HEADER_BG)
        set_cell_margins(hdr_cells[i], top=100, bottom=100, left=120, right=120)
        p = hdr_cells[i].paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        run = p.add_run(header_text)
        run.font.bold = True
        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        run.font.size = Pt(9.5)

    # Data Rows
    for r_idx, row_data in enumerate(rows):
        row_cells = table.add_row().cells
        bg = ZEBRA_BG if r_idx % 2 == 1 else "FFFFFF"
        for c_idx, cell_value in enumerate(row_data):
            row_cells[c_idx].width = Inches(col_widths[c_idx])
            set_cell_background(row_cells[c_idx], bg)
            set_cell_margins(row_cells[c_idx], top=80, bottom=80, left=120, right=120)
            p = row_cells[c_idx].paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            run = p.add_run(str(cell_value))
            run.font.size = Pt(9.5)


# ==============================================================================
# DOCUMENT 1: Project Objectives and Secure Collaboration Workflows
# ==============================================================================
def generate_doc1():
    doc = docx.Document()
    style_document(doc)
    add_header_banner(
        doc,
        "TrustShare – Project Objectives & Secure Collaboration Workflows",
        "Milestone 1 Official Specification – Infosys Springboard Internship"
    )

    add_heading_1(doc, "1. Executive Summary & Problem Context")
    doc.add_paragraph(
        "Modern digital enterprises rely on daily data exchange among employees, contractors, and external clients. "
        "However, legacy file-sharing platforms and unmanaged cloud storage introduce severe vulnerabilities, including "
        "accidental data exposure, unauthorized file tampering, lack of cryptographic integrity validation, and fragmented auditability. "
        "The TrustShare project addresses these challenges by developing a professional, zero-trust digital collaboration platform "
        "engineered with end-to-end access governance, verifiable data integrity, and strict Role-Based Access Control (RBAC)."
    )

    add_heading_1(doc, "2. Milestone 1 Core Project Objectives")
    objectives_data = [
        ("Objective 1: Identity & Access Management", "Implement salted Bcrypt password hashing (12 rounds) and stateless HS256 JSON Web Tokens (JWT) with 24-hour expiration for secure session hydration."),
        ("Objective 2: Granular Role-Based Access Control (RBAC)", "Enforce strict boundaries across three designated user tiers: Administrator (system governance), Standard User (asset creation and sharing), and Guest Auditor (read-only inspection)."),
        ("Objective 3: Cryptographic File Integrity", "Calculate streaming SHA-256 hexadecimal digests during file upload to guarantee tamper-proof integrity verification without buffering large files in memory."),
        ("Objective 4: Modular Storage Architecture", "Implement an extensible StorageProvider abstraction. Milestone 1 utilizes LocalStorageProvider with UUID-based collision-free disk mapping, architecturally ready for AWS S3 and Azure Blob integration."),
        ("Objective 5: Hierarchical Asset Management", "Enable authenticated users to organize digital assets into customizable folder structures, complete with automated duplicate filename conflict resolution."),
        ("Objective 6: Time-Bounded Expiring Sharing", "Provide secure shareable links with cryptographic tokens and configurable expiration (24 hours to 30 days) and granular access permissions (viewer vs. editor)."),
        ("Objective 7: Multi-Database Telemetry & Auditing", "Implement dual-tier auditing combining relational ACID transaction logs (PostgreSQL/SQLite) with structured high-throughput document logging (MongoDB) and in-memory session caching (Redis).")
    ]
    t_obj = doc.add_table(rows=1, cols=2)
    format_styled_table(t_obj, [2.3, 4.6], ["Milestone 1 Objective", "Technical Scope & Implementation"], objectives_data)
    doc.add_paragraph().paragraph_format.space_after = Pt(4)

    add_heading_1(doc, "3. Secure Collaboration Workflows")

    add_heading_2(doc, "3.1 User Registration & Authentication Workflow")
    doc.add_paragraph(
        "The identity workflow establishes zero-trust user validation. Passwords never enter the database in plaintext. "
        "Upon registration, the backend validates complexity, applies 12-round salted Bcrypt hashing, records a relational audit log, "
        "and publishes an asynchronous telemetry event to MongoDB. During login, successful credential verification generates a signed "
        "HS256 JWT bearer token containing user identification claims, and establishes an active session key in Redis."
    )
    add_callout(
        doc,
        "Workflow Step-by-Step Sequence:\n"
        "1. Client POSTs registration payload (/api/v1/auth/register) with full_name, email, password, and role.\n"
        "2. Backend checks uniqueness, hashes password with passlib/bcrypt, and commits User record with default 1 GB quota.\n"
        "3. User submits login credentials (/api/v1/auth/login). Bcrypt verifies match; JWT access token is signed.\n"
        "4. Frontend stores JWT in localStorage and automatically attaches 'Authorization: Bearer <token>' to all Axios calls.\n"
        "5. Protected routes invoke FastAPI's get_current_user dependency to decode and validate token signatures in sub-milliseconds.",
        "Authentication Architecture:"
    )

    add_heading_2(doc, "3.2 Secure File Ingestion & Checksum Calculation Workflow")
    doc.add_paragraph(
        "TrustShare eliminates vulnerability to file spoofing, directory traversal, and server resource exhaustion by executing "
        "a multi-stage upload pipeline:"
    )
    doc.add_paragraph(
        "• Security Allowlist Validation: Inbound filenames are checked against an allowlist of 30+ enterprise formats (.pdf, .docx, .xlsx, .png, .zip, etc.). Executable extensions (.exe, .bat, .sh) are rejected immediately.\n"
        "• Streaming Cryptographic Hashing: The file stream is piped in 64 KB chunks directly through hashlib.sha256() while being written to physical storage. This avoids excessive memory consumption for large assets.\n"
        "• Storage Quota Governance: The user's cumulative storage usage is verified against their quota (default 1 GB). If an upload exceeds quota, the disk file is purged and an HTTP 400 Bad Request exception is returned.\n"
        "• Duplicate Filename Resolution: If a file with the same name already exists in the destination folder, TrustShare automatically creates a versioned name (e.g., 'report (1).pdf') while preserving distinct UUID disk mapping.\n"
        "• Audit Logging: File metadata, size, MIME type, and SHA-256 digest are committed to PostgreSQL, and logged in MongoDB."
    )

    add_heading_2(doc, "3.3 Expiring Share Link & Public Access Workflow")
    doc.add_paragraph(
        "To enable friction-free external collaboration without compromising security, TrustShare generates unique 32-character "
        "hexadecimal share tokens with explicit time-to-live expiration (24h, 72h, 7d, 30d). External viewers can inspect metadata "
        "or stream authentic binary downloads via '/api/v1/files/shared/{token}' without requiring an internal account. "
        "Expired links return HTTP 410 Gone, preventing persistent link leaks."
    )

    add_heading_2(doc, "3.4 Role-Based Access Governance (RBAC) Workflow")
    rbac_data = [
        ("Administrator (Admin)", "Full administrative control", "Yes (1 GB)", "Yes (All files)", "Yes (Full users listing, system audits, DB health)"),
        ("Standard User (User)", "Standard collaboration", "Yes (1 GB)", "Yes (Owned assets)", "No (Restricted to own account & files)"),
        ("Guest Auditor (Guest)", "Read-only inspection", "No (Upload blocked)", "No (Deletion blocked)", "Yes (Can inspect & download files only)")
    ]
    t_rbac = doc.add_table(rows=1, cols=5)
    format_styled_table(
        t_rbac,
        [1.5, 1.4, 1.3, 1.3, 1.4],
        ["User Role Tier", "Primary Role Purpose", "Upload Allowed?", "Delete / Modify?", "Governance Permissions"],
        rbac_data
    )
    doc.add_paragraph().paragraph_format.space_after = Pt(4)

    add_heading_1(doc, "4. Milestone 1 Deliverable Status & Verification")
    doc.add_paragraph(
        "All collaboration workflows detailed in this specification are fully operational and verified by automated end-to-end "
        "test suites in the active implementation. The platform is ready for local demonstration and evaluation."
    )

    file_path = os.path.join(DOCS_DIR, "TrustShare_Project_Objectives_and_Secure_Collaboration_Workflows.docx")
    doc.save(file_path)
    print(f"Generated: {file_path}")


# ==============================================================================
# DOCUMENT 2: System Architecture and Database Schema
# ==============================================================================
def generate_doc2():
    doc = docx.Document()
    style_document(doc)
    add_header_banner(
        doc,
        "TrustShare – System Architecture & Database Schema",
        "Milestone 1 Official Specification – Infosys Springboard Internship"
    )

    add_heading_1(doc, "1. System Architecture Overview")
    doc.add_paragraph(
        "TrustShare is constructed around a Decoupled 3-Tier Architecture designed for security, scalability, and modularity. "
        "The system completely separates presentation concerns from business controllers and persistent storage providers."
    )

    add_callout(
        doc,
        "+-------------------------------------------------------------------------+\n"
        "|                       1. Client Tier (React 18 SPA)                     |\n"
        "|   - Vite bundling, Tailwind CSS Official Palette (#166534, #15803D)     |\n"
        "|   - Axios HTTP Client with JWT interceptors & reactive AuthContext      |\n"
        "+-------------------------------------------------------------------------+\n"
        "                                     | HTTPS / REST (Bearer JWT)\n"
        "                                     v\n"
        "+-------------------------------------------------------------------------+\n"
        "|                     2. Application Tier (Python FastAPI)                |\n"
        "|   - Pydantic v2 input/output validation, OpenAPI documentation (/docs)  |\n"
        "|   - Bcrypt password salting & Python-Jose HS256 JWT authentication      |\n"
        "|   - RBAC dependency injection (Admin, User, Guest guards)               |\n"
        "|   - Modular StorageProvider abstraction (LocalStorageProvider -> S3)    |\n"
        "+-------------------------------------------------------------------------+\n"
        "                                     |\n"
        "           +-------------------------+-------------------------+\n"
        "           |                         |                         |\n"
        "           v                         v                         v\n"
        "+-----------------------+ +-----------------------+ +---------------------+\n"
        "|  PostgreSQL Database  | |  MongoDB Document DB  | |     Redis Cache     |\n"
        "|  - Relational Models  | |  - Activity telemetry | |  - Active Sessions  |\n"
        "|  - Quota tracking     | |  - Security audits    | |  - TTL Caching      |\n"
        "+-----------------------+ +-----------------------+ +---------------------+",
        "Architectural Topology:"
    )

    add_heading_1(doc, "2. Modular Storage Engine Abstraction")
    doc.add_paragraph(
        "To prevent vendor lock-in, TrustShare implements the Strategy Pattern for physical binary storage. "
        "The core application interfaces only with an abstract StorageProvider base class defining save_file(), get_file_path(), and delete_file()."
    )
    doc.add_paragraph(
        "• LocalStorageProvider (Active Milestone 1 Implementation): Saves assets into 'backend/storage_root/' mapped to unique UUID filenames. "
        "Original user filenames are preserved as metadata in PostgreSQL, preventing directory traversal and file overwrite vulnerabilities.\n"
        "• Cloud Migration Ready: In subsequent milestones, an S3StorageProvider or AzureBlobStorageProvider can be configured via environment "
        "variables without modifying any API routes or database models."
    )

    add_heading_1(doc, "3. Relational Database Schema (PostgreSQL / SQLAlchemy)")
    doc.add_paragraph(
        "The relational schema maintains strict referential integrity, foreign key cascades, and unique constraints. "
        "In local development, SQLAlchemy seamlessly operates against SQLite (zero-config local prototype) while remaining "
        "fully compatible with PostgreSQL in production."
    )

    add_heading_2(doc, "3.1 Table Data Dictionary: 'users'")
    users_cols = [
        ("id", "String(36)", "Primary Key", "UUID unique identifier"),
        ("email", "String(255)", "Unique, Indexed, Not Null", "User account work email"),
        ("full_name", "String(255)", "Not Null", "User display and legal name"),
        ("hashed_password", "String(255)", "Not Null", "12-round salted Bcrypt hash"),
        ("role", "String(50)", "Default 'User'", "Access tier: 'Admin', 'User', 'Guest'"),
        ("storage_quota_bytes", "BigInteger", "Default 1073741824", "Storage capacity (1 GB default)"),
        ("storage_used_bytes", "BigInteger", "Default 0", "Cumulative storage consumption"),
        ("is_active", "Boolean", "Default True", "Account activation flag"),
        ("created_at / updated_at", "DateTime", "Server Default Now", "Audit timestamps")
    ]
    t_usr = doc.add_table(rows=1, cols=4)
    format_styled_table(t_usr, [1.4, 1.4, 1.6, 2.5], ["Column Name", "Data Type", "Constraints", "Description"], users_cols)
    doc.add_paragraph().paragraph_format.space_after = Pt(4)

    add_heading_2(doc, "3.2 Table Data Dictionary: 'files'")
    files_cols = [
        ("id", "String(36)", "Primary Key", "UUID unique identifier"),
        ("owner_id", "String(36)", "FK -> users.id (CASCADE)", "Asset owner foreign key"),
        ("folder_id", "String(36)", "FK -> folders.id (SET NULL)", "Parent folder identifier (Nullable for root)"),
        ("filename", "String(255)", "Not Null", "Unique physical storage UUID filename"),
        ("original_name", "String(255)", "Not Null", "User uploaded display filename"),
        ("storage_path", "String(500)", "Not Null", "Physical disk path or cloud URI"),
        ("mime_type", "String(100)", "Default octet-stream", "MIME format classification"),
        ("file_size_bytes", "BigInteger", "Not Null", "Exact binary size in bytes"),
        ("file_hash", "String(64)", "Nullable", "Cryptographic SHA-256 digest"),
        ("is_starred / is_trashed", "Boolean", "Default False", "Favorite flag and soft-delete toggle")
    ]
    t_fil = doc.add_table(rows=1, cols=4)
    format_styled_table(t_fil, [1.4, 1.4, 1.6, 2.5], ["Column Name", "Data Type", "Constraints", "Description"], files_cols)
    doc.add_paragraph().paragraph_format.space_after = Pt(4)

    add_heading_2(doc, "3.3 Table Data Dictionary: 'folders' & 'file_permissions'")
    folders_cols = [
        ("folders.id", "String(36)", "Primary Key", "UUID folder identifier"),
        ("folders.owner_id", "String(36)", "FK -> users.id (CASCADE)", "Folder owner foreign key"),
        ("folders.name", "String(255)", "Not Null", "Folder display name"),
        ("folders.color_code", "String(20)", "Default '#15803D'", "Hexadecimal accent badge color"),
        ("file_permissions.id", "String(36)", "Primary Key", "UUID permission record"),
        ("file_permissions.file_id", "String(36)", "FK -> files.id (CASCADE)", "Governed asset foreign key"),
        ("file_permissions.share_token", "String(64)", "Unique, Indexed", "32-character hexadecimal token"),
        ("file_permissions.access_level", "String(20)", "Default 'viewer'", "'viewer' (read-only) or 'editor'"),
        ("file_permissions.expires_at", "DateTime", "Nullable", "Configurable expiration timestamp")
    ]
    t_fol = doc.add_table(rows=1, cols=4)
    format_styled_table(t_fol, [1.6, 1.3, 1.6, 2.4], ["Column / Entity", "Data Type", "Constraints", "Description"], folders_cols)
    doc.add_paragraph().paragraph_format.space_after = Pt(4)

    add_heading_1(doc, "4. Document & In-Memory Database Specifications")
    doc.add_paragraph(
        "• MongoDB Document Schema: Captures unstructured, high-throughput audit telemetry. Three dedicated collections are maintained: "
        "'user_activity_logs' (logins, registrations, logouts), 'file_activity_logs' (uploads, downloads, sharing, deletions), and "
        "'security_audit_events' (blocked uploads, quota violations, unauthorized attempts).\n"
        "• Redis Caching & Ephemeral Store: Tracks active user sessions ('user_session:{user_id}', TTL: 86400s), enables instant session revocation upon logout, "
        "and maintains high-speed download telemetry counters."
    )

    file_path = os.path.join(DOCS_DIR, "TrustShare_System_Architecture_and_Database_Schema.docx")
    doc.save(file_path)
    print(f"Generated: {file_path}")


# ==============================================================================
# DOCUMENT 3: UI Wireframes and Workflow Planning
# ==============================================================================
def generate_doc3():
    doc = docx.Document()
    style_document(doc)
    add_header_banner(
        doc,
        "TrustShare – UI Wireframes & Workflow Planning",
        "Milestone 1 Official Specification – Infosys Springboard Internship"
    )

    add_heading_1(doc, "1. UI/UX Design System & Theme Directives")
    doc.add_paragraph(
        "TrustShare adheres strictly to the mandated SaaS enterprise design language. "
        "The interface avoids generic templates, excessive gradients, or decorative distractions in favor of a clean, "
        "purposeful user experience prioritizing usability, readability, and immediate feedback."
    )

    theme_data = [
        ("Canvas Background", "#FFFFFF (Pure White)", "Provides a crisp, distraction-free environment for document review."),
        ("Dark Green", "#166534", "Used for high-contrast headers, brand icons, and high-emphasis navigation states."),
        ("Primary Green", "#15803D", "Applied to call-to-action buttons, active navigation pills, and progress indicators."),
        ("Light Green Accent", "#DCFCE7", "Employed for status badges, card highlights, and subtle notification tints."),
        ("Typography", "Inter / System Sans-serif", "Modern, legible typography with consistent hierarchy (400, 500, 600, 700)."),
        ("Borders & Cards", "Fine borders & rounded-2xl", "Subtle slate borders (#E2E8F0) and 16px corner radiuses.")
    ]
    t_thm = doc.add_table(rows=1, cols=3)
    format_styled_table(t_thm, [1.8, 1.8, 3.3], ["Design Token", "Value / Hex Code", "Design Application & Usage"], theme_data)
    doc.add_paragraph().paragraph_format.space_after = Pt(4)

    add_heading_1(doc, "2. Screen-by-Screen Wireframes (All 8 Milestone 1 Screens)")

    add_heading_2(doc, "2.1 Screen 1: Login Interface (/login)")
    doc.add_paragraph(
        "Features a centered card with the TrustShare brand icon, work email input, password input, remember device toggle, "
        "and quick-fill chips for one-click demonstration testing (User, Admin, Guest)."
    )
    add_callout(
        doc,
        "+-------------------------------------------------------------------------+\n"
        "|  [Lock Icon] TrustShare Secure Vault              [Infosys Springboard] |\n"
        "+-------------------------------------------------------------------------+\n"
        "|                                                                         |\n"
        "|                     +-----------------------------+                     |\n"
        "|                     |      [TrustShare Logo]      |                     |\n"
        "|                     |    Welcome to TrustShare    |                     |\n"
        "|                     |                             |                     |\n"
        "|                     |  Demonstration Credentials: |                     |\n"
        "|                     |  [ Standard User ] [ Admin ] [ Guest ]            |\n"
        "|                     |                             |                     |\n"
        "|                     |  WORK EMAIL ADDRESS         |                     |\n"
        "|                     |  [ intern@trustshare.io   ] |                     |\n"
        "|                     |  PASSWORD                   |                     |\n"
        "|                     |  [ ••••••••••••           ] |                     |\n"
        "|                     |                             |                     |\n"
        "|                     |  [  Sign In to Vault     ]  |                     |\n"
        "|                     |   (Primary Green #15803D)   |                     |\n"
        "|                     +-----------------------------+                     |\n"
        "+-------------------------------------------------------------------------+",
        "Wireframe 1: Login Page Layout"
    )

    add_heading_2(doc, "2.2 Screen 2: Registration Interface (/register)")
    doc.add_paragraph(
        "Enables new collaborator onboarding with input validation for full name, email, password strength checking, "
        "and a 3-button selector for account role tiers (Standard User, Administrator, Guest Auditor)."
    )

    add_heading_2(doc, "2.3 Screen 3: Main Dashboard Overview (/dashboard)")
    doc.add_paragraph(
        "The focal operational interface, displaying real-time metrics, active data infrastructure indicators, categorized asset "
        "filters, recent file tables, and a live security audit stream."
    )
    add_callout(
        doc,
        "+---------------------------------------------------------------------------------------+\n"
        "| [Sidebar]      | [Search files, tags, hashes...]   [+ Folder] [+ Upload] [User Avatar]|\n"
        "|----------------+----------------------------------------------------------------------|\n"
        "| TrustShare     | +------------------------------------------------------------------+ |\n"
        "|                | | Welcome back, Cibi K (Intern)                                    | |\n"
        "| Navigation:    | | Storage: [SQL Connected] [MongoDB Standby] [Redis Standby]       | |\n"
        "| [*] Dashboard  | +------------------------------------------------------------------+ |\n"
        "| [ ] All Files  |                                                                      |\n"
        "| [ ] Starred    | [Total Files: 5]  [Storage: 14.5 MB / 1 GB]  [Bcrypt Active] [Local] |\n"
        "| [ ] Trash Bin  |                                                                      |\n"
        "|                | CATEGORIES: [ Documents ] [ Images ] [ Media ] [ Archives ] [ Code ] |\n"
        "| Storage Gauge: |                                                                      |\n"
        "| [===    ] 1.4% | RECENT FILES TABLE (2 Cols)         | AUDIT TRAIL (1 Col)            |\n"
        "| 14.5 MB of 1GB | [*] report.pdf  1.2 MB  Today [D][S]| [UPLOAD] report.pdf (10:15 AM) |\n"
        "|                | [ ] specs.docx  0.4 MB  Today [D][S]| [LOGIN] User signed in (09:30) |\n"
        "+---------------------------------------------------------------------------------------+",
        "Wireframe 3: Main Dashboard Overview"
    )

    add_heading_2(doc, "2.4 Screen 4 & 5: File Explorer & Upload Interface")
    doc.add_paragraph(
        "• Folder Explorer: Breadcrumb path navigation, folder color pills, and file lists filtered by directory.\n"
        "• Drag-and-Drop Upload Modal: Drag area with file picker fallback, destination folder selector, real-time "
        "streaming progress bar, and user quota validation."
    )

    add_heading_2(doc, "2.5 Screen 6 & 7: File Details & Sharing Drawer")
    doc.add_paragraph(
        "• File Information Drawer: Inspects exact byte sizes, MIME classifications, physical UUID disk paths, and presents "
        "the full 64-character SHA-256 cryptographic checksum with a one-click copy button.\n"
        "• Share Modal: Generates time-bounded share tokens with customizable access tiers (Viewer vs. Editor) and validity periods (24h to 30d)."
    )

    add_heading_2(doc, "2.6 Screen 8: User Profile & Session Logout Menu")
    doc.add_paragraph(
        "Provides a profile dropdown in the top navigation bar showing verified user tiers, account details, and an instant "
        "session termination button that flushes local JWT storage and Redis cache keys."
    )

    add_heading_1(doc, "3. Demonstration Execution Plan for Mentor Review")
    demo_steps = [
        ("Step 1: Application Launch", "Start backend (uvicorn on port 8000) and frontend (npm run dev on port 5173). Verify healthy status."),
        ("Step 2: Authentication Demo", "Show Login screen. Click 'Standard User' demo chip and authenticate. Show JWT injection."),
        ("Step 3: Dashboard Inspection", "Review storage gauge (bytes used vs. 1 GB quota), category breakdown, and live data infrastructure pills."),
        ("Step 4: File Upload & SHA-256", "Upload a document. Open File Details Drawer to demonstrate streaming SHA-256 integrity calculation."),
        ("Step 5: Duplicate Handling", "Upload the same file to the same folder; demonstrate automated conflict resolution ('report (1).pdf')."),
        ("Step 6: Folder Management", "Create a folder with a green color tag; move assets into it and demonstrate breadcrumb navigation."),
        ("Step 7: Secure Link Sharing", "Generate an expiring share link. Open the link in a private tab to verify public metadata and download access."),
        ("Step 8: Role Restriction (RBAC)", "Log out and sign in with 'Guest Auditor'. Show that upload and deletion actions are restricted."),
        ("Step 9: Automated QA Suite", "Execute 'python -u test_e2e.py' in the terminal to demonstrate all 16 automated tests passing in real time.")
    ]
    t_dem = doc.add_table(rows=1, cols=2)
    format_styled_table(t_dem, [2.2, 4.7], ["Demonstration Phase", "Mentor Talking Points & Visual Actions"], demo_steps)

    file_path = os.path.join(DOCS_DIR, "TrustShare_UI_Wireframes_and_Workflow_Planning.docx")
    doc.save(file_path)
    print(f"Generated: {file_path}")

if __name__ == "__main__":
    print("Generating 3 Professional Word (.docx) Documents for Milestone 1...")
    generate_doc1()
    generate_doc2()
    generate_doc3()
    print("All 3 documents successfully generated in:", DOCS_DIR)
