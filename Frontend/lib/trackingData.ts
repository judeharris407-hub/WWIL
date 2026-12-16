export interface Checkpoint {
  time: string;
  location: string;
  title: string;
  detail: string;
  completed: boolean;
}

export interface PackageItem {
  id?: string | number;
  description?: string;
  quantity?: string | number;
  packageType?: string;
  weight?: string;
  dimensions?: string;
  volume?: string;
  reference?: string;
}

export interface Shipment {
  id: string;
  dbId?: number;
  type: 'Air' | 'Ocean' | 'Ground';
  transportMode?: string;
  carrier: string;
  conveyance: string;
  referenceNo?: string;
  senderName?: string;
  senderCompany?: string;
  senderAddress?: string;
  senderPhone?: string;
  senderEmail?: string;
  receiverName?: string;
  receiverCompany?: string;
  receiverAddress?: string;
  recipientPhone?: string;
  recipientEmail?: string;
  description?: string;
  quantity?: string | number;
  dimensions?: string;
  volumeCbm?: string;
  volumetricWeight?: string;
  paymentMode?: string;
  totalFreight?: number | null;
  currency?: string;
  remarks?: string;
  packages?: PackageItem[];
  origin: {
    name: string;
    portCode: string;
    country: string;
    lat: number;
    lng: number;
  };
  destination: {
    name: string;
    portCode: string;
    country: string;
    lat: number;
    lng: number;
  };
  currentLocation: {
    name: string;
    lat: number;
    lng: number;
  };
  manual_pin_override?: boolean;
  auto_eta_enabled?: boolean;
  status: 'Order Received' | 'In Transit' | 'On Hold / Customs' | 'Out for Delivery' | 'Delivered';
  statusStep: 1 | 2 | 3 | 4 | 5; // 1: Order Received, 2: In Transit, 3: On Hold/Customs, 4: Out for Delivery, 5: Delivered
  eta: string;
  departedAt: string;
  departure_at?: string;
  eta_at?: string;
  progress_percent?: number | null;
  pieces: string;
  weight: string;
  serviceLevel: string;
  routeCoordinates: [number, number][];
  checkpoints: Checkpoint[];
  lastUpdated?: string;
}

// Zero hardcoded mock parcels — live PostgreSQL is the sole source of truth
export const mockShipments: Record<string, Shipment> = {};

const STORAGE_KEY = 'transglobe_enterprise_shipments_v1';

// Safe LocalStorage getter
export function getStoredShipments(): Record<string, Shipment> {
  if (typeof window === 'undefined') {
    return {};
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    return parsed || {};
  } catch (err) {
    console.warn('Error reading from localStorage:', err);
    return {};
  }
}

// Safe LocalStorage setter
export function saveAllShipments(shipments: Record<string, Shipment>) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(shipments));
    window.dispatchEvent(new CustomEvent('wwil:shipments-updated', { detail: shipments }));
  } catch (err) {
    console.error('Error saving shipments to localStorage:', err);
  }
}

// Retrieve single shipment from local storage (or null if not stored)
export function getShipmentById(id: string): Shipment | null {
  if (!id) return null;
  const normalizedId = id.trim().toUpperCase();
  const all = getStoredShipments();

  if (all[normalizedId]) {
    return all[normalizedId];
  }

  return null;
}

