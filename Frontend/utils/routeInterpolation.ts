/**
 * ==============================================================================
 * TransGlobe-Logistics
 * Geodesic Route Interpolation Utility (/utils/routeInterpolation.ts)
 * ==============================================================================
 * Implements ETA-driven spherical linear interpolation (slerp) along great-circle
 * routes for real-time aircraft, vessel, and multimodal container positioning.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Robust timestamp parser supporting ISO strings, dates, Unix timestamps,
 * and relative duration strings (e.g., "In 3 Business Days", "In 48 Hours").
 */
export function parseTimestamp(value: any, baseMs: number = Date.now()): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  // Handle numeric epoch timestamps
  if (typeof value === 'number') {
    if (isNaN(value)) return null;
    return value > 1e11 ? value : value * 1000;
  }

  const str = String(value).trim();
  if (!str) return null;

  // Match relative duration expressions
  const bizDaysMatch = str.match(/in\s+(\d+)\s*(?:business\s*)?days?/i);
  if (bizDaysMatch) {
    const days = parseInt(bizDaysMatch[1], 10);
    const d = new Date(baseMs);
    let added = 0;
    while (added < days) {
      d.setDate(d.getDate() + 1);
      const dayOfWeek = d.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        added++;
      }
    }
    return d.getTime();
  }

  const daysMatch = str.match(/in\s+(\d+)\s*days?/i);
  if (daysMatch) {
    const days = parseInt(daysMatch[1], 10);
    return baseMs + days * 24 * 60 * 60 * 1000;
  }

  const hoursMatch = str.match(/in\s+(\d+)\s*hours?/i);
  if (hoursMatch) {
    const hours = parseInt(hoursMatch[1], 10);
    return baseMs + hours * 60 * 60 * 1000;
  }

  const weeksMatch = str.match(/in\s+(\d+)\s*weeks?/i);
  if (weeksMatch) {
    const weeks = parseInt(weeksMatch[1], 10);
    return baseMs + weeks * 7 * 24 * 60 * 60 * 1000;
  }

  // Standard date parsing
  const parsed = Date.parse(str);
  if (!isNaN(parsed)) {
    return parsed;
  }

  return null;
}

/**
 * Spherical Linear Interpolation (slerp) along the Earth's great-circle arc.
 * Maps coordinates to 3D Cartesian space on a unit sphere to prevent pole
 * distortion and wrap-around longitude discontinuities.
 */
export function slerp(p1: LatLng, p2: LatLng, t: number): LatLng {
  if (t <= 0) return { lat: p1.lat, lng: p1.lng };
  if (t >= 1) return { lat: p2.lat, lng: p2.lng };

  const toRad = Math.PI / 180;
  const toDeg = 180 / Math.PI;

  const phi1 = p1.lat * toRad;
  const lambda1 = p1.lng * toRad;
  const phi2 = p2.lat * toRad;
  const lambda2 = p2.lng * toRad;

  // Convert to 3D Cartesian coordinates on unit sphere
  const x1 = Math.cos(phi1) * Math.cos(lambda1);
  const y1 = Math.cos(phi1) * Math.sin(lambda1);
  const z1 = Math.sin(phi1);

  const x2 = Math.cos(phi2) * Math.cos(lambda2);
  const y2 = Math.cos(phi2) * Math.sin(lambda2);
  const z2 = Math.sin(phi2);

  // Dot product clamped to [-1, 1]
  let dot = x1 * x2 + y1 * y2 + z1 * z2;
  dot = Math.max(-1, Math.min(1, dot));

  const omega = Math.acos(dot);

  // Fall back to linear interpolation if coordinates are virtually identical
  if (Math.abs(omega) < 1e-6 || Math.sin(omega) === 0) {
    return {
      lat: p1.lat + (p2.lat - p1.lat) * t,
      lng: p1.lng + (p2.lng - p1.lng) * t,
    };
  }

  const sinOmega = Math.sin(omega);
  const a = Math.sin((1 - t) * omega) / sinOmega;
  const b = Math.sin(t * omega) / sinOmega;

  const x = a * x1 + b * x2;
  const y = a * y1 + b * y2;
  const z = a * z1 + b * z2;

  const r = Math.sqrt(x * x + y * y + z * z);
  const lat = Math.asin(Math.max(-1, Math.min(1, z / r))) * toDeg;
  const lng = Math.atan2(y, x) * toDeg;

  return { lat, lng };
}

