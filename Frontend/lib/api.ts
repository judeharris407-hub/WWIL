/**
 * WWIL Enterprise API Service Layer
 * Connects the Next.js Frontend to the PostgreSQL Backend engine
 * with graceful offline fallback to local mock data.
 */

/**
 * Normalizes the API base URL ensuring that:
 * 1. Trailing slashes are stripped.
 * 2. It always ends with `/api` so that endpoint paths like `${apiUrl}/tracking/${id}` or `${apiUrl}/parcels`
 *    always hit `/api/...` regardless of whether `NEXT_PUBLIC_API_URL` is set to `http://localhost:5000` or `http://localhost:5000/api`.
 */
export function getApiBaseUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api').trim().replace(/\/+$/, '');
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

export const API_BASE_URL = getApiBaseUrl();

export interface DatabaseParcel {
  id: number;
  tracking_number: string;
  sender_name: string;
  recipient_name: string;
  origin_address: string;
  destination_address: string;
  origin_lat: number;
  origin_lng: number;
  dest_lat: number;
  dest_lng: number;
  current_lat: number;
  current_lng: number;
  manual_pin_override?: boolean;
  auto_eta_enabled?: boolean;
  transport_mode: 'Air Freight' | 'Ocean Freight' | 'Ground Logistics' | string;
  status: 'Order Received' | 'In Transit' | 'On Hold' | 'Out for Delivery' | 'Delivered' | string;
  estimated_delivery?: string;
  departure_at?: string;
  eta_at?: string;
  pieces?: string;
  payment_mode?: string;
  total_freight?: number | string | null;
  currency?: string;
  remarks?: string;
  created_at?: string;
  updated_at?: string;
  history?: Array<{
    id: number;
    parcel_id: number;
    status: string;
    location_name: string;
    latitude: number;
    longitude: number;
    notes: string;
    timestamp: string;
  }>;
}

export interface DatabaseQuote {
  reference_number?: string;
  freight_type: string;
  departure_country: string;
  recipient_country: string;
  weight?: string;
  full_name: string;
  email: string;
  phone?: string;
  company_website?: string;
}

/**
 * Check if the backend API server is online
 */
export async function checkBackendHealth(): Promise<{ online: boolean; databaseConnected: boolean }> {
  try {
    const res = await fetch(`${API_BASE_URL}/health`, { method: 'GET', signal: AbortSignal.timeout(2500) });
    if (!res.ok) return { online: false, databaseConnected: false };
    const data = await res.json();
    return {
      online: true,
      databaseConnected: data.database?.connected || false,
    };
  } catch (error) {
    return { online: false, databaseConnected: false };
  }
}

/**
 * Fetch parcel record by tracking number from PostgreSQL backend
 */
export async function fetchParcelFromDb(trackingNumber: string): Promise<DatabaseParcel | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/tracking/${encodeURIComponent(trackingNumber)}`, {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    return data.parcel || null;
  } catch (error) {
    console.warn('[API Client] Backend unreachable, falling back to local dataset:', error);
    return null;
  }
}

/**
 * Submit inbound quotation request to PostgreSQL quotes table
 */
export async function submitQuoteToDb(quote: DatabaseQuote): Promise<{ success: boolean; reference?: string; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/quotes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(quote),
      signal: AbortSignal.timeout(5000),
    });

    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data.error || 'Submission failed' };
    }

    return {
      success: true,
      reference: data.quote?.reference_number,
    };
  } catch (error) {
    console.warn('[API Client] Backend quote submission failed, generating local reference:', error);
    // Graceful offline simulated reference
    const offlineRef = `TGL-QT-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    return {
      success: true,
      reference: offlineRef,
    };
  }
}
