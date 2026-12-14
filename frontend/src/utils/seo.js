export const TAB_TO_PATH = {
  dashboard: '/',
  files: '/files',
  'shared-with-me': '/shared',
  starred: '/starred',
  trash: '/trash',
  activities: '/activity',
  notifications: '/notifications',
  settings: '/settings',
  'audit-logs': '/audit-logs',
  reports: '/reports',
  'storage-analytics': '/analytics',
  'security-monitoring': '/security',
  admin: '/admin',
};

export const AUTH_TO_PATH = {
  landing: '/',
  login: '/login',
  register: '/register',
};

export const ADMIN_ONLY_TABS = new Set([
  'audit-logs',
  'reports',
  'storage-analytics',
  'security-monitoring',
  'admin',
]);

export function parseUrlPath(pathname = '/') {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/login') return { authView: 'login', tab: 'dashboard' };
  if (clean === '/register') return { authView: 'register', tab: 'dashboard' };
  if (clean === '/overview' || clean === '/') return { authView: 'landing', tab: 'dashboard' };

  for (const [tabId, path] of Object.entries(TAB_TO_PATH)) {
    if (path === clean) {
      return { authView: 'landing', tab: tabId };
    }
  }
  return { authView: 'landing', tab: 'dashboard' };
}

/**
 * Updates document title, meta description, and crawler indexing policy per view.
 * Private workspace views and share token links set noindex, nofollow automatically.
 */
export function applyRouteMetadata({
  title,
  description,
  isPrivate = true,
}) {
  if (typeof document === 'undefined') return;

  if (title) {
    document.title = title;
  }

  const descEl = document.querySelector('meta[name="description"]');
  if (descEl && description) {
    descEl.setAttribute('content', description);
  }

  let robotsEl = document.querySelector('meta[name="robots"]');
  if (!robotsEl) {
    robotsEl = document.createElement('meta');
    robotsEl.setAttribute('name', 'robots');
    document.head.appendChild(robotsEl);
  }
  robotsEl.setAttribute('content', isPrivate ? 'noindex, nofollow' : 'index, follow');

  const canonicalEl = document.querySelector('link[rel="canonical"]');
  if (canonicalEl && typeof window !== 'undefined') {
    canonicalEl.setAttribute(
      'href',
      isPrivate ? `${window.location.origin}/` : `${window.location.origin}${window.location.pathname}`
    );
  }
}

export const TAB_METADATA = {
  landing: {
    title: 'TrustShare — Your files. Your control.',
    description:
      'Securely store, manage, audit, and share enterprise files with AES-256-GCM encryption, SHA-256 integrity checks, and role-based governance.',
    isPrivate: false,
  },
  login: {
    title: 'Sign In | TrustShare',
    description: 'Authenticate to your encrypted TrustShare workspace.',
    isPrivate: false,
  },
  register: {
    title: 'Create Account | TrustShare',
    description: 'Provision a role-scoped TrustShare workspace account.',
    isPrivate: false,
  },
  shared: {
    title: 'Protected File Access | TrustShare',
    description: 'Token-verified encrypted file transfer.',
    isPrivate: true,
  },
  dashboard: {
    title: 'Overview | TrustShare Workspace',
    description: 'Overview of encrypted files, active sharing links, storage usage, and security status.',
    isPrivate: true,
  },
  files: {
    title: 'My Files | TrustShare Workspace',
    description: 'Manage folders, encrypted uploads, previews, and SHA-256 verification.',
    isPrivate: true,
  },
  'shared-with-me': {
    title: 'Shared Files | TrustShare Workspace',
    description: 'Files shared with your account.',
    isPrivate: true,
  },
  starred: {
    title: 'Starred Files | TrustShare Workspace',
    description: 'Pinned and starred vault documents.',
    isPrivate: true,
  },
  trash: {
    title: 'Trash | TrustShare Workspace',
    description: 'Restore or permanently purge trashed files.',
    isPrivate: true,
  },
  activities: {
    title: 'Activity | TrustShare Workspace',
    description: 'Personal and workspace activity event log.',
    isPrivate: true,
  },
  notifications: {
    title: 'Notifications | TrustShare Workspace',
    description: 'Real-time in-app notifications, share alerts, and security warnings.',
    isPrivate: true,
  },
  'audit-logs': {
    title: 'Audit Logs | TrustShare Governance',
    description: 'Immutable administrative security audit trail.',
    isPrivate: true,
  },
  reports: {
    title: 'Reports | TrustShare Governance',
    description: 'File activity and security intelligence reports with CSV export.',
    isPrivate: true,
  },
  'storage-analytics': {
    title: 'Analytics | TrustShare Governance',
    description: 'Storage quota analytics and AWS S3 bucket metrics.',
    isPrivate: true,
  },
  'security-monitoring': {
    title: 'Security Center | TrustShare Governance',
    description: 'Rule-based suspicious activity detection and alert triage.',
    isPrivate: true,
  },
  admin: {
    title: 'User Governance | TrustShare Admin',
    description: 'Administrator user activation controls.',
    isPrivate: true,
  },
  settings: {
    title: 'Settings | TrustShare Workspace',
    description: 'Profile, password rotation, and connected storage/database inspection.',
    isPrivate: true,
  },
};
