import { jsPDF } from 'jspdf';
import { Checkpoint, Shipment } from '@/lib/trackingData';
import { calculateProgressPercent, formatScheduleTimestamp } from '@/utils/routeInterpolation';

type RGB = [number, number, number];

const NAVY: RGB = [15, 23, 42]; // #0F172A
const COBALT: RGB = [37, 99, 235]; // #2563EB
const SLATE_700: RGB = [51, 65, 85];
const SLATE_500: RGB = [100, 116, 139];
const SLATE_200: RGB = [226, 232, 240];
const SLATE_100: RGB = [241, 245, 249];
const SLATE_50: RGB = [248, 250, 252];
const WHITE: RGB = [255, 255, 255];

/**
 * Normalizes text to safe WinAnsi ASCII for jsPDF's built-in fonts so
 * characters like em-dashes or bullets never render blank in PDF viewers.
 */
function toWinAnsiAscii(text: string): string {
  return text
    .replace(/[\u2014\u2013]/g, '-')
    .replace(/\u2022/g, '|')
    .replace(/\u2192/g, '->')
    .replace(/m\u00B3/gi, 'CBM')
    .replace(/\u00B0/g, ' deg')
    .replace(/[^\x20-\x7E\n]/g, '');
}

function safeText(val: string | number | null | undefined, fallback = 'N/A'): string {
  if (val === null || val === undefined) return fallback;
  const raw = String(val).trim();
  if (raw.length === 0 || raw === '—' || raw === '-' || raw.toLowerCase() === 'null' || raw.toLowerCase() === 'undefined') {
    return fallback;
  }
  const clean = toWinAnsiAscii(raw).trim();
  return clean.length > 0 ? clean : fallback;
}

function sanitizeEmail(val: string | null | undefined, trackingId?: string): string | null {
  if (!val) return null;
  const trimmed = toWinAnsiAscii(String(val)).trim();
  if (!trimmed) return null;
  if (trackingId && trimmed.toUpperCase() === trackingId.trim().toUpperCase()) {
    return null;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function isRawTelemetryLocation(val?: string | null): boolean {
  if (!val) return true;
  const s = String(val).trim();
  if (!s || s === '—' || s === '-') return true;
  if (/^Waypoint\s*\(/i.test(s)) return true;
  if (/\d+\.\d+\s*(?:\u00B0|deg)/i.test(s)) return true;
  if (/^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(s)) return true;
  return false;
}

function isInternalTelemetryNote(val?: string | null): boolean {
  if (!val) return true;
  const s = String(val).trim();
  if (!s || s === '—' || s === '-') return true;
  if (/manual pin (position|control)/i.test(s)) return true;
  if (/auto-eta movement/i.test(s)) return true;
  if (/pin reset to origin/i.test(s)) return true;
  if (/live gps pin locked/i.test(s)) return true;
  if (/\d+\.\d+\s*(?:\u00B0|deg)/i.test(s)) return true;
  return false;
}

function formatDate(raw?: string, fallback = 'N/A'): string {
  if (raw) {
    const d = new Date(raw);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      });
    }
  }
  return safeText(fallback, fallback);
}