// Add or update a shipment in storage
export function upsertShipment(shipment: Shipment): void {
  const current = getStoredShipments();
  current[shipment.id] = {
    ...shipment,
    lastUpdated: new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
  saveAllShipments(current);
}

// Update specific shipment status
export function updateShipmentStatus(
  id: string,
  newStatus: Shipment['status'],
  notes?: string
): Shipment | null {
  const current = getStoredShipments();
  if (!current[id]) return null;

  const target = current[id];
  let statusStep: Shipment['statusStep'] = 1;

  if (newStatus === 'Order Received') statusStep = 1;
  else if (newStatus === 'In Transit') statusStep = 2;
  else if (newStatus === 'On Hold / Customs') statusStep = 3;
  else if (newStatus === 'Out for Delivery') statusStep = 4;
  else if (newStatus === 'Delivered') statusStep = 5;

  const newCheckpoint: Checkpoint = {
    time: new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    location: target.currentLocation.name,
    title: `Status: ${newStatus}`,
    detail: notes || `Shipment progression transitioned to ${newStatus}.`,
    completed: true,
  };

  const updated: Shipment = {
    ...target,
    status: newStatus,
    statusStep,
    checkpoints: [...target.checkpoints, newCheckpoint],
    lastUpdated: 'Just now',
  };

  upsertShipment(updated);
  return updated;
}

// Update shipment transport mode
export function updateShipmentMode(
  id: string,
  newMode: Shipment['type']
): Shipment | null {
  const current = getStoredShipments();
  if (!current[id]) return null;

  const target = current[id];
  const updated: Shipment = {
    ...target,
    type: newMode,
    lastUpdated: 'Just now',
  };

  upsertShipment(updated);
  return updated;
}

// Update shipment current live location
export function updateShipmentLocation(
  id: string,
  lat: number,
  lng: number,
  locationName: string,
  checkpointTitle = 'Waypoint Checkpoint',
  checkpointDetail = 'Position verified and recorded by TransGlobe operations controller.'
): Shipment | null {
  const current = getStoredShipments();
  if (!current[id]) return null;

  const target = current[id];

  const newCheckpoint: Checkpoint = {
    time: new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    location: locationName,
    title: checkpointTitle,
    detail: checkpointDetail,
    completed: true,
  };

  const updated: Shipment = {
    ...target,
    currentLocation: {
      name: locationName,
      lat,
      lng,
    },
    manual_pin_override: true,
    auto_eta_enabled: false,
    routeCoordinates: [
      [target.origin.lat, target.origin.lng],
      [lat, lng],
      [target.destination.lat, target.destination.lng],
    ],
    checkpoints: [...target.checkpoints, newCheckpoint],
    lastUpdated: 'Just now',
  };

  upsertShipment(updated);
  return updated;
}

// Toggle Auto-ETA interpolation mode in local storage
export function setShipmentAutoEta(id: string, enabled: boolean): Shipment | null {
  const current = getStoredShipments();
  if (!current[id]) return null;

  const target = current[id];
  const newCheckpoint: Checkpoint = {
    time: new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    location: target.currentLocation.name,
    title: enabled ? 'Auto-ETA Telemetry Enabled' : 'Manual Pin Control Enabled',
    detail: enabled
      ? 'Automatic ETA geodesic interpolation turned ON.'
      : 'Automatic ETA interpolation turned OFF; pin locked under manual control.',
    completed: true,
  };

  const updated: Shipment = {
    ...target,
    auto_eta_enabled: enabled,
    manual_pin_override: !enabled,
    checkpoints: [...target.checkpoints, newCheckpoint],
    lastUpdated: 'Just now',
  };

  upsertShipment(updated);
  return updated;
}

// Clear manual pin override to re-enable automatic ETA interpolation
export function resetShipmentAutoEta(id: string): Shipment | null {
  return setShipmentAutoEta(id, true);
}

// Append custom checkpoint
export function appendCheckpoint(
  id: string,
  checkpoint: Checkpoint,
  lat?: number,
  lng?: number
): Shipment | null {
  const current = getStoredShipments();
  if (!current[id]) return null;

  const target = current[id];
  const updated: Shipment = {
    ...target,
    checkpoints: [...target.checkpoints, checkpoint],
    lastUpdated: 'Just now',
  };

  if (lat !== undefined && lng !== undefined) {
    updated.currentLocation = {
      name: checkpoint.location,
      lat,
      lng,
    };
    updated.routeCoordinates = [...target.routeCoordinates, [lat, lng]];
  }

  upsertShipment(updated);
  return updated;
}

// Delete shipment
export function deleteShipment(id: string): void {
  const current = getStoredShipments();
  delete current[id];
  saveAllShipments(current);
}

// Reset shipments to factory defaults
export function resetShipmentsToDefault(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new CustomEvent('wwil:shipments-updated', { detail: {} }));
}

/**
 * Transforms a backend PostgreSQL parcel record into the frontend Shipment model
 */
