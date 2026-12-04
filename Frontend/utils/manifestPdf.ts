import { jsPDF } from 'jspdf';
import { Shipment } from '@/lib/trackingData';

function safeText(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  const str = String(val).trim();
  return str.length > 0 ? str : '—';
}

function formatDate(raw?: string, fallback?: string): string {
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
  return safeText(fallback);
}

/**
 * Generates and downloads an official TransGlobe-Logistics PDF consignment manifest.
 * Returns the downloaded filename.
 */
export function downloadShipmentManifestPdf(shipment: Shipment): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 18;

  // Brand palette (Navy #0F172A, Cobalt #2563EB, Slate)
  const NAVY: [number, number, number] = [15, 23, 42];
  const BLUE: [number, number, number] = [37, 99, 235];
  const SLATE_900: [number, number, number] = [15, 23, 42];
  const SLATE_600: [number, number, number] = [71, 85, 105];
  const SLATE_400: [number, number, number] = [148, 163, 184];
  const SLATE_200: [number, number, number] = [226, 232, 240];
  const SLATE_50: [number, number, number] = [248, 250, 252];
  const WHITE: [number, number, number] = [255, 255, 255];

  let y = 0;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > bottomLimit) {
      doc.addPage();
      y = margin + 4;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(12);
    doc.setFillColor(...BLUE);
    doc.rect(margin, y, 2.5, 5.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...SLATE_900);
    doc.text(title.toUpperCase(), margin + 5, y + 4.3);
    y += 8.5;
  };

  // ===========================================================================
  // 1. HEADER BANNER
  // ===========================================================================
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, pageWidth, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...WHITE);
  doc.text('TRANSGLOBE-LOGISTICS', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text('OFFICIAL INTERNATIONAL WAYBILL & CONSIGNMENT MANIFEST', margin, 20);
  doc.text(
    `Generated: ${new Date().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })}`,
    margin,
    26.5
  );

  // Tracking Number Box on Right of Header
  const badgeW = 62;
  const badgeH = 18;
  const badgeX = pageWidth - margin - badgeW;
  const badgeY = 8;
  doc.setFillColor(30, 41, 59);
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 2, 2, 'F');
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.4);
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(147, 197, 253);
  doc.text('TRACKING NUMBER', badgeX + 4, badgeY + 5.5);

  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...WHITE);
  doc.text(safeText(shipment.id), badgeX + 4, badgeY + 12.5);

  y = 41;

  // ===========================================================================
  // 2. STATUS & MODE SUMMARY STRIP
  // ===========================================================================
  doc.setFillColor(...SLATE_50);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentWidth, 15, 2, 2, 'FD');

  const summaryCols = [
    { label: 'STATUS', value: safeText(shipment.status) },
    { label: 'SHIPMENT MODE', value: safeText(shipment.transportMode || shipment.type) },
    { label: 'SERVICE LEVEL', value: safeText(shipment.serviceLevel) },
    { label: 'EXPECTED ETA', value: safeText(shipment.eta) },
  ];
  const colW = contentWidth / summaryCols.length;
  summaryCols.forEach((col, i) => {
    const cx = margin + i * colW + 3.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_400);
    doc.text(col.label, cx, y + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...(i === 0 ? BLUE : SLATE_900));
    const lines = doc.splitTextToSize(col.value, colW - 6);
    doc.text(lines[0] || '—', cx, y + 11);
  });

  y += 21;

  // ===========================================================================
  // 3. SHIPPER & RECEIVER INFORMATION (2 COLUMNS)
  // ===========================================================================
  drawSectionHeading('Shipper & Receiver Information');

  const boxGap = 6;
  const boxW = (contentWidth - boxGap) / 2;

  const shipperLines = [
    ['Name', safeText(shipment.senderName)],
    ['Company', safeText(shipment.senderCompany)],
    ['Address', safeText(shipment.senderAddress || shipment.origin.name)],
    ['Phone', safeText(shipment.senderPhone)],
    ['Email', safeText(shipment.senderEmail)],
  ] as const;

  const receiverLines = [
    ['Name', safeText(shipment.receiverName)],
    ['Company', safeText(shipment.receiverCompany)],
    ['Address', safeText(shipment.receiverAddress || shipment.destination.name)],
    ['Phone', safeText(shipment.recipientPhone)],
    ['Email', safeText(shipment.recipientEmail)],
  ] as const;

  const measurePartyBox = (rows: readonly (readonly [string, string])[]) => {
    let h = 10;
    rows.forEach(([, val]) => {
      const wrapped = doc.splitTextToSize(val, boxW - 26);
      h += Math.max(1, wrapped.length) * 4 + 1.5;
    });
    return h + 3;
  };

  const partyBoxHeight = Math.max(measurePartyBox(shipperLines), measurePartyBox(receiverLines));
  ensureSpace(partyBoxHeight + 4);

  const drawPartyBox = (
    x: number,
    headerTitle: string,
    rows: readonly (readonly [string, string])[]
  ) => {
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(x, y, boxW, partyBoxHeight, 2, 2, 'FD');

    doc.setFillColor(...NAVY);
    doc.rect(x, y, boxW, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...WHITE);
    doc.text(headerTitle, x + 3.5, y + 5);

    let ry = y + 12.5;
    rows.forEach(([label, val]) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...SLATE_600);
      doc.text(`${label}:`, x + 3.5, ry);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...SLATE_900);
      const wrapped = doc.splitTextToSize(val, boxW - 26);
      doc.text(wrapped, x + 22, ry);
      ry += Math.max(1, wrapped.length) * 4 + 1.5;
    });
  };

  drawPartyBox(margin, 'SHIPPER / CONSIGNOR', shipperLines);
  drawPartyBox(margin + boxW + boxGap, 'RECEIVER / CONSIGNEE', receiverLines);
  y += partyBoxHeight + 7;

  // ===========================================================================
  // 4. SHIPMENT & ROUTING SPECIFICATIONS
  // ===========================================================================
  drawSectionHeading('Shipment & Routing Specifications');

  const departureStr = formatDate(shipment.departure_at, shipment.departedAt);
  const etaStr = shipment.eta_at
    ? `${safeText(shipment.eta)} (${formatDate(shipment.eta_at)})`
    : safeText(shipment.eta);
  const volInfo = [
    shipment.dimensions ? `Dims: ${shipment.dimensions}` : null,
    shipment.volumeCbm ? `Vol: ${shipment.volumeCbm}` : null,
    shipment.volumetricWeight ? `Vol.Wt: ${shipment.volumetricWeight}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  const specRows: [string, string, string, string][] = [
    [
      'Origin Terminal',
      `${safeText(shipment.origin.name)} (${shipment.origin.portCode})`,
      'Destination Port',
      `${safeText(shipment.destination.name)} (${shipment.destination.portCode})`,
    ],
    [
      'Carrier',
      safeText(shipment.carrier),
      'Conveyance / Ref No.',
      shipment.referenceNo
        ? `${shipment.referenceNo} (${safeText(shipment.conveyance)})`
        : safeText(shipment.conveyance),
    ],
    [
      'Pickup / Departure',
      departureStr,
      'Expected Delivery / ETA',
      etaStr,
    ],
    [
      'Weight',
      safeText(shipment.weight),
      'Quantity / Pieces',
      safeText(shipment.quantity ?? shipment.pieces),
    ],
    [
      'Dimensions / Vol.',
      volInfo || '—',
      'Payment Mode',
      safeText(shipment.paymentMode),
    ],
    [
      'Current Waypoint',
      safeText(shipment.currentLocation.name),
      'Last Telemetry Sync',
      safeText(shipment.lastUpdated),
    ],
  ];

  const halfW = contentWidth / 2;
  specRows.forEach(([l1, v1, l2, v2], idx) => {
    const leftLines = doc.splitTextToSize(v1, halfW - 36);
    const rightLines = doc.splitTextToSize(v2, halfW - 36);
    const rowH = Math.max(leftLines.length, rightLines.length) * 4 + 4;
    ensureSpace(rowH);

    if (idx % 2 === 0) {
      doc.setFillColor(...SLATE_50);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }
    doc.setDrawColor(...SLATE_200);
    doc.line(margin, y + rowH, margin + contentWidth, y + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_600);
    doc.text(l1, margin + 2.5, y + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_900);
    doc.text(leftLines, margin + 33, y + 4.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_600);
    doc.text(l2, margin + halfW + 2.5, y + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_900);
    doc.text(rightLines, margin + halfW + 33, y + 4.5);

    y += rowH;
  });

  // Cargo Description & Remarks full-width rows
  const fullWidthNotes: [string, string][] = [
    ['Cargo / Product Description', safeText(shipment.description)],
    ['Remarks / Comments', safeText(shipment.remarks)],
  ];
  fullWidthNotes.forEach(([label, value]) => {
    const valLines = doc.splitTextToSize(value, contentWidth - 48);
    const rowH = Math.max(1, valLines.length) * 4 + 4.5;
    ensureSpace(rowH);
    doc.setDrawColor(...SLATE_200);
    doc.line(margin, y + rowH, margin + contentWidth, y + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_600);
    doc.text(label, margin + 2.5, y + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_900);
    doc.text(valLines, margin + 45, y + 4.5);
    y += rowH;
  });

  y += 7;

  // ===========================================================================
  // 5. PACKAGE / CARGO BREAKDOWN
  // ===========================================================================
  drawSectionHeading('Package & Cargo Breakdown');

  const packageRows =
    shipment.packages && shipment.packages.length > 0
      ? shipment.packages
      : [
          {
            id: 1,
            description: shipment.description || `${shipment.type} Freight Consignment`,
            packageType: shipment.pieces !== '—' ? shipment.pieces : 'Standard Cargo',
            quantity: shipment.quantity ?? (shipment.pieces !== '—' ? shipment.pieces : '1'),
            dimensions: shipment.dimensions || shipment.volumeCbm || '—',
            weight: shipment.weight || '—',
          },
        ];

  const pkgColWidths = [10, 66, 32, 22, 28, 24]; // Sum = 182 (pageWidth 210 - 28 = 182)
  const drawPkgHeader = () => {
    ensureSpace(12);
    doc.setFillColor(...NAVY);
    doc.rect(margin, y, contentWidth, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...WHITE);
    const headers = ['#', 'DESCRIPTION', 'TYPE', 'QTY', 'DIMS / VOL.', 'WEIGHT'];
    let px = margin;
    headers.forEach((h, i) => {
      doc.text(h, px + 2, y + 5);
      px += pkgColWidths[i];
    });
    y += 7.5;
  };

  drawPkgHeader();

  packageRows.forEach((pkg, idx) => {
    const descLines = doc.splitTextToSize(safeText(pkg.description), pkgColWidths[1] - 4);
    const rowH = Math.max(1, descLines.length) * 4 + 4;
    if (y + rowH > bottomLimit) {
      doc.addPage();
      y = margin + 4;
      drawPkgHeader();
    }

    if (idx % 2 === 1) {
      doc.setFillColor(...SLATE_50);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }
    doc.setDrawColor(...SLATE_200);
    doc.line(margin, y + rowH, margin + contentWidth, y + rowH);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_600);
    doc.text(String(idx + 1).padStart(2, '0'), margin + 2, y + 4.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_900);
    doc.text(descLines, margin + pkgColWidths[0] + 2, y + 4.8);

    let px = margin + pkgColWidths[0] + pkgColWidths[1];
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_600);
    doc.text(
      doc.splitTextToSize(safeText(pkg.packageType), pkgColWidths[2] - 4)[0] || '—',
      px + 2,
      y + 4.8
    );

    px += pkgColWidths[2];
    doc.setFont('courier', 'bold');
    doc.setTextColor(...SLATE_900);
    doc.text(
      doc.splitTextToSize(safeText(pkg.quantity), pkgColWidths[3] - 4)[0] || '—',
      px + 2,
      y + 4.8
    );

    px += pkgColWidths[3];
    doc.setFont('courier', 'normal');
    doc.setTextColor(...SLATE_600);
    doc.text(
      doc.splitTextToSize(safeText(pkg.dimensions || pkg.volume), pkgColWidths[4] - 4)[0] || '—',
      px + 2,
      y + 4.8
    );

    px += pkgColWidths[4];
    doc.setFont('courier', 'bold');
    doc.setTextColor(...SLATE_900);
    doc.text(
      doc.splitTextToSize(safeText(pkg.weight), pkgColWidths[5] - 4)[0] || '—',
      px + 2,
      y + 4.8
    );

    y += rowH;
  });

  y += 8;

  // ===========================================================================
  // 6. RECENT CHECKPOINT HISTORY
  // ===========================================================================
  drawSectionHeading('Transit Checkpoint History');

  const checkpoints = shipment.checkpoints || [];
  if (checkpoints.length === 0) {
    ensureSpace(8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_600);
    doc.text('No checkpoint events recorded yet.', margin + 2, y + 4);
    y += 8;
  } else {
    const cpWidths = [36, 36, 44, 66]; // Sum = 182
    const drawCpHeader = () => {
      ensureSpace(12);
      doc.setFillColor(...NAVY);
      doc.rect(margin, y, contentWidth, 7.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...WHITE);
      const cpHeaders = ['TIMESTAMP', 'MILESTONE / STATUS', 'LOCATION', 'DETAILS'];
      let cx = margin;
      cpHeaders.forEach((h, i) => {
        doc.text(h, cx + 2, y + 5);
        cx += cpWidths[i];
      });
      y += 7.5;
    };

    drawCpHeader();

    checkpoints.forEach((cp, idx) => {
      const timeLines = doc.splitTextToSize(safeText(cp.time), cpWidths[0] - 4);
      const titleLines = doc.splitTextToSize(safeText(cp.title), cpWidths[1] - 4);
      const locLines = doc.splitTextToSize(safeText(cp.location), cpWidths[2] - 4);
      const detailLines = doc.splitTextToSize(safeText(cp.detail), cpWidths[3] - 4);
      const maxLines = Math.max(
        timeLines.length,
        titleLines.length,
        locLines.length,
        detailLines.length
      );
      const rowH = maxLines * 3.8 + 4;

      if (y + rowH > bottomLimit) {
        doc.addPage();
        y = margin + 4;
        drawCpHeader();
      }

      if (idx % 2 === 1) {
        doc.setFillColor(...SLATE_50);
        doc.rect(margin, y, contentWidth, rowH, 'F');
      }
      doc.setDrawColor(...SLATE_200);
      doc.line(margin, y + rowH, margin + contentWidth, y + rowH);

      let cx = margin;
      doc.setFont('courier', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...SLATE_600);
      doc.text(timeLines, cx + 2, y + 4.5);

      cx += cpWidths[0];
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...(idx === 0 ? BLUE : SLATE_900));
      doc.text(titleLines, cx + 2, y + 4.5);

      cx += cpWidths[1];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(...SLATE_900);
      doc.text(locLines, cx + 2, y + 4.5);

      cx += cpWidths[2];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...SLATE_600);
      doc.text(detailLines, cx + 2, y + 4.5);

      y += rowH;
    });
  }

  // ===========================================================================
  // 7. FOOTER ON ALL PAGES
  // ===========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...SLATE_200);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_400);
    doc.text(
      'TransGlobe-Logistics Global Operations · Verified Electronic Consignment Manifest',
      margin,
      pageHeight - 8
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  const sanitizedId = (shipment.id || 'SHIPMENT').replace(/[^A-Za-z0-9_-]/g, '_');
  const filename = `TransGlobe-Manifest-${sanitizedId}.pdf`;
  doc.save(filename);
  return filename;
}
