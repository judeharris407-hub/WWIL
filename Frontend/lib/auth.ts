/**
 * WWIL Enterprise Admin Authentication Service
 * Manages admin session state, JWT expiration checks, credentials verification, and route security.
 */

import { getApiBaseUrl } from '@/lib/api';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  terminalCode: string;
  avatarInitials: string;
  token: string;
  loginTime: string;
  expiresAt?: number;
}

const AUTH_STORAGE_KEY = 'wwil_admin_session_v1';
const AUTH_COOKIE_NAME = 'wwil_admin_token';
const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const EXPIRY_CLOCK_SKEW_MS = 30 * 1000; // 30 seconds buffer

// Authorized corporate credentials
export const CORPORATE_ADMIN_CREDENTIALS = {
  email: 'transglobel9@gmail.com',
  password: 'Kenfack123@',
};

/**
 * Decode a JWT's `exp` claim (milliseconds since epoch) without external deps
 */
export function decodeTokenExpirationMs(token: string): number | null {
  if (!token || typeof token !== 'string') return null;

  // Handle offline fallback token format: TGL-AUTH-TOKEN-<timestamp>-<rand>
  const devMatch = token.match(/^(?:TGL|WWIL)-AUTH-TOKEN-(\d{10,})/);
  if (devMatch) {
    const issuedAt = Number(devMatch[1]);
    return Number.isFinite(issuedAt) ? issuedAt + DEFAULT_SESSION_TTL_MS : null;
  }

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const jsonPayload =
      typeof window !== 'undefined'
        ? decodeURIComponent(
            Array.from(atob(padded))
              .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
              .join('')
          )
        : Buffer.from(padded, 'base64').toString('utf8');

    const payload = JSON.parse(jsonPayload);
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Check whether an admin token is expired or within clock-skew expiry window
 */
export function isTokenExpired(token: string, skewMs = EXPIRY_CLOCK_SKEW_MS): boolean {
  if (!token || !token.trim()) return true;
  const expMs = decodeTokenExpirationMs(token);
  if (expMs === null) return false;
  return Date.now() + skewMs >= expMs;
}

/**
 * Read current admin session dynamically from storage and clear it if missing or expired
 */
export function getAdminSession(): AdminUser | null {
  if (typeof window === 'undefined') return null;

  try {
    const sessionRaw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!sessionRaw) return null;
    const session: AdminUser = JSON.parse(sessionRaw);

    if (!session?.token || !session?.email) {
      logoutAdmin();
      return null;
    }

    const tokenExpired = isTokenExpired(session.token);
    const sessionRecordExpired =
      typeof session.expiresAt === 'number' && Date.now() + EXPIRY_CLOCK_SKEW_MS >= session.expiresAt;

    if (tokenExpired || sessionRecordExpired) {
      logoutAdmin();
      return null;
    }

    return session;
  } catch (error) {
    console.error('Error reading admin session:', error);
    logoutAdmin();
    return null;
  }
}

/**
 * Dynamically retrieve the latest valid Bearer token (never stale cached state)
 */
export function getValidAdminToken(): string | null {
  return getAdminSession()?.token || null;
}

function persistAdminSession(user: AdminUser): void {
  if (typeof window === 'undefined') return;

  const expMs = decodeTokenExpirationMs(user.token) ?? Date.now() + DEFAULT_SESSION_TTL_MS;
  const enrichedUser: AdminUser = {
    ...user,
    expiresAt: expMs,
  };

  const maxAgeSec = Math.max(60, Math.floor((expMs - Date.now()) / 1000));
  const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';

  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(enrichedUser));
  document.cookie = `${AUTH_COOKIE_NAME}=${encodeURIComponent(enrichedUser.token)}; path=/; max-age=${maxAgeSec}; SameSite=Lax${secureFlag}`;
  window.dispatchEvent(new CustomEvent('wwil:auth-changed', { detail: enrichedUser }));
}

