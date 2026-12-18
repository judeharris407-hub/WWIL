/**
 * ==============================================================================
 * Worldwide International Logistics (WWIL)
 * Parcel Management Routes (/routes/parcels.js)
 * ==============================================================================
 * Endpoints:
 * - POST  /api/parcels          (Create new shipment record & initial audit log)
 * - PUT   /api/parcels/:id      (Update existing shipment details/status/mode)
 * - PATCH /api/parcels/:id/location (Live map position adjustments & audit log)
 * - GET   /api/parcels          (List consignments)
 * - DELETE /api/parcels/:id     (Delete consignment)
 */

const express = require('express');
const pool = require('../config/db');
const { verifyAdminToken } = require('../middleware/auth');
const { sendShipmentCreatedEmail, sendStatusUpdateEmail } = require('../services/emailService');
const { validateBody, createParcelSchema, patchLocationSchema, updateParcelSchema } = require('../middleware/validators');

/**
 * Look up a parcel by numeric database ID or tracking number
 */
async function findParcelByIdOrTracking(client, idOrTracking) {
  const raw = String(idOrTracking || '').trim();
  if (/^\d+$/.test(raw)) {
    return client.query('SELECT * FROM parcels WHERE id = $1 LIMIT 1', [Number(raw)]);
  }
  return client.query(
    'SELECT * FROM parcels WHERE UPPER(TRIM(tracking_number)) = UPPER(TRIM($1)) LIMIT 1',
    [raw]
  );
}

/**
 * Robust helper to convert ETA string or duration to an ISO timestamp
 */
function parseEtaToTimestamp(etaInput, departureDate = new Date()) {
  if (!etaInput) {
    const d = new Date(departureDate);
    d.setDate(d.getDate() + 3);
    return d.toISOString();
  }

  const str = String(etaInput).trim();

  // Match relative expressions like "In 3 Business Days", "In 5 Days", "In 48 Hours"
  const bizDaysMatch = str.match(/in\s+(\d+)\s*(?:business\s*)?days?/i);
  if (bizDaysMatch) {
    const days = parseInt(bizDaysMatch[1], 10);
    const d = new Date(departureDate);
    let added = 0;
    while (added < days) {
      d.setDate(d.getDate() + 1);
      const dayOfWeek = d.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        added++;
      }
    }
    return d.toISOString();
  }

  const hoursMatch = str.match(/in\s+(\d+)\s*hours?/i);
  if (hoursMatch) {
    const hours = parseInt(hoursMatch[1], 10);
    const d = new Date(departureDate);
    d.setHours(d.getHours() + hours);
    return d.toISOString();
  }

  const weeksMatch = str.match(/in\s+(\d+)\s*weeks?/i);
  if (weeksMatch) {
    const weeks = parseInt(weeksMatch[1], 10);
    const d = new Date(departureDate);
    d.setDate(d.getDate() + weeks * 7);
    return d.toISOString();
  }

  // Check direct date parse
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }

  // Default fallback: 3 days after departure
  const fallback = new Date(departureDate);
  fallback.setDate(fallback.getDate() + 3);
  return fallback.toISOString();
}

const router = express.Router();

/**
 * GET /api/parcels
 * List all parcel records (Supports query filters: search, mode, status)
 */
router.get('/', async (req, res) => {
  const { search, mode, status } = req.query;

  try {
    if (typeof pool.ensureSchemaReady === 'function') {
      await pool.ensureSchemaReady();
    }
    res.set('Cache-Control', 'no-store');

    let sql = `
      SELECT 
        p.*,
        (
          SELECT json_build_object(
            'location_name', h.location_name,
            'status', h.status,
            'timestamp', h.timestamp,
            'notes', h.notes
          )
          FROM shipment_history h
          WHERE h.parcel_id = p.id
          ORDER BY h.timestamp DESC
          LIMIT 1
        ) as latest_checkpoint
      FROM parcels p
      WHERE 1=1
    `;

    const params = [];

    if (search) {
      params.push(`%${search.trim()}%`);
      sql += ` AND (
        p.tracking_number ILIKE $${params.length} OR 
        p.sender_name ILIKE $${params.length} OR 
        p.recipient_name ILIKE $${params.length} OR 
        p.origin_address ILIKE $${params.length} OR 
        p.destination_address ILIKE $${params.length}
      )`;
    }

    if (mode && mode !== 'All') {
      params.push(mode);
      sql += ` AND p.transport_mode = $${params.length}`;
    }

    if (status && status !== 'All') {
      params.push(status);
      sql += ` AND p.status = $${params.length}`;
    }

    sql += ' ORDER BY p.created_at DESC';

    const result = await pool.query(sql, params);

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      parcels: result.rows,
    });
  } catch (error) {
    console.error('❌ [Get Parcels Error]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve consignments from the database.',
    });
  }
});

