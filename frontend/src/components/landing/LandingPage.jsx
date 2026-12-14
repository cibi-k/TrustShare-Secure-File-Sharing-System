import React, { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  FileCheck2,
  Share2,
  Activity,
  Cloud,
  ArrowRight,
  KeyRound,
  Menu,
  X,
  CheckCircle2,
  FolderLock,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';

export const LandingPage = ({ onGoLogin, onGoRegister }) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const capabilities = [
    {
      icon: Lock,
      title: 'AES-256-GCM File Encryption',
      desc: 'Uploaded payloads are encrypted at rest inside TSENC1 authenticated envelopes bound to unique object identifiers.',
      tag: 'Cryptographic Vault',
    },
    {
      icon: FileCheck2,
      title: 'SHA-256 Integrity Verification',
      desc: 'Every file digest is computed before encryption and verified automatically during downloads, previews, and manual audits.',
      tag: 'Tamper Evidence',
    },
    {
      icon: Share2,
      title: 'Expiring & Revocable Share Links',
      desc: 'Issue time-limited viewer or editor permissions tied to cryptographic tokens, with instant revocation at any time.',
      tag: 'Access Control',
    },
    {
      icon: Activity,
      title: 'Activity & Immutable Audit Logs',
      desc: 'Track uploads, downloads, shares, and unauthorized access attempts with sensitive fields redacted before persistence.',
      tag: 'Traceability',
    },
    {
      icon: ShieldCheck,
      title: 'Rule-Based Anomaly Detection',
      desc: 'Detect repeated login failures, share-token probing, and unauthorized access spikes across configurable rolling windows.',
      tag: 'Security Center',
    },
    {
      icon: Cloud,
      title: 'Private Cloud & Relational Tiers',
      desc: 'Designed for encrypted AWS S3 private bucket storage backed by PostgreSQL metadata and presigned HTTPS transfers.',
      tag: 'Infrastructure',
    },
  ];

  return (
    <div className="min-h-screen editorial-backdrop text-[#101722] flex flex-col">
      <a href="#landing-main" className="skip-link visually-hidden">
        Skip to content
      </a>

      {/* Frosted Editorial Glass Navigation */}
      <header className="glass-header sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#0B2418] text-[#DCFCE7] border border-[#DCFCE7]/20 flex items-center justify-center shadow-sm">
              <FolderLock className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <span className="font-serif text-lg font-semibold tracking-tight text-[#101722] block leading-none">
                TrustShare
              </span>
              <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#15803D]">
                Secure File Vault
              </span>
            </div>
          </div>

          <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-[#344256]">
            <a href="#capabilities" className="hover:text-[#166534] transition-colors">
              Security Controls
            </a>
            <a href="#architecture" className="hover:text-[#166534] transition-colors">
              Workflow Architecture
            </a>
            <a href="#roles" className="hover:text-[#166534] transition-colors">
              Access Governance
            </a>
          </nav>

          <div className="hidden sm:flex items-center gap-2.5">
            <Button variant="ghost" size="sm" onClick={onGoLogin}>
              Sign In
            </Button>
            <Button variant="primary" size="sm" icon={ArrowRight} onClick={onGoRegister}>
              Get Started
            </Button>
          </div>

          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileNavOpen}
            className="sm:hidden p-2 rounded-xl text-[#344256] hover:bg-[#DCFCE7]/50"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileNavOpen && (
          <div className="sm:hidden border-t border-[#166534]/12 bg-white/95 backdrop-blur-md px-4 py-4 space-y-3 animate-fade-in">
            <div className="flex flex-col gap-2 text-sm font-medium text-[#344256]">
              <a
                href="#capabilities"
                onClick={() => setMobileNavOpen(false)}
                className="py-1.5 hover:text-[#166534]"
              >
                Security Controls
              </a>
              <a
                href="#architecture"
                onClick={() => setMobileNavOpen(false)}
                className="py-1.5 hover:text-[#166534]"
              >
                Workflow Architecture
              </a>
              <a
                href="#roles"
                onClick={() => setMobileNavOpen(false)}
                className="py-1.5 hover:text-[#166534]"
              >
                Access Governance
              </a>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#E5E7EB]">
              <Button variant="secondary" size="sm" onClick={onGoLogin}>
                Sign In
              </Button>
              <Button variant="primary" size="sm" onClick={onGoRegister}>
                Register
              </Button>
            </div>
          </div>
        )}
      </header>

      <main id="landing-main" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-20 sm:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#DCFCE7]/85 border border-[#15803D]/20 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#166534]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" aria-hidden="true" />
                Infosys Springboard · Enterprise File Governance
              </div>

              <div className="space-y-3">
                <p className="font-mono text-xs font-medium tracking-[0.22em] text-[#15803D] uppercase">
                  TRUSTSHARE
                </p>
                <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold tracking-tight text-[#101722] leading-[1.06]">
                  Your files.{' '}
                  <span className="italic font-normal text-[#166534]">Your control.</span>
                </h1>
                <p className="text-lg sm:text-xl text-[#344256] leading-relaxed max-w-xl">
                  Securely store, manage and share your files with confidence.
                </p>
              </div>

              <p className="text-sm text-[#344256]/90 leading-relaxed max-w-xl">
                TrustShare pairs AES-256-GCM authenticated storage encryption and SHA-256 tamper verification
                with scoped sharing tokens, real-time notifications, CSV compliance reports, and
                explainable suspicious activity monitoring.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button variant="smoked" size="lg" icon={KeyRound} onClick={onGoLogin}>
                  Sign In to Workspace
                </Button>
                <Button variant="secondary" size="lg" icon={ArrowRight} onClick={onGoRegister}>
                  Create Account
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg border-t border-[#166534]/12">
                <div>
                  <p className="font-serif text-xl font-semibold text-[#101722]">AES-256-GCM</p>
                  <p className="text-xs text-[#344256]">Authenticated envelope</p>
                </div>
                <div>
                  <p className="font-serif text-xl font-semibold text-[#101722]">SHA-256</p>
                  <p className="text-xs text-[#344256]">Checksum verification</p>
                </div>
                <div>
                  <p className="font-serif text-xl font-semibold text-[#101722]">RBAC + IDOR</p>
                  <p className="text-xs text-[#344256]">Role &amp; owner isolation</p>
                </div>
              </div>
            </div>

            {/* Smoked Green Glass Telemetry & Pipeline Card */}
            <div className="lg:col-span-5">
              <div className="glass-smoked rounded-3xl p-6 sm:p-7 text-white space-y-5 relative overflow-hidden">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#DCFCE7]/75">
                      Encrypted Transfer Pipeline
                    </p>
                    <h2 className="font-serif text-xl font-medium text-white mt-0.5">
                      Zero-Trust Custody Flow
                    </h2>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#DCFCE7]/15 text-[#DCFCE7] border border-[#DCFCE7]/25">
                    Protected
                  </span>
                </div>

                <div className="space-y-3 text-xs">
                  {[
                    {
                      step: '01',
                      title: 'JWT + Role Enforcement',
                      sub: 'Admin Governance, Standard User & Guest Read-Only RBAC',
                    },
                    {
                      step: '02',
                      title: 'Digest & TSENC1 Envelope',
                      sub: 'Streaming SHA-256 hash paired with 96-bit nonce AES-256-GCM',
                    },
                    {
                      step: '03',
                      title: 'Private Cloud & Relational Ledger',
                      sub: 'Encrypted objects stored privately; metadata tracked in PostgreSQL',
                    },
                    {
                      step: '04',
                      title: 'Audit, Alerts & Anomaly Rules',
                      sub: 'Rolling-window detection alerts admins before misuse escalates',
                    },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="flex items-start gap-3.5 p-3 rounded-2xl bg-white/[0.05] border border-white/10"
                    >
                      <span className="font-mono text-[11px] font-semibold text-[#DCFCE7] bg-[#166534] px-2 py-0.5 rounded-md shrink-0 mt-0.5">
                        {item.step}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-white">{item.title}</p>
                        <p className="text-[#DCFCE7]/70 mt-0.5 leading-relaxed">{item.sub}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Security Capabilities Grid */}
        <section id="capabilities" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#166534]/12">
          <div className="max-w-2xl mb-10 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#15803D]">
              Security Architecture
            </p>
            <h2 className="font-serif text-3xl font-semibold tracking-tight text-[#101722]">
              Built for verifiable file custody, not opaque promises.
            </h2>
            <p className="text-sm text-[#344256] leading-relaxed">
              Every control visible in TrustShare maps directly to enforced FastAPI routes, SQLAlchemy models,
              and cryptographic validation steps.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {capabilities.map((cap) => {
              const Icon = cap.icon;
              return (
                <article
                  key={cap.title}
                  className="glass-panel glass-panel-interactive rounded-2xl p-6 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-10 h-10 rounded-xl bg-[#DCFCE7] text-[#166534] border border-[#15803D]/20 flex items-center justify-center">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <Badge variant="gray">{cap.tag}</Badge>
                    </div>
                    <h3 className="font-serif text-lg font-semibold text-[#101722] mb-1.5">
                      {cap.title}
                    </h3>
                    <p className="text-xs text-[#344256] leading-relaxed">{cap.desc}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Architectural Workflow Illustration */}
        <section id="architecture" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="glass-panel rounded-3xl p-6 sm:p-10 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#15803D]">
                  End-to-End Flow
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#101722] mt-1">
                  Controlled Sharing &amp; Audit Pipeline
                </h2>
              </div>
              <Badge variant="green">Milestone 3 Verified Architecture</Badge>
            </div>

            <div className="overflow-x-auto pb-2">
              <svg
                viewBox="0 0 920 190"
                className="w-full min-w-[680px] h-auto"
                role="img"
                aria-label="TrustShare architecture diagram: React Frontend communicates via HTTPS JWT REST API to FastAPI Security Gateway, encrypting payloads into private AWS S3 storage while recording metadata, immutable audit logs, notifications, and detection events in PostgreSQL."
              >
                <defs>
                  <linearGradient id="tsNodeGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#0B2418" />
                    <stop offset="100%" stopColor="#166534" />
                  </linearGradient>
                  <marker id="tsArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#15803D" />
                  </marker>
                </defs>

                {/* Connectors */}
                <line x1="205" y1="95" x2="255" y2="95" stroke="#15803D" strokeWidth="2" markerEnd="url(#tsArrow)" />
                <line x1="465" y1="75" x2="520" y2="55" stroke="#15803D" strokeWidth="2" markerEnd="url(#tsArrow)" />
                <line x1="465" y1="115" x2="520" y2="135" stroke="#15803D" strokeWidth="2" markerEnd="url(#tsArrow)" />
                <line x1="705" y1="55" x2="745" y2="95" stroke="#15803D" strokeWidth="2" markerEnd="url(#tsArrow)" />
                <line x1="705" y1="135" x2="745" y2="95" stroke="#15803D" strokeWidth="2" markerEnd="url(#tsArrow)" />

                {/* Node 1 */}
                <rect x="15" y="45" width="188" height="100" rx="16" fill="#FFFFFF" stroke="#166534" strokeOpacity="0.25" />
                <text x="32" y="76" fontSize="11" fontWeight="700" fill="#15803D" fontFamily="monospace">CLIENT TIER</text>
                <text x="32" y="100" fontSize="15" fontWeight="600" fill="#101722" fontFamily="serif">React Workspace</text>
                <text x="32" y="122" fontSize="11" fill="#344256">Uploads, Previews &amp; Shares</text>

                {/* Node 2 */}
                <rect x="260" y="40" width="204" height="110" rx="16" fill="url(#tsNodeGrad)" />
                <text x="278" y="72" fontSize="11" fontWeight="700" fill="#DCFCE7" fontFamily="monospace">API GATEWAY</text>
                <text x="278" y="96" fontSize="15" fontWeight="600" fill="#FFFFFF" fontFamily="serif">FastAPI Security Layer</text>
                <text x="278" y="118" fontSize="11" fill="#DCFCE7" fillOpacity="0.85">JWT, RBAC, Rate-Limit &amp; AES</text>

                {/* Node 3A */}
                <rect x="524" y="16" width="180" height="72" rx="14" fill="#DCFCE7" stroke="#15803D" strokeOpacity="0.3" />
                <text x="540" y="42" fontSize="11" fontWeight="700" fill="#166534" fontFamily="monospace">OBJECT VAULT</text>
                <text x="540" y="64" fontSize="14" fontWeight="600" fill="#0B2418" fontFamily="serif">AWS S3 Private Bucket</text>

                {/* Node 3B */}
                <rect x="524" y="102" width="180" height="72" rx="14" fill="#FFFFFF" stroke="#166534" strokeOpacity="0.25" />
                <text x="540" y="128" fontSize="11" fontWeight="700" fill="#15803D" fontFamily="monospace">RELATIONAL LEDGER</text>
                <text x="540" y="150" fontSize="14" fontWeight="600" fill="#101722" fontFamily="serif">PostgreSQL Vault DB</text>

                {/* Node 4 */}
                <rect x="750" y="40" width="155" height="110" rx="16" fill="#FFFFFF" stroke="#166534" strokeOpacity="0.25" />
                <text x="765" y="70" fontSize="11" fontWeight="700" fill="#15803D" fontFamily="monospace">GOVERNANCE</text>
                <text x="765" y="94" fontSize="14" fontWeight="600" fill="#101722" fontFamily="serif">Audit &amp; Alerts</text>
                <text x="765" y="116" fontSize="11" fill="#344256">Reports, Analytics,</text>
                <text x="765" y="131" fontSize="11" fill="#344256">Anomaly Rules</text>
              </svg>
            </div>
          </div>
        </section>

        {/* Role Governance Cards */}
        <section id="roles" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 pb-20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                role: 'Administrator',
                summary: 'System-wide audit logs, security reports, storage analytics, suspicious activity triage, and account status governance.',
                points: ['Immutable audit stream inspection', 'CSV compliance report exports', 'Security alert acknowledgment'],
              },
              {
                role: 'Standard User',
                summary: 'Full ownership over personal folders, AES-256-GCM encrypted uploads, safe previews, sharing tokens, and personal alerts.',
                points: ['Upload, rename, star & trash files', 'Time-bounded share link revocation', 'SHA-256 integrity verification'],
              },
              {
                role: 'Guest Auditor',
                summary: 'Strictly constrained read-only account limited to authorized shared files and personal activity visibility.',
                points: ['Mutations & uploads blocked (403)', 'Permitted previews & downloads only', 'Zero administrative data exposure'],
              },
            ].map((item) => (
              <div key={item.role} className="glass-panel rounded-2xl p-6 space-y-3">
                <h3 className="font-serif text-xl font-semibold text-[#101722]">{item.role}</h3>
                <p className="text-xs text-[#344256] leading-relaxed">{item.summary}</p>
                <ul className="space-y-1.5 pt-2 border-t border-[#E5E7EB]">
                  {item.points.map((pt) => (
                    <li key={pt} className="flex items-center gap-2 text-xs text-[#172235]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#0B2418] text-[#DCFCE7]/85 border-t border-[#166534]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-serif text-base font-semibold text-white">TrustShare — Secure File-Sharing System</p>
            <p className="text-xs text-[#DCFCE7]/70">
              Infosys Springboard Internship · FastAPI, PostgreSQL, AWS S3 &amp; React Liquid Glass Workspace
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <a
              href="https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System/tree/Cibi-K"
              target="_blank"
              rel="noreferrer"
              className="text-[#DCFCE7] hover:text-white underline underline-offset-4"
            >
              GitHub Repository (Cibi-K)
            </a>
            <button
              type="button"
              onClick={onGoLogin}
              className="text-[#DCFCE7] hover:text-white font-semibold"
            >
              Workspace Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