/**
 * Authenticate admin with email and password via backend API with offline fallback
 */
export async function loginAdmin(
  email: string,
  password: string
): Promise<{ success: boolean; error?: string; user?: AdminUser }> {
  const normalizedEmail = email.trim().toLowerCase();
  const apiUrl = getApiBaseUrl();

  try {
    const response = await fetch(`${apiUrl}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizedEmail, password }),
    });

    const data = await response.json();

    if (response.ok && data.success) {
      const token = data.token || `WWIL-AUTH-TOKEN-${Date.now()}`;
      const expiresAt = decodeTokenExpirationMs(token) ?? Date.now() + DEFAULT_SESSION_TTL_MS;
      const serverUser: AdminUser = {
        id: String(data.user?.id || 'ADMIN-8842'),
        name: data.user?.name || 'Capt. Marcus Vance',
        email: data.user?.email || normalizedEmail,
        role: data.user?.role || 'Senior Operations Director',
        department: data.user?.department || 'Global Multimodal Dispatch',
        terminalCode: data.user?.terminalCode || 'EUR-USA-CENTRAL',
        avatarInitials: data.user?.avatarInitials || 'MV',
        token,
        expiresAt,
        loginTime: new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      persistAdminSession(serverUser);

      return {
        success: true,
        user: serverUser,
      };
    } else if (response.status === 401 || response.status === 400) {
      return {
        success: false,
        error: data.error || 'Invalid credentials. Please verify your email and operations security key.',
      };
    }
  } catch (networkError) {
    console.warn('[Admin Auth] Backend server unreachable, attempting authorized local verification:', networkError);
  }

  // Offline fallback verification for corporate admin clearance if API is unreachable
  const isValid =
    normalizedEmail === CORPORATE_ADMIN_CREDENTIALS.email.toLowerCase() &&
    password === CORPORATE_ADMIN_CREDENTIALS.password;

  if (!isValid) {
    return {
      success: false,
      error: 'Invalid credentials. Please verify your corporate email and administrator password.',
    };
  }

  const fallbackToken = `TGL-AUTH-TOKEN-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  const user: AdminUser = {
    id: 'ADMIN-CORP-01',
    name: 'Corporate Operations Director',
    email: normalizedEmail,
    role: 'Operations Director',
    department: 'Global Multimodal Dispatch',
    terminalCode: 'TGL-CENTRAL',
    avatarInitials: 'TG',
    token: fallbackToken,
    expiresAt: Date.now() + DEFAULT_SESSION_TTL_MS,
    loginTime: new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  };

  persistAdminSession(user);

  return {
    success: true,
    user,
  };
}

/**
 * Clear stored admin credentials across storage, cookies, and active listeners
 */
export function logoutAdmin(): void {
  if (typeof window === 'undefined') return;

  localStorage.removeItem(AUTH_STORAGE_KEY);
  document.cookie = `${AUTH_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  window.dispatchEvent(new CustomEvent('wwil:auth-changed', { detail: null }));
}

let isHandlingUnauthorized = false;

/**
 * Global handler invoked when a token is expired or rejected with 401/403.
 * Clears stale auth state, notifies listeners, and redirects to admin login.
 */
export function handleUnauthorizedSession(reason?: string): void {
  if (typeof window === 'undefined') return;

  logoutAdmin();
  window.dispatchEvent(
    new CustomEvent('wwil:session-expired', {
      detail: { reason: reason || 'Your administrator session has expired. Please sign in again.' },
    })
  );

  if (!window.location.pathname.startsWith('/admin/login') && !isHandlingUnauthorized) {
    isHandlingUnauthorized = true;
    // Defer slightly so callers finish catching cleanly, then force clean re-authentication
    setTimeout(() => {
      isHandlingUnauthorized = false;
      window.location.replace('/admin/login?expired=1');
    }, 50);
  }
}