export function transformBackendParcelToShipment(parcel: any): Shipment {
  const originLat = parcel.origin_lat !== undefined && parcel.origin_lat !== null && !isNaN(Number(parcel.origin_lat))
    ? Number(parcel.origin_lat)
    : 50.0;
  const originLng = parcel.origin_lng !== undefined && parcel.origin_lng !== null && !isNaN(Number(parcel.origin_lng))
    ? Number(parcel.origin_lng)
    : 8.0;
  const destLat = parcel.dest_lat !== undefined && parcel.dest_lat !== null && !isNaN(Number(parcel.dest_lat))
    ? Number(parcel.dest_lat)
    : 40.0;
  const destLng = parcel.dest_lng !== undefined && parcel.dest_lng !== null && !isNaN(Number(parcel.dest_lng))
    ? Number(parcel.dest_lng)
    : -74.0;
  const currentLat = parcel.current_lat !== undefined && parcel.current_lat !== null && !isNaN(Number(parcel.current_lat))
    ? Number(parcel.current_lat)
    : originLat;
  const currentLng = parcel.current_lng !== undefined && parcel.current_lng !== null && !isNaN(Number(parcel.current_lng))
    ? Number(parcel.current_lng)
    : originLng;

  // Determine transport type
  let type: Shipment['type'] = 'Air';
  const modeStr = (parcel.transport_mode || '').toLowerCase();
  if (modeStr.includes('ocean') || modeStr.includes('sea') || modeStr.includes('vessel') || modeStr.includes('ship')) {
    type = 'Ocean';
  } else if (modeStr.includes('ground') || modeStr.includes('truck') || modeStr.includes('road') || modeStr.includes('rail')) {
    type = 'Ground';
  }

  // Determine status & statusStep
  let status: Shipment['status'] = 'Order Received';
  let statusStep: Shipment['statusStep'] = 1;

  const rawStatus = (parcel.status || '').toLowerCase();
  if (rawStatus.includes('deliver') && !rawStatus.includes('out')) {
    status = 'Delivered';
    statusStep = 5;
  } else if (rawStatus.includes('out for delivery')) {
    status = 'Out for Delivery';
    statusStep = 4;
  } else if (rawStatus.includes('hold') || rawStatus.includes('customs')) {
    status = 'On Hold / Customs';
    statusStep = 3;
  } else if (rawStatus.includes('transit')) {
    status = 'In Transit';
    statusStep = 2;
  } else {
    status = 'Order Received';
    statusStep = 1;
  }

  // Checkpoints parsing
  const historyList = Array.isArray(parcel.history) 
    ? parcel.history 
    : Array.isArray(parcel.audit_log) 
    ? parcel.audit_log 
    : [];
  const checkpoints: Checkpoint[] = historyList.map((h: any, index: number) => ({
    time: h.timestamp ? new Date(h.timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) : `Milestone ${index + 1}`,
    location: h.location_name || 'Terminal Waypoint',
    title: h.status || 'Checkpoint Event',
    detail: h.notes || 'Status confirmed in TransGlobe global tracking system.',
    completed: true,
  }));

  // Route Coordinates
  let routeCoordinates: [number, number][] = [
    [originLat, originLng],
    [destLat, destLng],
  ];
  if (historyList.length > 0) {
    const waypointCoords: [number, number][] = historyList
      .filter((h: any) => h.latitude && h.longitude)
      .map((h: any) => [Number(h.latitude), Number(h.longitude)] as [number, number]);
    if (waypointCoords.length > 0) {
      routeCoordinates = [
        [originLat, originLng],
        ...waypointCoords,
        [destLat, destLng],
      ];
    }
  }

  const rawPackages = Array.isArray(parcel.packages)
    ? parcel.packages
    : Array.isArray(parcel.items)
    ? parcel.items
    : Array.isArray(parcel.cargo_items)
    ? parcel.cargo_items
    : undefined;

  const packages: PackageItem[] | undefined = rawPackages
    ? rawPackages.map((pkg: any, idx: number) => ({
        id: pkg.id ?? idx + 1,
        description: pkg.description || pkg.name || pkg.cargo || undefined,
        quantity: pkg.quantity ?? pkg.qty ?? pkg.pieces ?? undefined,
        packageType: pkg.package_type || pkg.packageType || pkg.type || undefined,
        weight: pkg.weight || (pkg.weight_kg ? `${pkg.weight_kg} kg` : undefined),
        dimensions: pkg.dimensions || pkg.dims || undefined,
        volume: pkg.volume || (pkg.volume_cbm ? `${pkg.volume_cbm} m³` : undefined),
        reference: pkg.reference || pkg.sku || undefined,
      }))
    : undefined;

  const departureRaw = parcel.departure_at || parcel.departureAt || parcel.pickup_date || parcel.pickupDate || parcel.created_at;
  const formattedDeparture = departureRaw && !isNaN(new Date(departureRaw).getTime())
    ? new Date(departureRaw).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Recent Dispatch';

  const rawWeight = parcel.weight_kg ?? parcel.weightKg ?? parcel.weight;
  const formattedWeight = rawWeight !== undefined && rawWeight !== null && String(rawWeight).trim() !== ''
    ? (String(rawWeight).toLowerCase().includes('kg') || String(rawWeight).toLowerCase().includes('lb')
        ? String(rawWeight).trim()
        : `${String(rawWeight).trim()} kg`)
    : '—';

  const rawVolume = parcel.volume_cbm ?? parcel.volumeCbm ?? parcel.volume;
  const formattedVolume = rawVolume !== undefined && rawVolume !== null && String(rawVolume).trim() !== ''
    ? (String(rawVolume).toLowerCase().includes('cbm') || String(rawVolume).includes('m³') || String(rawVolume).includes('m3')
        ? String(rawVolume).trim()
        : `${String(rawVolume).trim()} m³`)
    : undefined;

  const originAddressStr = parcel.origin_address || parcel.originAddress || 'Origin Terminal';
  const destAddressStr = parcel.destination_address || parcel.destinationAddress || 'Destination Terminal';

  const rawTotalFreight = parcel.total_freight ?? parcel.totalFreight ?? parcel.amount;
  const parsedTotalFreight =
    rawTotalFreight !== undefined && rawTotalFreight !== null && String(rawTotalFreight).trim() !== ''
      ? Number(String(rawTotalFreight).replace(/[^0-9.-]/g, ''))
      : NaN;
  const resolvedTotalFreight = Number.isFinite(parsedTotalFreight) ? parsedTotalFreight : null;
  const resolvedCurrency = (parcel.currency || 'USD').toString().trim().toUpperCase();

  const trackingIdStr = String(parcel.tracking_number || parcel.trackingNumber || '').trim().toUpperCase();
  const cleanEmailField = (val: unknown): string | undefined => {
    if (!val || typeof val !== 'string') return undefined;
    const trimmed = val.trim();
    if (!trimmed || (trackingIdStr && trimmed.toUpperCase() === trackingIdStr)) return undefined;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : undefined;
  };

  return {
    id: parcel.tracking_number || parcel.trackingNumber,
    dbId: parcel.id,
    type,
    transportMode: parcel.transport_mode || parcel.transportMode || `${type} Freight`,
    carrier: parcel.carrier_name || parcel.carrierName || parcel.carrier || (type === 'Air' ? 'TransGlobe Air Express Alliance' : type === 'Ocean' ? 'TransGlobe Ocean Liner Alliance' : 'TransGlobe Overland Freight Network'),
    conveyance: parcel.vessel_or_flight || parcel.vesselOrFlight || parcel.conveyance || (type === 'Air' ? 'Flight TG-904 (Cargo Charter)' : type === 'Ocean' ? 'Vessel MAERSK (Voyage 2608W)' : 'Freight EV-Semi Unit #TX-4890'),
    referenceNo: parcel.reference_number || parcel.referenceNumber || parcel.reference_no || parcel.waybill_number || parcel.awb_number || parcel.bol_number || undefined,
    senderName: parcel.sender_name || parcel.senderName,
    senderCompany: parcel.sender_company || parcel.senderCompany || undefined,
    senderAddress: parcel.sender_address || parcel.senderAddress || originAddressStr,
    senderPhone: parcel.sender_phone || parcel.senderPhone || undefined,
    senderEmail: cleanEmailField(parcel.sender_email || parcel.senderEmail),
    receiverName: parcel.recipient_name || parcel.recipientName || parcel.receiver_name || parcel.receiverName,
    receiverCompany: parcel.recipient_company || parcel.recipientCompany || parcel.receiver_company || parcel.receiverCompany || undefined,
    receiverAddress: parcel.recipient_address || parcel.recipientAddress || parcel.receiver_address || parcel.receiverAddress || destAddressStr,
    recipientPhone: parcel.recipient_phone || parcel.recipientPhone || parcel.receiver_phone || parcel.receiverPhone || undefined,
    recipientEmail: cleanEmailField(parcel.recipient_email || parcel.recipientEmail || parcel.receiver_email || parcel.receiverEmail),
    description: parcel.description || parcel.package_description || parcel.packageDescription || parcel.cargo_description || undefined,
    quantity: parcel.quantity ?? parcel.total_pieces ?? parcel.package_count ?? parcel.pieces ?? undefined,
    dimensions: parcel.dimensions || parcel.package_dimensions || undefined,
    volumeCbm: formattedVolume,
    volumetricWeight: parcel.volumetric_weight || parcel.volumetricWeight || undefined,
    paymentMode: parcel.payment_mode || parcel.paymentMode || parcel.payment_method || parcel.freight_terms || parcel.incoterms || undefined,
    totalFreight: resolvedTotalFreight,
    currency: resolvedCurrency,
    remarks: parcel.remarks || parcel.comments || parcel.special_instructions || parcel.notes || undefined,
    packages,
    origin: {
      name: originAddressStr,
      portCode: (originAddressStr.match(/\b([A-Z]{3,4})\b/) || [null, 'HUB'])[1] || 'HUB',
      country: originAddressStr.split(',').pop()?.trim() || 'Global',
      lat: originLat,
      lng: originLng,
    },
    destination: {
      name: destAddressStr,
      portCode: (destAddressStr.match(/\b([A-Z]{3,4})\b/) || [null, 'HUB'])[1] || 'HUB',
      country: destAddressStr.split(',').pop()?.trim() || 'Global',
      lat: destLat,
      lng: destLng,
    },
    currentLocation: {
      name: parcel.current_location_name || parcel.currentLocationName || originAddressStr,
      lat: currentLat,
      lng: currentLng,
    },
    manual_pin_override: Boolean(parcel.manual_pin_override ?? parcel.manualPinOverride),
    auto_eta_enabled: (parcel.auto_eta_enabled ?? parcel.autoEtaEnabled) === true,
    status,
    statusStep,
    eta: parcel.eta_at && !isNaN(new Date(parcel.eta_at).getTime())
      ? new Date(parcel.eta_at).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : (parcel.estimated_delivery || parcel.estimatedDelivery || parcel.eta || 'Pending Schedule'),
    departedAt: formattedDeparture,
    departure_at: parcel.departure_at || parcel.departureAt || parcel.created_at,
    eta_at: parcel.eta_at || parcel.etaAt || undefined,
    progress_percent:
      parcel.progress_percent !== undefined && parcel.progress_percent !== null && !isNaN(Number(parcel.progress_percent))
        ? Number(parcel.progress_percent)
        : null,
    pieces: parcel.pieces && String(parcel.pieces).trim() !== ''
      ? String(parcel.pieces).trim()
      : (parcel.quantity ? `${parcel.quantity} Units` : '—'),
    weight: formattedWeight,
    serviceLevel: parcel.service_level || parcel.serviceLevel || (type === 'Air' ? 'Guaranteed Priority Air Freight' : type === 'Ocean' ? 'Guaranteed Ocean Liner FCL' : 'Dedicated Interstate Linehaul'),
    routeCoordinates,
    checkpoints: checkpoints.length > 0 ? checkpoints : [
      {
        time: 'Initial Manifest',
        location: originAddressStr,
        title: 'Shipment Manifested',
        detail: 'Consignment entered into TransGlobe international logistics network.',
        completed: true,
      },
    ],
    lastUpdated: parcel.updated_at ? new Date(parcel.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Live Telemetry Active',
  };
}
