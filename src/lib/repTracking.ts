import { BWB_AUTH_STORAGE_KEY } from './authSession';

const REP_SLUG_STORAGE_KEY = 'slapwrapz_rep_slug';
const REP_PORTAL_SESSION_KEY = 'slapwrapz_rep_portal_session';
const FORCE_LOGOUT_STORAGE_KEY = 'slapwrapz_force_logout';

const shouldClearAuthStorageKey = (key: string) =>
  key === BWB_AUTH_STORAGE_KEY ||
  key.startsWith(`${BWB_AUTH_STORAGE_KEY}-`) ||
  key.startsWith('sb-') ||
  key === REP_SLUG_STORAGE_KEY ||
  key === REP_PORTAL_SESSION_KEY ||
  key.toLowerCase().includes('supabase') ||
  key.toLowerCase().includes('auth-token');

const clearMatchingStorageKeys = (storage: Storage) => {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter(Boolean) as string[];
  keys.filter(shouldClearAuthStorageKey).forEach((key) => storage.removeItem(key));
};

export const clearClientAuthStorage = () => {
  if (typeof window === 'undefined') return;

  const storageGetters = [
    () => window.localStorage,
    () => window.sessionStorage
  ];

  storageGetters.forEach((getStorage) => {
    try {
      clearMatchingStorageKeys(getStorage());
    } catch (error) {
      console.warn('Unable to clear browser auth storage:', error);
    }
  });
};

export const markClientForceLoggedOut = () => {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(FORCE_LOGOUT_STORAGE_KEY, 'true');
    window.sessionStorage.setItem(FORCE_LOGOUT_STORAGE_KEY, 'true');
  } catch (error) {
    console.warn('Unable to mark browser logout state:', error);
  }
};

export const clearClientForceLogout = () => {
  if (typeof window === 'undefined') return;

  [window.localStorage, window.sessionStorage].forEach((storage) => {
    try {
      storage.removeItem(FORCE_LOGOUT_STORAGE_KEY);
    } catch (error) {
      console.warn('Unable to clear browser logout state:', error);
    }
  });
};

export const isClientForceLoggedOut = () => {
  if (typeof window === 'undefined') return false;

  try {
    return window.localStorage.getItem(FORCE_LOGOUT_STORAGE_KEY) === 'true' ||
      window.sessionStorage.getItem(FORCE_LOGOUT_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const setRepPortalSessionActive = (active: boolean) => {
  if (typeof window === 'undefined') return;

  if (active) {
    window.sessionStorage.setItem(REP_PORTAL_SESSION_KEY, 'true');
  } else {
    window.sessionStorage.removeItem(REP_PORTAL_SESSION_KEY);
  }
};

export const isRepPortalSessionActive = () =>
  typeof window !== 'undefined' &&
  window.sessionStorage.getItem(REP_PORTAL_SESSION_KEY) === 'true';

export const sanitizeRepSlug = (value: string | null | undefined) => {
  const normalized = (value || '').trim().toLowerCase();
  const match = normalized.match(/^[a-z0-9-]{1,64}$/);
  return match ? normalized : '';
};

export const getStoredRepSlug = () => {
  const urlRepSlug = typeof window !== 'undefined'
    ? sanitizeRepSlug(new URLSearchParams(window.location.search).get('rep'))
    : '';

  if (urlRepSlug && typeof window !== 'undefined') {
    window.sessionStorage.setItem(REP_SLUG_STORAGE_KEY, urlRepSlug);
    return urlRepSlug;
  }

  if (typeof window === 'undefined') return '';
  return sanitizeRepSlug(window.sessionStorage.getItem(REP_SLUG_STORAGE_KEY));
};

export const getRepLandingPath = (repSlug?: string | null) => {
  const sanitizedSlug = sanitizeRepSlug(repSlug || getStoredRepSlug());
  return sanitizedSlug ? `/${sanitizedSlug}` : '/';
};

export const getSafeQuoteBackPath = (repSlug?: string | null) =>
  getRepLandingPath(repSlug);

export const getSafeStartOverPath = (repSlug?: string | null) =>
  getRepLandingPath(repSlug);

export const getRepAwareBackTarget = () => getSafeQuoteBackPath();

const SAFE_REDIRECT_PATHS = [
  '/',
  '/admin',
  '/admin-status',
  '/rep',
  '/wraps',
  '/wraps/full',
  '/quick-quote',
  '/full-project',
  '/banners',
  '/signs',
  '/thank-you',
  '/confirmation',
  '/trapstar',
  '/jazzy',
  '/jarrel',
  '/anthony',
  '/adam',
  '/wesley'
];

export const getSafeInternalRedirect = (
  redirectPath: string | null | undefined,
  fallback = '/'
) => {
  const trimmedPath = (redirectPath || '').trim();
  if (!trimmedPath || !trimmedPath.startsWith('/') || trimmedPath.startsWith('//')) return fallback;

  const pathOnly = trimmedPath.split('?')[0].split('#')[0];
  if (SAFE_REDIRECT_PATHS.includes(pathOnly)) return trimmedPath;

  if (/^\/upload-assets\/[A-Za-z0-9_-]+$/.test(pathOnly)) return trimmedPath;
  if (/^\/proof\/[A-Za-z0-9_-]+$/.test(pathOnly)) return trimmedPath;

  return fallback;
};

export const getRoleSafePostLoginRedirect = (
  redirectPath: string | null | undefined,
  role: string | null | undefined,
  fallback = '/admin'
) => {
  const safeRedirect = getSafeInternalRedirect(redirectPath, fallback);

  if (role === 'sales_rep' || role === 'rep_manager') return '/rep';
  if (role === 'owner_admin' || role === 'staff') {
    return safeRedirect === '/admin' || safeRedirect.startsWith('/admin?') || safeRedirect === '/admin-status'
      ? safeRedirect
      : '/admin';
  }

  return safeRedirect;
};