/**
 * POST /api/parcels
 * Create a new shipment record in 'parcels' and append the initial entry to 'shipment_history'
 * Protected by admin authentication
 */
router.post('/', verifyAdminToken, validateBody(createParcelSchema), async (req, res) => {
  const {
    // Standard snake_case
    tracking_number,
    sender_name,
    recipient_name,
    receiver_name,
    origin_address,
    destination_address,
    origin_lat,
    origin_lng,
    dest_lat,
    dest_lng,
    current_lat,
    current_lng,
    transport_mode,
    status = 'Order Received',
    estimated_delivery,
    expected_delivery_date,
    current_location_name,
    weight_kg,
    volume_cbm,
    pieces,
    quantity,
    payment_mode,
    total_freight,
    amount,
    currency,
    remarks,
    comments,
    carrier_name,
    vessel_or_flight,
    sender_phone,
    recipient_phone,
    recipient_email,
    description,
    package_description,

    // camelCase & frontend naming variants
    trackingNumber,
    senderName,
    senderPhone,
    recipientName,
    recipientPhone,
    recipientEmail,
    receiverName,
    originAddress,
    destinationAddress,
    originLat,
    originLng,
    destLat,
    destLng,
    currentLat,
    currentLng,
    transportMode,
    type,
    estimatedDelivery,
    expectedDeliveryDate,
    eta,
    currentLocationName,
    weightKg,
    weight,
    volumeCbm,
    paymentMode,
    totalFreight,
    carrierName,
    carrier,
    vesselOrFlight,
    conveyance,
    packageDescription,
    auto_eta_enabled,
    autoEtaEnabled,
  } = req.body;

  // Normalize camelCase and snake_case inputs
  const resolvedTrackingNumber = (tracking_number || trackingNumber || req.body.id || '').toString().trim().toUpperCase();
  const resolvedSenderName = (sender_name || senderName || '').toString().trim();
  const resolvedRecipientName = (recipient_name || recipientName || receiver_name || receiverName || '').toString().trim();
  const resolvedOriginAddress = (origin_address || originAddress || '').toString().trim();
  const resolvedDestinationAddress = (destination_address || destinationAddress || '').toString().trim();

  let resolvedTransportMode = transport_mode || transportMode || type || 'Air Freight';
  if (resolvedTransportMode === 'Air') resolvedTransportMode = 'Air Freight';
  if (resolvedTransportMode === 'Ocean') resolvedTransportMode = 'Ocean Freight';
  if (resolvedTransportMode === 'Ground') resolvedTransportMode = 'Ground Logistics';

  const resolvedSenderPhone = (sender_phone || senderPhone || null)?.toString?.().trim?.() || null;
  const resolvedRecipientPhone = (recipient_phone || recipientPhone || null)?.toString?.().trim?.() || null;
  const resolvedRecipientEmail = (recipient_email || recipientEmail || null)?.toString?.().trim?.() || null;
  const resolvedDescription = (description || packageDescription || package_description || null)?.toString?.().trim?.() || null;

  const resolvedStatus = status || 'Order Received';
  let resolvedEstimatedDelivery = estimated_delivery || estimatedDelivery || expected_delivery_date || expectedDeliveryDate || eta || null;

  // Origin & destination coordinate defaulting
  let rawOriginLat = origin_lat ?? originLat;
  let rawOriginLng = origin_lng ?? originLng;
  let rawCurrentLat = current_lat ?? currentLat;
  let rawCurrentLng = current_lng ?? currentLng;

  // Default origin_lat/origin_lng to initial current_lat/current_lng if separate origin coordinates aren't provided
  if ((rawOriginLat === undefined || rawOriginLat === null || isNaN(Number(rawOriginLat))) && rawCurrentLat !== undefined && !isNaN(Number(rawCurrentLat))) {
    rawOriginLat = rawCurrentLat;
  }
  if ((rawOriginLng === undefined || rawOriginLng === null || isNaN(Number(rawOriginLng))) && rawCurrentLng !== undefined && !isNaN(Number(rawCurrentLng))) {
    rawOriginLng = rawCurrentLng;
  }

  const resolvedOriginLat = Number(rawOriginLat ?? 0);
  const resolvedOriginLng = Number(rawOriginLng ?? 0);
  const resolvedDestLat = Number(dest_lat ?? destLat ?? 0);
  const resolvedDestLng = Number(dest_lng ?? destLng ?? 0);
  const resolvedCurrentLat = Number(rawCurrentLat ?? resolvedOriginLat);
  const resolvedCurrentLng = Number(rawCurrentLng ?? resolvedOriginLng);

  // Departure & ETA timestamps
  const rawDeparture = req.body.departure_at || req.body.departureAt || req.body.pickup_date || req.body.pickupDate || null;
  const resolvedDepartureAt = (rawDeparture && !isNaN(new Date(rawDeparture).getTime()))
    ? new Date(rawDeparture).toISOString()
    : new Date().toISOString();

  const rawEta = req.body.eta_at || req.body.etaAt || expected_delivery_date || expectedDeliveryDate || null;
  const resolvedEtaAt = (rawEta && !isNaN(new Date(rawEta).getTime()))
    ? new Date(rawEta).toISOString()
    : parseEtaToTimestamp(resolvedEstimatedDelivery, new Date(resolvedDepartureAt));
  if (rawEta && !isNaN(new Date(rawEta).getTime()) && !resolvedEstimatedDelivery) {
    resolvedEstimatedDelivery = new Date(resolvedEtaAt).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  const resolvedCurrentLocationName = (current_location_name || currentLocationName || `${resolvedOriginAddress} Outbound Terminal`).toString().trim();
  const resolvedWeight = (weight_kg || weightKg || weight) ? String(weight_kg || weightKg || weight).trim() : null;
  const resolvedVolume = (volume_cbm || volumeCbm) ? String(volume_cbm || volumeCbm).trim() : null;
  const resolvedPieces = (pieces ?? quantity) !== undefined && (pieces ?? quantity) !== null && String(pieces ?? quantity).trim() !== ''
    ? String(pieces ?? quantity).trim()
    : null;
  const resolvedPaymentMode = (payment_mode || paymentMode || null)?.toString?.().trim?.() || null;
  const rawTotalFreight = total_freight ?? totalFreight ?? amount;
  const cleanedFreight =
    rawTotalFreight !== undefined && rawTotalFreight !== null && String(rawTotalFreight).trim() !== ''
      ? Number(String(rawTotalFreight).replace(/[^0-9.-]/g, ''))
      : NaN;
  const resolvedTotalFreight = Number.isFinite(cleanedFreight) ? cleanedFreight : null;
  const resolvedCurrency = (currency || 'USD').toString().trim().toUpperCase().slice(0, 10) || 'USD';
  const resolvedRemarks = (remarks || comments || null)?.toString?.().trim?.() || null;
  const resolvedCarrier = (carrier_name || carrierName || carrier || 'TransGlobe Global Logistics Network').toString().trim();
  const resolvedConveyance = (vessel_or_flight || vesselOrFlight || conveyance || null)?.toString?.().trim?.() || null;
  const resolvedAutoEtaEnabled = (auto_eta_enabled ?? autoEtaEnabled) === true;
  const resolvedManualPinOverride = false;

  // Input Validation
  if (!resolvedTrackingNumber || !resolvedSenderName || !resolvedRecipientName || !resolvedOriginAddress || !resolvedDestinationAddress || !resolvedTransportMode) {
    return res.status(400).json({
      success: false,
      error: 'Missing required consignment parameters: tracking_number, sender_name, recipient_name (or receiver_name), origin_address, destination_address, and transport_mode are mandatory.',
    });
  }

  const client = await pool.connect();

  try {
    if (typeof pool.ensureSchemaReady === 'function') {
      await pool.ensureSchemaReady();
    }

    // Check if tracking number already exists
    const checkSql = 'SELECT id FROM parcels WHERE LOWER(tracking_number) = LOWER($1) LIMIT 1';
    const checkRes = await client.query(checkSql, [resolvedTrackingNumber]);

    if (checkRes.rows.length > 0) {
      return res.status(409).json({
        success: false,
        error: `Consignment with tracking number "${resolvedTrackingNumber}" already exists.`,
      });
    }

    await client.query('BEGIN');

    // 1. Insert into 'parcels' table
    const insertParcelSql = `
      INSERT INTO parcels (
        tracking_number,
        sender_name,
        recipient_name,
        origin_address,
        destination_address,
        origin_lat,
        origin_lng,
        dest_lat,
        dest_lng,
        current_lat,
        current_lng,
        transport_mode,
        status,
        estimated_delivery,
        departure_at,
        eta_at,
        current_location_name,
        weight_kg,
        volume_cbm,
        pieces,
        payment_mode,
        total_freight,
        currency,
        remarks,
        carrier_name,
        vessel_or_flight,
        sender_phone,
        recipient_phone,
        recipient_email,
        description,
        auto_eta_enabled,
        manual_pin_override
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32)
      RETURNING *
    `;

    const parcelValues = [
      resolvedTrackingNumber,
      resolvedSenderName,
      resolvedRecipientName,
      resolvedOriginAddress,
      resolvedDestinationAddress,
      resolvedOriginLat,
      resolvedOriginLng,
      resolvedDestLat,
      resolvedDestLng,
      resolvedCurrentLat,
      resolvedCurrentLng,
      resolvedTransportMode,
      resolvedStatus,
      resolvedEstimatedDelivery,
      resolvedDepartureAt,
      resolvedEtaAt,
      resolvedCurrentLocationName,
      resolvedWeight,
      resolvedVolume,
      resolvedPieces,
      resolvedPaymentMode,
      resolvedTotalFreight,
      resolvedCurrency,
      resolvedRemarks,
      resolvedCarrier,
      resolvedConveyance,
      resolvedSenderPhone,
      resolvedRecipientPhone,
      resolvedRecipientEmail,
      resolvedDescription,
      resolvedAutoEtaEnabled,
      resolvedManualPinOverride,
    ];

    const parcelResult = await client.query(insertParcelSql, parcelValues);
    const newParcel = parcelResult.rows[0];

    // 2. Insert initial milestone entry into 'shipment_history' table
    const insertHistorySql = `
      INSERT INTO shipment_history (
        parcel_id,
        tracking_number,
        status,
        location_name,
        latitude,
        longitude,
        notes,
        timestamp
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
      RETURNING *
    `;

    const historyValues = [
      newParcel.id,
      newParcel.tracking_number,
      newParcel.status,
      newParcel.origin_address,
      newParcel.origin_lat,
      newParcel.origin_lng,
      'Shipment manifested and registered into TransGlobe international logistics network.',
    ];

    const historyResult = await client.query(insertHistorySql, historyValues);

    await client.query('COMMIT');

    // Asynchronous non-blocking email dispatch (never halts or blocks JSON response)
    sendShipmentCreatedEmail(newParcel).catch((err) => {
      console.warn('[Email Skipped - Non-blocking notice]:', err.message);
    });

    return res.status(201).json({
      success: true,
      message: `Consignment ${newParcel.tracking_number} created successfully.`,
      parcel: newParcel,
      initialHistory: historyResult.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ [Create Parcel Error]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to create parcel consignment in database.',
    });
  } finally {
    client.release();
  }
});

/**
 * PUT / PATCH /api/parcels/:id
 * Update existing shipment details, coordinates, auto_eta_enabled flag, transport mode, or status
 * Protected by admin authentication
 */
async function handleUpdateParcel(req, res) {
  const { id } = req.params;
  const {
    sender_name,
    recipient_name,
    origin_address,
    originAddress,
    destination_address,
    destinationAddress,
    origin_lat,
    originLat,
    origin_lng,
    originLng,
    dest_lat,
    destLat,
    dest_lng,
    destLng,
    current_lat,
    currentLat,
    lat,
    latitude,
    current_lng,
    currentLng,
    lng,
    longitude,
    current_location_name,
    currentLocationName,
    location_name,
    locationName,
    manual_pin_override,
    manualPinOverride,
    auto_eta_enabled,
    autoEtaEnabled,
    transport_mode,
    transportMode,
    status,
    estimated_delivery,
    estimatedDelivery,
    expected_delivery_date,
    expectedDeliveryDate,
    carrier_name,
    carrierName,
    vessel_or_flight,
    vesselOrFlight,
    conveyance,
    weight_kg,
    weightKg,
    volume_cbm,
    volumeCbm,
    pieces,
    quantity,
    payment_mode,
    paymentMode,
    total_freight,
    totalFreight,
    amount,
    currency,
    remarks,
    comments,
    progress_percent,
    sender_phone,
    senderPhone,
    recipient_phone,
    recipientPhone,
    recipient_email,
    recipientEmail,
    description,
    notes,
  } = req.body;

  const resolvedOriginAddress = (origin_address || originAddress || null)?.toString?.().trim?.() || null;
  const resolvedDestinationAddress = (destination_address || destinationAddress || null)?.toString?.().trim?.() || null;
  const parseOptionalCoord = (val) => {
    if (val === undefined || val === null || String(val).trim() === '') return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  };
  const resolvedOriginLat = parseOptionalCoord(origin_lat ?? originLat);
  const resolvedOriginLng = parseOptionalCoord(origin_lng ?? originLng);
  const resolvedDestLat = parseOptionalCoord(dest_lat ?? destLat);
  const resolvedDestLng = parseOptionalCoord(dest_lng ?? destLng);

  const resolvedSenderPhone = (sender_phone || senderPhone || null)?.toString?.().trim?.() || null;
  const resolvedRecipientPhone = (recipient_phone || recipientPhone || null)?.toString?.().trim?.() || null;
  const resolvedRecipientEmail = (recipient_email || recipientEmail || null)?.toString?.().trim?.() || null;
  const resolvedDescription = description || null;
  let resolvedTransportMode = transport_mode || transportMode || null;
  if (resolvedTransportMode === 'Air') resolvedTransportMode = 'Air Freight';
  if (resolvedTransportMode === 'Ocean') resolvedTransportMode = 'Ocean Freight';
  if (resolvedTransportMode === 'Ground') resolvedTransportMode = 'Ground / Road Freight';
  const resolvedCarrierName = (carrier_name || carrierName || null)?.toString?.().trim?.() || null;
  const resolvedVesselOrFlight = (vessel_or_flight || vesselOrFlight || conveyance || null)?.toString?.().trim?.() || null;
  const resolvedWeightKg = (weight_kg ?? weightKg) !== undefined && (weight_kg ?? weightKg) !== null && String(weight_kg ?? weightKg).trim() !== ''
    ? String(weight_kg ?? weightKg).trim()
    : null;
  const resolvedVolumeCbm = (volume_cbm ?? volumeCbm) !== undefined && (volume_cbm ?? volumeCbm) !== null && String(volume_cbm ?? volumeCbm).trim() !== ''
    ? String(volume_cbm ?? volumeCbm).trim()
    : null;
  let resolvedEstimatedDelivery =
    estimated_delivery || estimatedDelivery || expected_delivery_date || expectedDeliveryDate || null;
  const resolvedPieces =
    (pieces ?? quantity) !== undefined && (pieces ?? quantity) !== null && String(pieces ?? quantity).trim() !== ''
      ? String(pieces ?? quantity).trim()
      : null;
  const resolvedPaymentMode = payment_mode ?? paymentMode ?? null;
  const rawUpdateFreight = total_freight ?? totalFreight ?? amount;
  const cleanedUpdateFreight =
    rawUpdateFreight !== undefined && rawUpdateFreight !== null && String(rawUpdateFreight).trim() !== ''
      ? Number(String(rawUpdateFreight).replace(/[^0-9.-]/g, ''))
      : NaN;
  const resolvedTotalFreight = Number.isFinite(cleanedUpdateFreight) ? cleanedUpdateFreight : null;
  const resolvedCurrency = currency ? String(currency).trim().toUpperCase().slice(0, 10) : null;
  const resolvedRemarks = remarks ?? comments ?? null;

  const rawCurrentLat = current_lat ?? currentLat ?? lat ?? latitude;
  const rawCurrentLng = current_lng ?? currentLng ?? lng ?? longitude;
  const hasCurrentCoords =
    rawCurrentLat !== undefined &&
    rawCurrentLat !== null &&
    !isNaN(Number(rawCurrentLat)) &&
    rawCurrentLng !== undefined &&
    rawCurrentLng !== null &&
    !isNaN(Number(rawCurrentLng));
  const resolvedCurrentLat = hasCurrentCoords ? Number(rawCurrentLat) : null;
  const resolvedCurrentLng = hasCurrentCoords ? Number(rawCurrentLng) : null;
  const resolvedCurrentLocationName =
    current_location_name || currentLocationName || location_name || locationName || null;

  const explicitAutoEta =
    auto_eta_enabled !== undefined ? auto_eta_enabled : autoEtaEnabled;
  const explicitOverride =
    manual_pin_override !== undefined ? manual_pin_override : manualPinOverride;

  let resolvedAutoEtaEnabled = null;
  let resolvedManualPinOverride = null;

  if (typeof explicitAutoEta === 'boolean') {
    resolvedAutoEtaEnabled = explicitAutoEta;
    resolvedManualPinOverride = !explicitAutoEta;
  } else if (typeof explicitOverride === 'boolean') {
    resolvedManualPinOverride = explicitOverride;
    resolvedAutoEtaEnabled = !explicitOverride;
  } else if (hasCurrentCoords) {
    resolvedAutoEtaEnabled = false;
    resolvedManualPinOverride = true;
  }

  const rawDeparture = req.body.departure_at || req.body.departureAt || req.body.pickup_date || req.body.pickupDate || null;
  const resolvedDepartureAt = rawDeparture && !isNaN(new Date(rawDeparture).getTime()) ? new Date(rawDeparture).toISOString() : null;

  const rawEta = req.body.eta_at || req.body.etaAt || expected_delivery_date || expectedDeliveryDate || null;
  let resolvedEtaAt = rawEta && !isNaN(new Date(rawEta).getTime()) ? new Date(rawEta).toISOString() : null;

  const client = await pool.connect();

  try {
    if (typeof pool.ensureSchemaReady === 'function') {
      await pool.ensureSchemaReady();
    }

    // 1. Fetch current parcel
    const findRes = await findParcelByIdOrTracking(client, id);

    if (findRes.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: `Parcel with ID ${id} not found.`,
      });
    }

    const existingParcel = findRes.rows[0];
    const statusChanged = Boolean(status && status !== existingParcel.status);
    const locationChanged = Boolean(
      resolvedCurrentLocationName && resolvedCurrentLocationName !== existingParcel.current_location_name
    );
    const modeChanged = Boolean(
      resolvedTransportMode && resolvedTransportMode !== existingParcel.transport_mode
    );
    const originChanged = Boolean(
      (resolvedOriginAddress && resolvedOriginAddress !== existingParcel.origin_address) ||
        (resolvedOriginLat !== null && Math.abs(resolvedOriginLat - Number(existingParcel.origin_lat)) > 1e-6) ||
        (resolvedOriginLng !== null && Math.abs(resolvedOriginLng - Number(existingParcel.origin_lng)) > 1e-6)
    );
    const destChanged = Boolean(
      (resolvedDestinationAddress && resolvedDestinationAddress !== existingParcel.destination_address) ||
        (resolvedDestLat !== null && Math.abs(resolvedDestLat - Number(existingParcel.dest_lat)) > 1e-6) ||
        (resolvedDestLng !== null && Math.abs(resolvedDestLng - Number(existingParcel.dest_lng)) > 1e-6)
    );

    if (!resolvedEtaAt && resolvedEstimatedDelivery) {
      resolvedEtaAt = parseEtaToTimestamp(
        resolvedEstimatedDelivery,
        resolvedDepartureAt ? new Date(resolvedDepartureAt) : new Date(existingParcel.departure_at || existingParcel.created_at || Date.now())
      );
    }
    if (resolvedEtaAt && !resolvedEstimatedDelivery) {
      resolvedEstimatedDelivery = new Date(resolvedEtaAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }

    await client.query('BEGIN');

    // 2. Update parcel record
    const updateSql = `
      UPDATE parcels
      SET
        sender_name = COALESCE($1, sender_name),
        recipient_name = COALESCE($2, recipient_name),
        origin_address = COALESCE($3, origin_address),
        destination_address = COALESCE($4, destination_address),
        origin_lat = COALESCE($5, origin_lat),
        origin_lng = COALESCE($6, origin_lng),
        dest_lat = COALESCE($7, dest_lat),
        dest_lng = COALESCE($8, dest_lng),
        transport_mode = COALESCE($9, transport_mode),
        status = COALESCE($10, status),
        estimated_delivery = COALESCE($11, estimated_delivery),
        departure_at = COALESCE($12, departure_at),
        eta_at = COALESCE($13, eta_at),
        carrier_name = COALESCE($14, carrier_name),
        vessel_or_flight = COALESCE($15, vessel_or_flight),
        weight_kg = COALESCE($16, weight_kg),
        volume_cbm = COALESCE($17, volume_cbm),
        pieces = COALESCE($18, pieces),
        payment_mode = COALESCE($19, payment_mode),
        total_freight = COALESCE($20, total_freight),
        currency = COALESCE($21, currency),
        remarks = COALESCE($22, remarks),
        progress_percent = COALESCE($23, progress_percent),
        sender_phone = COALESCE($24, sender_phone),
        recipient_phone = COALESCE($25, recipient_phone),
        recipient_email = COALESCE($26, recipient_email),
        description = COALESCE($27, description),
        current_lat = COALESCE($28, current_lat),
        current_lng = COALESCE($29, current_lng),
        current_location_name = COALESCE($30, current_location_name),
        manual_pin_override = COALESCE($31, manual_pin_override),
        auto_eta_enabled = COALESCE($32, auto_eta_enabled),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $33
      RETURNING *
    `;

    const updateValues = [
      sender_name ?? null,
      recipient_name ?? null,
      resolvedOriginAddress,
      resolvedDestinationAddress,
      resolvedOriginLat,
      resolvedOriginLng,
      resolvedDestLat,
      resolvedDestLng,
      resolvedTransportMode,
      status ?? null,
      resolvedEstimatedDelivery,
      resolvedDepartureAt,
      resolvedEtaAt,
      resolvedCarrierName,
      resolvedVesselOrFlight,
      resolvedWeightKg,
      resolvedVolumeCbm,
      resolvedPieces,
      resolvedPaymentMode,
      resolvedTotalFreight,
      resolvedCurrency,
      resolvedRemarks,
      progress_percent ?? null,
      resolvedSenderPhone,
      resolvedRecipientPhone,
      resolvedRecipientEmail,
      resolvedDescription,
      resolvedCurrentLat,
      resolvedCurrentLng,
      resolvedCurrentLocationName,
      resolvedManualPinOverride,
      resolvedAutoEtaEnabled,
      existingParcel.id,
    ];

    const updateRes = await client.query(updateSql, updateValues);
    const updatedParcel = updateRes.rows[0];

    // 3. If status changed, leg/location/mode updated, or coordinates adjusted, append to shipment_history
    let auditLogEntry = null;
    if (statusChanged || hasCurrentCoords || locationChanged || modeChanged || originChanged || destChanged) {
      const historySql = `
        INSERT INTO shipment_history (
          parcel_id,
          tracking_number,
          status,
          location_name,
          latitude,
          longitude,
          notes,
          timestamp
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
        RETURNING *
      `;

      const legLocation = updatedParcel.current_location_name || updatedParcel.origin_address;
      const defaultNote = modeChanged
        ? `Transferred from ${existingParcel.transport_mode} to ${updatedParcel.transport_mode} at ${legLocation}; continuing toward ${updatedParcel.destination_address}.`
        : originChanged || destChanged
        ? `Route leg updated (${updatedParcel.transport_mode}): ${updatedParcel.origin_address} -> ${updatedParcel.destination_address}.`
        : statusChanged
        ? `Consignment status updated to "${updatedParcel.status}" (${legLocation}).`
        : locationChanged
        ? `Active hub updated to ${updatedParcel.current_location_name} (${updatedParcel.transport_mode}).`
        : 'Manual pin position saved via dispatch console.';

      const historyValues = [
        updatedParcel.id,
        updatedParcel.tracking_number,
        updatedParcel.status,
        updatedParcel.current_location_name || updatedParcel.origin_address,
        updatedParcel.current_lat,
        updatedParcel.current_lng,
        notes || defaultNote,
      ];

      const historyRes = await client.query(historySql, historyValues);
      auditLogEntry = historyRes.rows[0];
    }

    await client.query('COMMIT');

    // Asynchronous non-blocking email dispatch if status changed
    if (statusChanged) {
      sendStatusUpdateEmail(updatedParcel, auditLogEntry || {}).catch((err) => {
        console.warn('[Email Skipped - Non-blocking notice]:', err.message);
      });
    }

    return res.status(200).json({
      success: true,
      message: `Shipment ${updatedParcel.tracking_number} updated successfully.`,
      parcel: updatedParcel,
      auditLogEntry,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ [Update Parcel Error]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to update consignment details.',
    });
  } finally {
    client.release();
  }
}