function formatTimestamp(raw?: string, fallback = 'Live Status Active'): string {
  if (raw) {
    const d = new Date(raw);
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
  return safeText(fallback, 'Live Status Active');
}

function formatFreightAmount(amount?: number | string | null, currency?: string): string {
  if (amount === null || amount === undefined || String(amount).trim() === '') {
    return 'Pending / On File';
  }
  const num = Number(String(amount).replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(num)) {
    return 'Pending / On File';
  }
  const curr = (currency || 'USD').trim().toUpperCase() || 'USD';
  try {
    return `${new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: curr,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num)} ${curr}`;
  } catch {
    return `${curr} ${num.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
}

function getStatusColors(status: string): { bg: RGB; text: RGB; border: RGB } {
  const s = status.toLowerCase();
  if (s.includes('delivered')) {
    return { bg: [220, 252, 231], text: [21, 128, 61], border: [134, 239, 172] };
  }
  if (s.includes('hold') || s.includes('customs') || s.includes('exception')) {
    return { bg: [254, 243, 199], text: [180, 83, 9], border: [253, 230, 138] };
  }
  if (s.includes('transit') || s.includes('delivery')) {
    return { bg: [219, 234, 254], text: [29, 78, 216], border: [147, 197, 253] };
  }
  return { bg: [241, 245, 249], text: [51, 65, 85], border: [203, 213, 225] };
}

function getLatestCheckpoint(shipment: Shipment): Checkpoint | null {
  const list = Array.isArray(shipment.checkpoints) ? shipment.checkpoints : [];
  if (list.length === 0) return null;

  let best: Checkpoint = list[list.length - 1];
  let bestTime = -Infinity;

  for (const cp of list) {
    const parsed = cp.time ? Date.parse(cp.time) : NaN;
    if (!isNaN(parsed) && parsed >= bestTime) {
      bestTime = parsed;
      best = cp;
    }
  }
  return best;
}

function resolveConsistentLatestStatusInfo(
  shipment: Shipment,
  latestCp: Checkpoint | null
): { statusLabel: string; timeLabel: string; locationLabel: string; remarksLabel: string } {
  const statusLabel = safeText(shipment.status || latestCp?.title, 'In Transit');
  const statusLower = statusLabel.toLowerCase();

  const originHub = safeText(shipment.origin?.name, 'Origin Terminal');
  const destHub = safeText(shipment.destination?.name, 'Destination Terminal');

  let locationLabel: string;
  if (statusLower.includes('delivered')) {
    locationLabel = destHub;
  } else if (statusLower.includes('order received') || statusLower.includes('pending')) {
    locationLabel = originHub;
  } else if (!isRawTelemetryLocation(shipment.currentLocation?.name)) {
    locationLabel = safeText(shipment.currentLocation?.name, originHub);
  } else if (!isRawTelemetryLocation(latestCp?.location)) {
    locationLabel = safeText(latestCp?.location, originHub);
  } else if (statusLower.includes('out for delivery')) {
    locationLabel = `${destHub} (Local Delivery Hub)`;
  } else if (statusLower.includes('hold') || statusLower.includes('customs')) {
    locationLabel = `${destHub} Customs Clearance Hub`;
  } else {
    locationLabel = `${originHub} -> ${destHub} Transit Corridor`;
  }

  let remarksLabel: string;
  if (!isInternalTelemetryNote(shipment.remarks)) {
    remarksLabel = safeText(shipment.remarks);
  } else if (
    latestCp &&
    !isInternalTelemetryNote(latestCp.detail) &&
    (!latestCp.title ||
      latestCp.title.toLowerCase().includes(statusLower) ||
      statusLower.includes(latestCp.title.toLowerCase().replace('status:', '').trim()))
  ) {
    remarksLabel = safeText(latestCp.detail);
  } else if (statusLower.includes('delivered')) {
    remarksLabel = `Consignment delivered and confirmed at destination hub (${destHub}).`;
  } else if (statusLower.includes('out for delivery')) {
    remarksLabel = `Shipment cleared and out for final delivery from ${locationLabel} to ${destHub}.`;
  } else if (statusLower.includes('hold') || statusLower.includes('customs')) {
    remarksLabel = `Consignment currently held for customs clearance or regulatory review at ${locationLabel}.`;
  } else if (statusLower.includes('order received') || statusLower.includes('pending')) {
    remarksLabel = `Consignment manifested and awaiting outbound dispatch from ${originHub}.`;
  } else {
    remarksLabel = `Consignment in active transit along the ${originHub} to ${destHub} corridor (${locationLabel}).`;
  }

  const timeLabel = safeText(
    latestCp?.time || shipment.lastUpdated || formatTimestamp(shipment.departure_at),
    'Live Status Active'
  );

  return { statusLabel, timeLabel, locationLabel, remarksLabel };
}

/**
 * Draws a crisp deterministic Code-128-style vector barcode block inside the receipt header.
 */
function drawTrackingBarcode(
  doc: jsPDF,
  trackingId: string,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const cleanId = toWinAnsiAscii(trackingId || 'TGL-MANIFEST').toUpperCase();
  const barZoneX = x + 3;
  const barZoneW = width - 6;
  const barY = y + 2.5;
  const barH = height - 8.5;

  // White barcode card frame
  doc.setFillColor(...WHITE);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, width, height, 1.5, 1.5, 'FD');

  // Generate deterministic pattern: start guard + character weights + end guard
  const units: number[] = [2, 1, 1, 2, 1];
  for (let i = 0; i < cleanId.length; i++) {
    const code = cleanId.charCodeAt(i);
    units.push(1 + (code % 3));
    units.push(1 + ((code >> 2) % 2));
    units.push(1 + ((code >> 4) % 3));
    units.push(1 + ((code >> 6) % 2));
  }
  units.push(2, 1, 1, 1, 2);

  const totalUnits = units.reduce((acc, u) => acc + u, 0);
  const unitW = barZoneW / totalUnits;

  let cursorX = barZoneX;
  doc.setFillColor(...NAVY);
  units.forEach((u, idx) => {
    const w = u * unitW;
    if (idx % 2 === 0) {
      doc.rect(cursorX, barY, Math.max(w, 0.25), barH, 'F');
    }
    cursorX += w;
  });

  // Human-readable tracking code centered underneath bars
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text(cleanId, x + width / 2, y + height - 2, { align: 'center' });
}

/**
 * Generates and downloads an official TransGlobe-Logistics Logistic Freight Delivery-style
 * consignment receipt/manifest PDF (non-map layout, latest status only).
 * Returns the downloaded filename.
 */
export function downloadShipmentManifestPdf(shipment: Shipment): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const margin = 13;
  const contentWidth = pageWidth - margin * 2; // 184mm
  const bottomLimit = pageHeight - 16;

  let y = 12;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 14;
    }
  };

  // =========================================================================
  // 1. HEADER & DETERMINISTIC BARCODE BLOCK
  // =========================================================================
  const headerH = 26;
  doc.setFillColor(...NAVY);
  doc.roundedRect(margin, y, contentWidth, headerH, 2.5, 2.5, 'F');

  // Brand mark square
  doc.setFillColor(...COBALT);
  doc.roundedRect(margin + 4.5, y + 4.5, 9, 9, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...WHITE);
  doc.text('TG', margin + 9, y + 10.2, { align: 'center' });

  // Company Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...WHITE);
  doc.text('TRANSGLOBE-LOGISTICS', margin + 16, y + 9.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(191, 219, 254);
  doc.text('OFFICIAL FREIGHT RECEIPT & CONSIGNMENT WAYBILL', margin + 16, y + 14.2);

  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Issued: ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}  |  operations@transglobe-logistics.com`,
    margin + 4.5,
    y + 21.8
  );

  // Barcode Block inside right side of header
  const barcodeW = 54;
  const barcodeH = 19;
  drawTrackingBarcode(
    doc,
    shipment.id,
    margin + contentWidth - barcodeW - 4,
    y + 3.5,
    barcodeW,
    barcodeH
  );

  y += headerH + 3.5;

  // =========================================================================
  // 2. CURRENT STATUS BANNER
  // =========================================================================
  const statusPalette = getStatusColors(shipment.status);
  const bannerH = 11;
  doc.setFillColor(...SLATE_50);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentWidth, bannerH, 1.8, 1.8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_500);
  doc.text('WAYBILL / TRACKING NO:', margin + 4, y + 6.8);

  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text(safeText(shipment.id), margin + 43, y + 6.9);

  // Right status pill
  const statusUpper = safeText(shipment.status, 'IN TRANSIT').toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  const pillTextW = doc.getTextWidth(statusUpper);
  const pillW = Math.max(32, pillTextW + 10);
  const pillX = margin + contentWidth - pillW - 3.5;
  doc.setFillColor(...statusPalette.bg);
  doc.setDrawColor(...statusPalette.border);
  doc.roundedRect(pillX, y + 2, pillW, 7, 1.5, 1.5, 'FD');
  doc.setTextColor(...statusPalette.text);
  doc.text(statusUpper, pillX + pillW / 2, y + 6.6, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_500);
  doc.text('CURRENT STATUS:', pillX - 3, y + 6.8, { align: 'right' });

  y += bannerH + 4.5;

  // =========================================================================
  // 3. SIDE-BY-SIDE SHIPPER & RECEIVER INFORMATION
  // =========================================================================
  const colGap = 4.5;
  const colW = (contentWidth - colGap) / 2;

  const validSenderEmail = sanitizeEmail(shipment.senderEmail, shipment.id);
  const validRecipientEmail = sanitizeEmail(shipment.recipientEmail, shipment.id);

  type CardRow = { label: string; value: string };
  const shipperRows: CardRow[] = [
    { label: 'Name / Contact', value: safeText(shipment.senderName) },
    ...(shipment.senderCompany ? [{ label: 'Company', value: safeText(shipment.senderCompany) }] : []),
    { label: 'Address / Hub', value: safeText(shipment.senderAddress || shipment.origin.name) },
    { label: 'Phone', value: safeText(shipment.senderPhone, 'N/A') },
    ...(validSenderEmail ? [{ label: 'Email', value: validSenderEmail }] : []),
  ];

  const receiverRows: CardRow[] = [
    { label: 'Name / Contact', value: safeText(shipment.receiverName) },
    ...(shipment.receiverCompany ? [{ label: 'Company', value: safeText(shipment.receiverCompany) }] : []),
    { label: 'Address / Hub', value: safeText(shipment.receiverAddress || shipment.destination.name) },
    { label: 'Phone', value: safeText(shipment.recipientPhone, 'N/A') },
    ...(validRecipientEmail ? [{ label: 'Email', value: validRecipientEmail }] : []),
  ];

  const measurePartyCard = (rows: CardRow[]): { totalH: number; measured: Array<{ label: string; lines: string[]; rowH: number }> } => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    const valW = colW - 8;
    let totalH = 10.5;
    const measured = rows.map((r) => {
      const lines = doc.splitTextToSize(r.value, valW) as string[];
      const rowH = 3.6 + lines.length * 3.7 + 1.4;
      totalH += rowH;
      return { label: r.label, lines, rowH };
    });
    return { totalH: totalH + 2, measured };
  };

  const shipperMetrics = measurePartyCard(shipperRows);
  const receiverMetrics = measurePartyCard(receiverRows);
  const partyCardH = Math.max(shipperMetrics.totalH, receiverMetrics.totalH, 38);

  ensureSpace(partyCardH + 4);

  const renderPartyCard = (
    x: number,
    title: string,
    accent: RGB,
    measured: Array<{ label: string; lines: string[]; rowH: number }>
  ) => {
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, y, colW, partyCardH, 2, 2, 'FD');

    // Card top header strip
    doc.setFillColor(...SLATE_100);
    doc.roundedRect(x, y, colW, 7.5, 2, 2, 'F');
    doc.rect(x, y + 5.5, colW, 2, 'F');
    doc.setFillColor(...accent);
    doc.rect(x, y, 2.2, 7.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    doc.text(title, x + 5, y + 5.1);

    let ry = y + 11.2;
    measured.forEach((row) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(...SLATE_500);
      doc.text(row.label.toUpperCase(), x + 4, ry);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(...NAVY);
      doc.text(row.lines, x + 4, ry + 3.6);
      ry += row.rowH;
    });
  };

  renderPartyCard(margin, 'SHIPPER INFORMATION', NAVY, shipperMetrics.measured);
  renderPartyCard(margin + colW + colGap, 'RECEIVER INFORMATION', COBALT, receiverMetrics.measured);

  y += partyCardH + 4.5;

  // =========================================================================
  // 4. SHIPMENT & PAYMENT DETAILS (STRUCTURED ALIGNED GRID)
  // =========================================================================
  const resolvedMode = safeText(shipment.transportMode || `${shipment.type} Freight`);
  const resolvedPieces = safeText(shipment.pieces) !== 'N/A'
    ? safeText(shipment.pieces)
    : safeText(shipment.quantity, 'N/A');
  const resolvedPickup = safeText(
    formatScheduleTimestamp(shipment.departure_at, shipment.departedAt),
    'Pending Schedule'
  );
  const resolvedExpectedDelivery = safeText(
    formatScheduleTimestamp(shipment.eta_at, shipment.eta),
    'Pending Schedule'
  );
  const progressPct = calculateProgressPercent(shipment);
  const resolvedPaymentMode = safeText(shipment.paymentMode, 'Pending / On File');
  const resolvedFreightFormatted = formatFreightAmount(shipment.totalFreight, shipment.currency);
  const hasNumericFreight =
    shipment.totalFreight !== null &&
    shipment.totalFreight !== undefined &&
    Number.isFinite(Number(shipment.totalFreight));

  const detailFields: Array<{ label: string; value: string; highlight?: boolean }> = [
    { label: 'Origin Terminal / Port', value: safeText(shipment.origin.name) },
    { label: 'Destination Terminal / Port', value: safeText(shipment.destination.name) },
    { label: 'Carrier Network', value: safeText(shipment.carrier) },
    { label: 'Flight / Vessel / Truck ID', value: safeText(shipment.conveyance) },
    { label: 'Transport Mode', value: resolvedMode },
    { label: 'Service Level', value: safeText(shipment.serviceLevel) },
    { label: 'Total Weight', value: safeText(shipment.weight) },
    { label: 'Quantity / Pieces', value: resolvedPieces },
    { label: 'Payment Mode', value: resolvedPaymentMode },
    { label: 'Total Freight / Amount', value: resolvedFreightFormatted, highlight: hasNumericFreight },
    { label: 'Pickup / Departure Date', value: resolvedPickup },
    { label: 'Expected Delivery Date', value: resolvedExpectedDelivery },
  ];

  const gridCols = 3;
  const cellW = contentWidth / gridCols;
  const rowPairs: Array<{
    items: Array<{ label: string; lines: string[]; highlight?: boolean }>;
    height: number;
  }> = [];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  for (let i = 0; i < detailFields.length; i += gridCols) {
    const slice = detailFields.slice(i, i + gridCols);
    let maxLines = 1;
    const measuredSlice = slice.map((item) => {
      const lines = doc.splitTextToSize(item.value, cellW - 7) as string[];
      if (lines.length > maxLines) maxLines = lines.length;
      return { label: item.label, lines, highlight: item.highlight };
    });
    const rowH = Math.max(11.5, 5.2 + maxLines * 3.8 + 2.2);
    rowPairs.push({ items: measuredSlice, height: rowH });
  }

  const sectionHeaderH = 7.5;
  const totalDetailsH =
    sectionHeaderH + rowPairs.reduce((acc, row) => acc + row.height, 0);

  ensureSpace(totalDetailsH + 4);

  doc.setFillColor(...WHITE);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentWidth, totalDetailsH, 2, 2, 'FD');

  // Section header
  doc.setFillColor(...NAVY);
  doc.roundedRect(margin, y, contentWidth, sectionHeaderH, 2, 2, 'F');
  doc.rect(margin, y + 5, contentWidth, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...WHITE);
  doc.text('SHIPMENT & PAYMENT DETAILS', margin + 4, y + 5.1);

  let rowY = y + sectionHeaderH;
  rowPairs.forEach((row, rIdx) => {
    if (rIdx % 2 === 1) {
      doc.setFillColor(...SLATE_50);
      doc.rect(margin + 0.3, rowY, contentWidth - 0.6, row.height, 'F');
    }
    if (rIdx > 0) {
      doc.setDrawColor(...SLATE_200);
      doc.setLineWidth(0.2);
      doc.line(margin, rowY, margin + contentWidth, rowY);
    }

    row.items.forEach((cell, cIdx) => {
      const cellX = margin + cIdx * cellW;
      if (cIdx > 0) {
        doc.setDrawColor(...SLATE_200);
        doc.setLineWidth(0.2);
        doc.line(cellX, rowY, cellX, rowY + row.height);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...SLATE_500);
      doc.text(cell.label.toUpperCase(), cellX + 3.5, rowY + 4.1);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...(cell.highlight ? COBALT : NAVY));
      doc.text(cell.lines, cellX + 3.5, rowY + 8.1);
    });

    rowY += row.height;
  });

  y += totalDetailsH + 4.5;

  // =========================================================================
  // 5. CARGO / PACKAGE DESCRIPTION SUMMARY
  // =========================================================================
  const extraSpecs: string[] = [];
  if (shipment.dimensions) extraSpecs.push(`Dimensions: ${safeText(shipment.dimensions)}`);
  if (shipment.volumeCbm) extraSpecs.push(`Volume: ${safeText(shipment.volumeCbm)}`);
  if (shipment.volumetricWeight) extraSpecs.push(`Volumetric Weight: ${safeText(shipment.volumetricWeight)}`);
  if (shipment.referenceNo) extraSpecs.push(`Reference No: ${safeText(shipment.referenceNo)}`);

  const descriptionBody = safeText(shipment.description, 'General commercial freight consignment.');
  const fullCargoText =
    extraSpecs.length > 0
      ? `${descriptionBody}\n${extraSpecs.join('  |  ')}`
      : descriptionBody;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  const cargoLines = doc.splitTextToSize(fullCargoText, contentWidth - 8) as string[];
  const cargoBoxH = 9.5 + cargoLines.length * 3.9 + 3;

  ensureSpace(cargoBoxH + 4);

  doc.setFillColor(...WHITE);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentWidth, cargoBoxH, 2, 2, 'FD');

  doc.setFillColor(...SLATE_100);
  doc.roundedRect(margin, y, contentWidth, 7, 2, 2, 'F');
  doc.rect(margin, y + 5, contentWidth, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...NAVY);
  doc.text('CARGO & PACKAGE SUMMARY', margin + 4, y + 4.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(...SLATE_700);
  doc.text(cargoLines, margin + 4, y + 11.2);

  y += cargoBoxH + 4.5;

  // =========================================================================
  // 6. CURRENT / LATEST STATUS BLOCK ONLY (STRICTLY ALIGNED GRID, NO LOGS)
  // =========================================================================
  const latestCp = getLatestCheckpoint(shipment);
  const {
    statusLabel: latestStatusLabel,
    timeLabel: latestTimeLabel,
    locationLabel: latestLocationLabel,
    remarksLabel: latestRemarksLabel,
  } = resolveConsistentLatestStatusInfo(shipment, latestCp);

  const statusHeaderH = 7.5;
  const statusColWidths = [46, 88, contentWidth - 46 - 88]; // Sums to 184mm (contentWidth)
  const statusCells = [
    { label: 'Latest Status', value: `${latestStatusLabel} (${progressPct}%)`, color: statusPalette.text, fontSize: 8.2 },
    { label: 'Current Location', value: latestLocationLabel, color: NAVY, fontSize: 8.4 },
    { label: 'Timestamp / Updated', value: latestTimeLabel, color: SLATE_700, fontSize: 8.0 },
  ];

  // Measure Row 1 with the exact bold font & size used during rendering
  let row1MaxLines = 1;
  const measuredStatusCells = statusCells.map((cell, idx) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(cell.fontSize);
    const lines = doc.splitTextToSize(cell.value, statusColWidths[idx] - 7) as string[];
    if (lines.length > row1MaxLines) row1MaxLines = lines.length;
    return { ...cell, lines };
  });
  const statusRow1H = Math.max(12.5, 5.4 + row1MaxLines * 3.8 + 2.5);

  // Measure Row 2 (Latest Remarks / Dispatch Note) with exact normal 8.2pt font
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const remarksLines = doc.splitTextToSize(latestRemarksLabel, contentWidth - 7) as string[];
  const statusRow2H = Math.max(12.5, 5.4 + remarksLines.length * 3.9 + 2.6);

  const latestCardH = statusHeaderH + statusRow1H + statusRow2H;

  ensureSpace(latestCardH + 4);

  doc.setFillColor(...SLATE_50);
  doc.setDrawColor(...COBALT);
  doc.setLineWidth(0.45);
  doc.roundedRect(margin, y, contentWidth, latestCardH, 2, 2, 'FD');

  // Header bar for Latest Status
  doc.setFillColor(...COBALT);
  doc.roundedRect(margin, y, contentWidth, statusHeaderH, 2, 2, 'F');
  doc.rect(margin, y + statusHeaderH - 2.5, contentWidth, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...WHITE);
  doc.text('CURRENT / LATEST SHIPMENT STATUS', margin + 3.5, y + 5.1);

  // Row 1: 3-column aligned cells (Latest Status | Current Location | Timestamp)
  const row1Y = y + statusHeaderH;
  let colCursorX = margin;
  measuredStatusCells.forEach((cell, idx) => {
    if (idx > 0) {
      doc.setDrawColor(...SLATE_200);
      doc.setLineWidth(0.25);
      doc.line(colCursorX, row1Y, colCursorX, row1Y + statusRow1H);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...SLATE_500);
    doc.text(cell.label.toUpperCase(), colCursorX + 3.5, row1Y + 4.1);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(cell.fontSize);
    doc.setTextColor(...cell.color);
    doc.text(cell.lines, colCursorX + 3.5, row1Y + 8.3);

    colCursorX += statusColWidths[idx];
  });

  // Row 2: Full-width Latest Remarks / Dispatch Note aligned with left margin
  const row2Y = row1Y + statusRow1H;
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.25);
  doc.line(margin, row2Y, margin + contentWidth, row2Y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...SLATE_500);
  doc.text('LATEST REMARKS / DISPATCH NOTE', margin + 3.5, row2Y + 4.1);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_700);
  doc.text(remarksLines, margin + 3.5, row2Y + 8.3);

  // =========================================================================
  // 7. FOOTER (ALL PAGES)
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.25);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...SLATE_500);
    doc.text(
      `TransGlobe-Logistics Electronic Freight Receipt  |  Tracking ID: ${safeText(shipment.id)}`,
      margin,
      pageHeight - 8.5
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8.5, { align: 'right' });
  }

  const safeTracking = shipment.id.replace(/[^A-Za-z0-9_-]/g, '');
  const fileName = `TransGlobe-Manifest-${safeTracking}.pdf`;
  doc.save(fileName);
  return fileName;
}