/**
 * Formats an ISO timestamp or fallback date label consistently across
 * the customer tracking page, admin dashboard, and downloadable PDF receipt.
 */
export function formatScheduleTimestamp(
  rawTimestamp?: string | null,
  fallbackText?: string | null
): string {
  if (rawTimestamp) {
    const d = new Date(rawTimestamp);
    if (!isNaN(d.getTime())) {
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  const fb = fallbackText ? String(fallbackText).trim() : '';
  if (fb && fb !== '—' && fb !== '-' && fb.toLowerCase() !== 'pending schedule') {
    return fb;
  }
  return 'Pending Schedule';
}

/**
 * Calculates the current real-time progress fraction (0.0 to 1.0) of a shipment.
 */
export function calculateLiveProgress(parcel: any, now: number = Date.now()): number {
  if (!parcel) return 0;

  const rawStatus = (parcel.status || '').toString().trim().toLowerCase();
  const isDelivered = rawStatus === 'delivered' || (rawStatus.includes('deliver') && !rawStatus.includes('out'));
  if (isDelivered) {
    return 1;
  }

  const rawStoredProgress = parcel.progress_percent ?? parcel.progressPercent;
  const hasStoredProgress =
    rawStoredProgress !== undefined &&
    rawStoredProgress !== null &&
    String(rawStoredProgress).trim() !== '' &&
    Number.isFinite(Number(rawStoredProgress));
  const storedFraction = hasStoredProgress
    ? Math.min(1, Math.max(0, Number(rawStoredProgress) / 100))
    : null;

  const getStageFallback = (): number => {
    if (storedFraction !== null && storedFraction > 0) return storedFraction;
    if (rawStatus === 'out for delivery') return 0.8;
    if (rawStatus.includes('hold') || rawStatus.includes('customs') || rawStatus.includes('exception')) return 0.5;
    if (rawStatus === 'in transit') return 0.35;
    if (rawStatus === 'order received' || rawStatus === 'pending') return 0.1;
    return 0;
  };

  const isAutoEtaEnabled = (parcel.auto_eta_enabled ?? parcel.autoEtaEnabled) === true;
  const isManualOverride = (parcel.manual_pin_override ?? parcel.manualPinOverride) === true;
  if (!isAutoEtaEnabled || isManualOverride) {
    return getStageFallback();
  }
  if (rawStatus === 'order received' || rawStatus === 'pending') {
    return 0;
  }
  if (rawStatus !== 'in transit' && rawStatus !== 'out for delivery') {
    return getStageFallback();
  }

  const departureVal =
    parcel.departure_at ??
    parcel.departureAt ??
    parcel.created_at ??
    parcel.createdAt ??
    parcel.departedAt;

  const etaVal =
    parcel.eta_at ??
    parcel.etaAt ??
    parcel.estimated_delivery ??
    parcel.estimatedDelivery ??
    parcel.eta;

  const departureMs = parseTimestamp(departureVal, now) || now;
  const etaMs = parseTimestamp(etaVal, departureMs);

  if (!etaMs || etaMs <= departureMs) {
    return getStageFallback();
  }

  return Math.min(1, Math.max(0, (now - departureMs) / (etaMs - departureMs)));
}

/**
 * Integer route progress percentage (0 to 100) matching calculateLiveProgress.
 */
export function calculateProgressPercent(parcel: any, now: number = Date.now()): number {
  return Math.round(calculateLiveProgress(parcel, now) * 100);
}

/**
 * Core Geodesic Position Interpolator:
 * 1. If 'Delivered', returns destination coordinates.
 * 2. If manual_pin_override is true, returns stored manual coordinates regardless of time.
 * 3. If 'Order Received' or 'Pending', returns origin coordinates.
 * 4. If paused/held ('On Hold', 'Customs Hold', 'Exception', etc.), freezes at stored coordinates.
 * 5. Only interpolates along ETA when status is 'In Transit' or 'Out for Delivery' and manual_pin_override is false.
 */
export function calculateLivePosition(parcel: any, now: number = Date.now()): LatLng {
  if (!parcel) {
    return { lat: 0, lng: 0 };
  }

  // 1. Resolve coordinates across camelCase, snake_case, and nested structure
  const rawDestLat = parcel.dest_lat ?? parcel.destLat ?? parcel.destination?.lat;
  const rawDestLng = parcel.dest_lng ?? parcel.destLng ?? parcel.destination?.lng;
  const hasDest =
    rawDestLat !== undefined &&
    rawDestLat !== null &&
    !isNaN(Number(rawDestLat)) &&
    rawDestLng !== undefined &&
    rawDestLng !== null &&
    !isNaN(Number(rawDestLng));
  const destLat = hasDest ? Number(rawDestLat) : 0;
  const destLng = hasDest ? Number(rawDestLng) : 0;

  const rawOriginLat = parcel.origin_lat ?? parcel.originLat ?? parcel.origin?.lat;
  const rawOriginLng = parcel.origin_lng ?? parcel.originLng ?? parcel.origin?.lng;
  const hasOrigin =
    rawOriginLat !== undefined &&
    rawOriginLat !== null &&
    !isNaN(Number(rawOriginLat)) &&
    rawOriginLng !== undefined &&
    rawOriginLng !== null &&
    !isNaN(Number(rawOriginLng));
  const originLat = hasOrigin ? Number(rawOriginLat) : destLat;
  const originLng = hasOrigin ? Number(rawOriginLng) : destLng;

  // 1b. Resolve manual coordinate values explicitly
  const rawExplicitCurrentLat = parcel.current_lat ?? parcel.currentLat ?? parcel.currentLocation?.lat;
  const rawExplicitCurrentLng = parcel.current_lng ?? parcel.currentLng ?? parcel.currentLocation?.lng;
  const hasExplicitCurrent =
    rawExplicitCurrentLat !== undefined &&
    rawExplicitCurrentLat !== null &&
    !isNaN(Number(rawExplicitCurrentLat)) &&
    rawExplicitCurrentLng !== undefined &&
    rawExplicitCurrentLng !== null &&
    !isNaN(Number(rawExplicitCurrentLng));

  const rawCurrentLat = rawExplicitCurrentLat ?? originLat;
  const rawCurrentLng = rawExplicitCurrentLng ?? originLng;
  const currentLat = Number(rawCurrentLat ?? originLat);
  const currentLng = Number(rawCurrentLng ?? originLng);

  // 2. Status & auto_eta_enabled inspection
  const status = (parcel.status || '').toString().trim().toLowerCase();
  const isDelivered = status === 'delivered' || (status.includes('deliver') && !status.includes('out'));

  // Priority 1: If Delivered -> return destination coordinates
  if (isDelivered) {
    if (hasDest) {
      return { lat: destLat, lng: destLng };
    }
    return { lat: currentLat, lng: currentLng };
  }

  // Priority 2: Strict Auto-ETA gate — never interpolate unless auto_eta_enabled === true
  const isAutoEtaEnabled = (parcel.auto_eta_enabled ?? parcel.autoEtaEnabled) === true;
  const isManualOverride = (parcel.manual_pin_override ?? parcel.manualPinOverride) === true;
  if (!isAutoEtaEnabled || isManualOverride) {
    if (hasExplicitCurrent) {
      return { lat: Number(rawExplicitCurrentLat), lng: Number(rawExplicitCurrentLng) };
    }
    if (hasOrigin) {
      return { lat: originLat, lng: originLng };
    }
    return { lat: currentLat, lng: currentLng };
  }

  // Priority 3: If Order Received or Pending -> stay at origin
  if (status === 'order received' || status === 'pending') {
    if (hasOrigin) {
      return { lat: originLat, lng: originLng };
    }
    return { lat: currentLat, lng: currentLng };
  }

  // Priority 4: Only interpolate when status is strictly 'In Transit' or 'Out for Delivery'
  // Paused states ('On Hold', 'Customs Hold', 'On Hold / Customs', 'Exception', etc.) stay frozen at stored coordinates
  const isActiveTransit = status === 'in transit' || status === 'out for delivery';
  if (!isActiveTransit) {
    return { lat: currentLat, lng: currentLng };
  }

  // 3. Timestamps inspection
  const departureVal =
    parcel.departure_at ??
    parcel.departureAt ??
    parcel.created_at ??
    parcel.createdAt ??
    parcel.departedAt;

  const etaVal =
    parcel.eta_at ??
    parcel.etaAt ??
    parcel.estimated_delivery ??
    parcel.estimatedDelivery ??
    parcel.eta;

  const departureMs = parseTimestamp(departureVal, now) || parseTimestamp(parcel.created_at, now);
  const etaMs = parseTimestamp(etaVal, departureMs || now);

  // Fallback if missing destination or timestamps
  if (!departureMs || !etaMs || etaMs <= departureMs || !hasDest) {
    return { lat: currentLat, lng: currentLng };
  }

  // 4. Clamped progress computation
  const t = Math.min(1, Math.max(0, (now - departureMs) / (etaMs - departureMs)));

  if (t <= 0) {
    return { lat: originLat, lng: originLng };
  }
  if (t >= 1) {
    return { lat: destLat, lng: destLng };
  }

  // 5. Great-circle spherical linear interpolation
  return slerp({ lat: originLat, lng: originLng }, { lat: destLat, lng: destLng }, t);
}

/**
 * Interpolates a position along a coordinate polyline by arc-length fraction [0, 1].
 * Keeps Ground/Ocean markers aligned directly on highway/maritime geometry when Auto-ETA is ON.
 */
export function interpolateAlongPolyline(
  coords: [number, number][],
  fraction: number
): LatLng | null {
  if (!Array.isArray(coords) || coords.length === 0) return null;
  if (coords.length === 1 || fraction <= 0) {
    return { lat: coords[0][0], lng: coords[0][1] };
  }
  if (fraction >= 1) {
    const last = coords[coords.length - 1];
    return { lat: last[0], lng: last[1] };
  }

  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < coords.length - 1; i++) {
    const dLat = coords[i + 1][0] - coords[i][0];
    const dLng = coords[i + 1][1] - coords[i][1];
    const len = Math.sqrt(dLat * dLat + dLng * dLng);
    segLens.push(len);
    totalLen += len;
  }

  if (totalLen <= 1e-9) {
    return { lat: coords[0][0], lng: coords[0][1] };
  }

  const targetDist = Math.min(1, Math.max(0, fraction)) * totalLen;
  let accum = 0;
  for (let i = 0; i < segLens.length; i++) {
    const segLen = segLens[i];
    if (accum + segLen >= targetDist && segLen > 0) {
      const localT = (targetDist - accum) / segLen;
      return {
        lat: coords[i][0] + (coords[i + 1][0] - coords[i][0]) * localT,
        lng: coords[i][1] + (coords[i + 1][1] - coords[i][1]) * localT,
      };
    }
    accum += segLen;
  }

  const tail = coords[coords.length - 1];
  return { lat: tail[0], lng: tail[1] };
}

export default calculateLivePosition;