router.put('/:id', verifyAdminToken, validateBody(updateParcelSchema), handleUpdateParcel);
router.patch('/:id', verifyAdminToken, validateBody(updateParcelSchema), handleUpdateParcel);

/**
 * PATCH /api/parcels/:id/location
 * Specifically handle live map position adjustments and Auto-ETA toggle
 * Updates current_lat, current_lng, auto_eta_enabled and appends new row to shipment_history
 * Protected by admin authentication
 */
router.patch('/:id/location', verifyAdminToken, validateBody(patchLocationSchema), async (req, res) => {
  const { id } = req.params;
  const {
    current_lat,
    currentLat,
    lat,
    latitude,
    current_lng,
    currentLng,
    lng,
    longitude,
    location_name,
    locationName,
    current_location_name,
    currentLocationName,
    notes,
    status,
    manual_pin_override,
    manualPinOverride,
    auto_eta_enabled,
    autoEtaEnabled,
  } = req.body;

  const rawLat = current_lat ?? currentLat ?? lat ?? latitude;
  const rawLng = current_lng ?? currentLng ?? lng ?? longitude;
  const resolvedLocationInput =
    location_name ?? locationName ?? current_location_name ?? currentLocationName ?? null;
  const explicitAutoEta =
    auto_eta_enabled !== undefined ? auto_eta_enabled : autoEtaEnabled;
  const explicitOverride =
    manual_pin_override !== undefined ? manual_pin_override : manualPinOverride;

  const hasCoords =
    rawLat !== undefined &&
    rawLat !== null &&
    !isNaN(Number(rawLat)) &&
    rawLng !== undefined &&
    rawLng !== null &&
    !isNaN(Number(rawLng));

  let resolvedAutoEtaEnabled = false;
  let resolvedManualPinOverride = true;

  if (typeof explicitAutoEta === 'boolean') {
    resolvedAutoEtaEnabled = explicitAutoEta;
    resolvedManualPinOverride = !explicitAutoEta;
  } else if (typeof explicitOverride === 'boolean') {
    resolvedManualPinOverride = explicitOverride;
    resolvedAutoEtaEnabled = !explicitOverride;
  } else if (hasCoords) {
    resolvedAutoEtaEnabled = false;
    resolvedManualPinOverride = true;
  }

  const isTogglingOnly =
    typeof explicitAutoEta === 'boolean' || typeof explicitOverride === 'boolean';

  // Validate coordinates unless toggling Auto-ETA mode without moving pin
  if (!isTogglingOnly && !hasCoords) {
    return res.status(400).json({
      success: false,
      error: 'Valid numeric current_lat and current_lng coordinates are required.',
    });
  }

  const latNum = hasCoords ? Number(rawLat) : null;
  const lngNum = hasCoords ? Number(rawLng) : null;

  const client = await pool.connect();

  try {
    if (typeof pool.ensureSchemaReady === 'function') {
      await pool.ensureSchemaReady();
    }

    // 1. Fetch existing parcel
    const findRes = await findParcelByIdOrTracking(client, id);

    if (findRes.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: `Parcel with ID ${id} not found.`,
      });
    }

    const parcel = findRes.rows[0];

    await client.query('BEGIN');

    // 2. Update parcels coordinates, optional location name, auto_eta_enabled, and manual_pin_override
    const updateSql = `
      UPDATE parcels
      SET
        current_lat = COALESCE($1, current_lat),
        current_lng = COALESCE($2, current_lng),
        current_location_name = COALESCE($3, current_location_name),
        status = COALESCE($4, status),
        manual_pin_override = $5,
        auto_eta_enabled = $6,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $7
      RETURNING *
    `;

    const updateValues = [
      latNum,
      lngNum,
      resolvedLocationInput,
      status || null,
      resolvedManualPinOverride,
      resolvedAutoEtaEnabled,
      parcel.id,
    ];

    const updateRes = await client.query(updateSql, updateValues);
    const updatedParcel = updateRes.rows[0];

    // 3. Automatically append new row to shipment_history for chronological tracking
    const historySql = `
      INSERT INTO shipment_history (
        parcel_id,
        tracking_number,
        status,
        location_name,
        latitude,
        longitude,
        notes,
        timestamp
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
      RETURNING *
    `;

    const effectiveLat = latNum ?? updatedParcel.current_lat;
    const effectiveLng = lngNum ?? updatedParcel.current_lng;
    const resolvedLocationName =
      resolvedLocationInput ||
      updatedParcel.current_location_name ||
      (effectiveLat !== null && effectiveLng !== null
        ? `Waypoint (${Number(effectiveLat).toFixed(4)}°, ${Number(effectiveLng).toFixed(4)}°)`
        : updatedParcel.origin_address);

    const defaultNote = resolvedAutoEtaEnabled
      ? 'Auto-ETA Movement enabled by dispatch controller.'
      : 'Live GPS pin locked under Manual Pin Control via dispatch console.';

    const historyValues = [
      updatedParcel.id,
      updatedParcel.tracking_number,
      updatedParcel.status,
      resolvedLocationName,
      effectiveLat,
      effectiveLng,
      notes || defaultNote,
    ];

    const historyRes = await client.query(historySql, historyValues);
    const newHistoryEntry = historyRes.rows[0];

    await client.query('COMMIT');

    // Asynchronous non-blocking status/location email dispatch when coordinates were explicitly updated
    if (hasCoords && !resolvedAutoEtaEnabled) {
      sendStatusUpdateEmail(updatedParcel, newHistoryEntry || {}).catch((err) => {
        console.warn('[Email Skipped - Non-blocking notice]:', err.message);
      });
    }

    return res.status(200).json({
      success: true,
      message: resolvedAutoEtaEnabled
        ? `Auto-ETA Movement enabled for ${updatedParcel.tracking_number}.`
        : `Pin position saved for ${updatedParcel.tracking_number} (Auto-ETA OFF).`,
      parcel: updatedParcel,
      newCheckpoint: newHistoryEntry,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ [Adjust Location Error]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to adjust parcel location.',
    });
  } finally {
    client.release();
  }
});

/**
 * DELETE /api/parcels/:id
 * Delete parcel by ID (Cascades to shipment_history)
 * Protected by admin authentication
 */
router.delete('/:id', verifyAdminToken, async (req, res) => {
  const { id } = req.params;

  try {
    const deleteSql = 'DELETE FROM parcels WHERE id = $1 RETURNING tracking_number';
    const result = await pool.query(deleteSql, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: `Parcel with ID ${id} not found.`,
      });
    }

    return res.status(200).json({
      success: true,
      message: `Parcel ${result.rows[0].tracking_number} deleted successfully.`,
    });
  } catch (error) {
    console.error('❌ [Delete Parcel Error]:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to delete parcel.',
    });
  }
});

module.exports = router;
