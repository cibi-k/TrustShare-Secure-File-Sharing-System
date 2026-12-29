export const TAB_TO_PATH = {
  dashboard: '/',
  files: '/files',
  folders: '/folders',
  'shared-with-me': '/shared',
  'shared-by-me': '/shared-by-me',
  starred: '/starred',
  trash: '/trash',
  activities: '/activity',
  notifications: '/notifications',
  settings: '/settings',
  'org-members': '/organization/members',
  'org-activity': '/organization/activity',
  'org-settings': '/organization/settings',
  'audit-logs': '/audit-logs',
  reports: '/reports',
  'storage-analytics': '/analytics',
  'micro-icons': '/icons',
  'security-monitoring': '/security',
  admin: '/admin',
};

export const AUTH_TO_PATH = {
  landing: '/overview',
  login: '/',
  'register-select': '/register',
  register: '/register/individual',
  'register-organization': '/register/organization',
  'google-onboarding': '/google-onboarding',
  'forgot-password': '/forgot-password',
  'reset-password': '/reset-password',
  'verify-email': '/verify-email',
};

export const ADMIN_ONLY_TABS = new Set([
  'audit-logs',
  'reports',
  'storage-analytics',
  'security-monitoring',
  'admin',
]);

export const ORG_ONLY_TABS = new Set([
  'org-members',
  'org-activity',
  'org-settings',
]);

export function getAccountCategory(user) {
  if (!user) return 'individual';
  const r = (user.role || '').toLowerCase();
  if (r === 'admin') return 'admin';
  if (r === 'guest' || r === 'external') return 'external';
  if (r === 'organization' || user.account_type === 'organization') return 'organization';
  return 'individual';
}

export function isAdminRole(user) {
  if (!user) return false;
  const r = (user.role || '').trim().toLowerCase();
  return r === 'admin' || (user.account_type || '').trim().toLowerCase() === 'admin';
}

export function isExternalRole(user) {
  if (!user) return false;
  const r = (user.role || '').toLowerCase();
  return r === 'guest' || r === 'external' || user.account_type === 'external';
}

export function parseUrlPath(pathname = '/') {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (
    clean === '/' ||
    clean === '/login' ||
    clean === '/login/individual' ||
    clean === '/login/organization' ||
    clean === '/login/external' ||
    clean === '/login/admin'
  ) {
    return { authView: 'login', tab: 'dashboard' };
  }
  if (clean === '/register') return { authView: 'register-select', tab: 'dashboard' };
  if (clean === '/register/individual') return { authView: 'register', tab: 'dashboard' };
  if (clean === '/register/organization') return { authView: 'register-organization', tab: 'dashboard' };
  if (clean === '/google-onboarding') return { authView: 'google-onboarding', tab: 'dashboard' };
  if (clean === '/forgot-password') return { authView: 'forgot-password', tab: 'dashboard' };
  if (clean === '/reset-password') return { authView: 'reset-password', tab: 'dashboard' };
  if (clean === '/verify-email') return { authView: 'verify-email', tab: 'dashboard' };
  if (clean === '/overview') return { authView: 'landing', tab: 'dashboard' };

  for (const [tabId, path] of Object.entries(TAB_TO_PATH)) {
    if (path === clean) {
      return { authView: 'login', tab: tabId, isUnknown: false };
    }
  }
  return { authView: 'not-found', tab: 'not-found', isUnknown: true };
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
  'portal-select': {
    title: 'TrustShare | Select Workspace Portal',
    description: 'Choose Individual User, Organization, External User, or Admin access for TrustShare.',
    isPrivate: false,
  },
  'login-individual': {
    title: 'Individual User Login | TrustShare',
    description: 'Sign in to your personal encrypted TrustShare file vault.',
    isPrivate: false,
  },
  'login-organization': {
    title: 'Organization Login | TrustShare',
    description: 'Sign in to your company workspace and team collaboration hub.',
    isPrivate: false,
  },
  'login-external': {
    title: 'Sign In | TrustShare',
    description: 'Sign in to access your encrypted TrustShare workspace.',
    isPrivate: false,
  },
  'register-select': {
    title: 'Sign Up | TrustShare',
    description: 'Choose Individual User or Organization workspace setup on TrustShare.',
    isPrivate: false,
  },
  'register-organization': {
    title: 'Register Organization | TrustShare',
    description: 'Create an enterprise Organization workspace on TrustShare.',
    isPrivate: false,
  },
  'google-onboarding': {
    title: 'Complete Google Setup | TrustShare',
    description: 'Select Individual User or Organization onboarding for your Google account.',
    isPrivate: true,
  },
  'org-members': {
    title: 'Team Members | TrustShare Organization',
    description: 'Manage organization collaborators, invitations, and access levels.',
    isPrivate: true,
  },
  'org-activity': {
    title: 'Organization Activity | TrustShare Organization',
    description: 'Inspect scoped organization workspace events and file sharing activity.',
    isPrivate: true,
  },
  'org-settings': {
    title: 'Organization Settings | TrustShare Organization',
    description: 'Manage organization profile, business email, and storage quota.',
    isPrivate: true,
  },
  register: {
    title: 'Create Account | TrustShare',
    description: 'Provision a role-scoped TrustShare workspace account.',
    isPrivate: false,
  },
  'forgot-password': {
    title: 'Forgot Password | TrustShare',
    description: 'Request a single-use TrustShare password reset link.',
    isPrivate: false,
  },
  'reset-password': {
    title: 'Reset Password | TrustShare',
    description: 'Set a new password for your TrustShare workspace account.',
    isPrivate: true,
  },
  'verify-email': {
    title: 'Verify Email | TrustShare',
    description: 'Verify your TrustShare account email address.',
    isPrivate: true,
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
  folders: {
    title: 'Folders | TrustShare Workspace',
    description: 'Create, rename, and organize encrypted vault folders.',
    isPrivate: true,
  },
  'shared-with-me': {
    title: 'Shared With Me | TrustShare Workspace',
    description: 'Files shared with your account.',
    isPrivate: true,
  },
  'shared-by-me': {
    title: 'Shared By Me | TrustShare Workspace',
    description: 'Manage, adjust, and revoke outbound file shares.',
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
  'micro-icons': {
    title: 'Micro-Interaction Icons | TrustShare UI',
    description: 'Zero-dependency animated inline SVG micro-interaction icons showcase.',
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
  'access-denied': {
    title: '403 Access Denied | TrustShare',
    description: 'Role-Based Access Control prevented access to this governance route.',
    isPrivate: true,
  },
  'not-found': {
    title: '404 Not Found | TrustShare',
    description: 'The requested TrustShare route could not be found.',
    isPrivate: true,
  },
};
