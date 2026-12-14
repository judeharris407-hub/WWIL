/**
 * ==============================================================================
 * TransGlobe-Logistics
 * Transactional Email Notification Service (/services/emailService.js)
 * ==============================================================================
 * Dispatches responsive, Gmail/Outlook-compatible HTML transactional emails via
 * the Resend API.
 */

const { Resend } = require('resend');
require('dotenv').config();

// Initialize Resend Client safely
const rawApiKey = (process.env.RESEND_API_KEY || '').trim();
const isPlaceholderKey =
  !rawApiKey ||
  rawApiKey === 're_your_api_key_here' ||
  rawApiKey === 're_test_key_here' ||
  rawApiKey.length < 10;
const resend = isPlaceholderKey ? null : new Resend(rawApiKey);

// Sender, Reply-To, and Frontend Base URL
const SENDER_EMAIL = process.env.EMAIL_FROM || 'TransGlobe-Logistics <onboarding@resend.dev>';
const REPLY_TO_EMAIL = process.env.SUPPORT_ALERT_EMAIL || 'operations@transglobe-logistics.com';
const SUPPORT_TEAM_EMAIL = REPLY_TO_EMAIL;
const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://transglobe-logistics.com').replace(/\/+$/, '');
const SUPPORT_PHONE_LINE = (process.env.SUPPORT_WHATSAPP || process.env.SUPPORT_PHONE || '').trim();

/**
 * Escape HTML special characters for safe interpolation inside email markup
 */
function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Shared executive HTML email shell (600px centered card, 100% inline CSS)
 */
function buildExecutiveEmailShell({
  documentTitle,
  headerBadge,
  greetingName,
  introHtml,
  highlightLabel,
  highlightValue,
  highlightIsMono = false,
  detailsTitle,
  detailRows = [],
  ctaLabel,
  ctaUrl,
  preFooterHtml = '',
}) {
  const rowsHtml = detailRows
    .map((row, idx) => {
      const isLast = idx === detailRows.length - 1;
      const borderStyle = isLast ? '' : 'border-bottom: 1px solid #E2E8F0;';
      const valueStyle = row.isMono
        ? "font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace; font-weight: 700; color: #0F172A;"
        : row.isItalic
        ? 'font-style: italic; font-weight: 500; color: #334155;'
        : 'font-weight: 600; color: #0F172A;';

      return `
        <tr>
          <td width="38%" valign="top" style="padding: 12px 16px; ${borderStyle} font-size: 13px; line-height: 1.5; font-weight: 600; color: #64748B; background-color: #FFFFFF;">
            ${escapeHtml(row.label)}
          </td>
          <td width="62%" valign="top" style="padding: 12px 16px; ${borderStyle} font-size: 13px; line-height: 1.5; ${valueStyle} background-color: #FFFFFF;">
            ${row.rawHtml !== undefined ? row.rawHtml : escapeHtml(row.value)}
          </td>
        </tr>
      `;
    })
    .join('');

  const highlightFont = highlightIsMono
    ? "font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace;"
    : '';

  const ctaSectionHtml = ctaUrl
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 28px 0 8px 0;">
        <tr>
          <td align="center">
            <a href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #2563EB; color: #FFFFFF; font-size: 14px; font-weight: 700; text-decoration: none; padding: 14px 28px; border-radius: 8px; letter-spacing: 0.01em;">
              ${escapeHtml(ctaLabel || 'Track Your Shipment Live →')}
            </a>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding-top: 14px;">
            <p style="margin: 0 0 4px 0; font-size: 11px; color: #64748B;">
              If the button above does not work, copy and paste this link into your browser:
            </p>
            <p style="margin: 0; font-size: 11px; line-height: 1.5; word-break: break-all;">
              <a href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener noreferrer" style="color: #2563EB; text-decoration: underline;">${escapeHtml(ctaUrl)}</a>
            </p>
          </td>
        </tr>
      </table>
    `
    : '';

  const supportLineHtml = SUPPORT_PHONE_LINE
    ? `24/7 Email Inquiries: <a href="mailto:${escapeHtml(REPLY_TO_EMAIL)}" style="color: #2563EB; text-decoration: none; font-weight: 600;">${escapeHtml(REPLY_TO_EMAIL)}</a> &bull; Support / WhatsApp: ${escapeHtml(SUPPORT_PHONE_LINE)}`
    : `24/7 Email Inquiries: <a href="mailto:${escapeHtml(REPLY_TO_EMAIL)}" style="color: #2563EB; text-decoration: none; font-weight: 600;">${escapeHtml(REPLY_TO_EMAIL)}</a>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${escapeHtml(documentTitle)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F1F5F9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F1F5F9" style="background-color: #F1F5F9; width: 100%; padding: 32px 12px;">
    <tr>
      <td align="center" valign="top">
        <!--[if mso]>
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" align="center">
        <tr><td>
        <![endif]-->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; width: 100%; background-color: #FFFFFF; border-radius: 12px; border: 1px solid #E2E8F0; overflow: hidden;">
          <!-- DARK NAVY BRAND HEADER -->
          <tr>
            <td bgcolor="#0F172A" style="background-color: #0F172A; padding: 24px 28px; border-bottom: 3px solid #2563EB;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td valign="middle" align="left">
                    <div style="font-size: 20px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.2;">
                      <span style="color: #FFFFFF;">TRANSGLOBE</span> <span style="color: #3B82F6;">LOGISTICS</span>
                    </div>
                    <div style="font-size: 11px; color: #94A3B8; margin-top: 4px; letter-spacing: 0.03em;">
                      Global Multimodal Freight &amp; Cargo Telemetry
                    </div>
                  </td>
                  <td valign="middle" align="right" style="padding-left: 12px;">
                    <span style="display: inline-block; background-color: #1E293B; border: 1px solid #334155; color: #93C5FD; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; padding: 6px 12px; border-radius: 9999px; white-space: nowrap;">
                      ${escapeHtml(headerBadge)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- MAIN BODY CONTENT -->
          <tr>
            <td style="padding: 32px 28px 28px 28px; background-color: #FFFFFF;">
              <!-- Greeting & Intro -->
              <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.5; font-weight: 600; color: #0F172A;">
                Hello ${escapeHtml(greetingName || 'Valued Client')},
              </p>
              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                ${introHtml}
              </p>

              <!-- Centered Status / Reference Highlight Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 0 0 24px 0; background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px;">
                <tr>
                  <td align="center" style="padding: 20px 16px;">
                    <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #64748B; margin-bottom: 10px;">
                      ${escapeHtml(highlightLabel)}
                    </div>
                    <span style="display: inline-block; background-color: #DBEAFE; color: #1D4ED8; ${highlightFont} font-size: 14px; font-weight: 700; padding: 8px 20px; border-radius: 9999px; letter-spacing: 0.02em;">
                      ${escapeHtml(highlightValue)}
                    </span>
                  </td>
                </tr>
              </table>

              <!-- Structured Details Table Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border: 1px solid #E2E8F0; border-radius: 10px; overflow: hidden; border-collapse: separate; border-spacing: 0;">
                <tr>
                  <td colspan="2" bgcolor="#F8FAFC" style="background-color: #F8FAFC; padding: 11px 16px; border-bottom: 1px solid #E2E8F0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #475569;">
                    ${escapeHtml(detailsTitle)}
                  </td>
                </tr>
                ${rowsHtml}
              </table>

              ${preFooterHtml}
              ${ctaSectionHtml}
            </td>
          </tr>

          <!-- BRANDED SUPPORT FOOTER -->
          <tr>
            <td bgcolor="#F8FAFC" style="background-color: #F8FAFC; padding: 22px 28px; border-top: 1px solid #E2E8F0; text-align: center;">
              <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: 700; color: #0F172A;">
                TransGlobe-Logistics Support Team
              </p>
              <p style="margin: 0 0 8px 0; font-size: 12px; line-height: 1.5; color: #475569;">
                ${supportLineHtml}
              </p>
              <p style="margin: 0; font-size: 11px; line-height: 1.5; color: #94A3B8;">
                &copy; 2026 TransGlobe-Logistics. All rights reserved. Automated transactional notification.
              </p>
            </td>
          </tr>
        </table>
        <!--[if mso]>
        </td></tr>
        </table>
        <![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Build executive HTML card email for Shipment Created & Status / Waypoint Updates
 */
function buildShipmentEmailHtml(parcel, checkpoint = {}, mode = 'update') {
  const trackingNumber = parcel.tracking_number || 'N/A';
  const recipientName = parcel.recipient_name || parcel.receiver_name || 'Valued Client';
  const status = parcel.status || 'Order Received';
  const currentLocation =
    checkpoint.location_name ||
    parcel.current_location_name ||
    parcel.origin_address ||
    'TransGlobe Operations Hub';
  const origin = parcel.origin_address || 'Origin Terminal';
  const destination = parcel.destination_address || 'Destination Port';
  const remarks = checkpoint.notes || `Status updated to ${status}`;
  const trackUrl = `${FRONTEND_URL}/track-order?tracking=${encodeURIComponent(trackingNumber)}`;

  const isCreated = mode === 'created';
  const headerBadge = isCreated ? 'CONSIGNMENT CREATED' : 'SHIPMENT UPDATE';
  const introHtml = isCreated
    ? `Your consignment has been manifested in the TransGlobe-Logistics network with tracking number <strong style="color: #0F172A;">${escapeHtml(trackingNumber)}</strong>.`
    : `There is a new status update regarding your shipment with tracking number <strong style="color: #0F172A;">${escapeHtml(trackingNumber)}</strong>.`;

  return buildExecutiveEmailShell({
    documentTitle: isCreated
      ? `Consignment Created (${trackingNumber}) | TransGlobe-Logistics`
      : `Shipment Status Update: ${status} (${trackingNumber}) | TransGlobe-Logistics`,
    headerBadge,
    greetingName: recipientName,
    introHtml,
    highlightLabel: 'CURRENT PACKAGE STATUS',
    highlightValue: status,
    detailsTitle: 'SHIPMENT DETAILS',
    detailRows: [
      { label: 'Tracking Number', value: trackingNumber, isMono: true },
      { label: 'Current Location', value: currentLocation },
      { label: 'Origin Hub', value: origin },
      { label: 'Destination', value: destination },
      { label: 'Checkpoint Note', value: remarks, isItalic: true },
    ],
    ctaLabel: 'Track Your Shipment Live →',
    ctaUrl: trackUrl,
  });
}

/**
 * Generate modern HTML email template for Freight Quotation Confirmation
 */
function buildQuoteConfirmationHtml(quote) {
  const {
    reference_number,
    freight_type,
    departure_country,
    recipient_country,
    weight,
    full_name,
    email,
    phone,
  } = quote;

  const nextStepsHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 22px 0 0 0; background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px;">
      <tr>
        <td style="padding: 16px 18px;">
          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #0F172A; margin-bottom: 6px;">
            What Happens Next?
          </div>
          <p style="margin: 0; font-size: 13px; line-height: 1.55; color: #475569;">
            Our logistics analysts are evaluating active maritime, air cargo, and land freight corridors for optimal transit speed and cost efficiency. You will receive an official, itemized commercial quotation within <strong style="color: #0F172A;">2 to 4 business hours</strong>.
          </p>
        </td>
      </tr>
    </table>
  `;

  return buildExecutiveEmailShell({
    documentTitle: `Freight Quotation Confirmation (${reference_number}) | TransGlobe-Logistics`,
    headerBadge: 'QUOTATION REGISTERED',
    greetingName: full_name || 'Valued Client',
    introHtml:
      'Thank you for contacting TransGlobe-Logistics. We have received your freight quotation request and assigned a dedicated dispatch tariff specialist to review your corridor.',
    highlightLabel: 'QUOTATION REFERENCE NUMBER',
    highlightValue: reference_number,
    highlightIsMono: true,
    detailsTitle: 'QUOTATION DETAILS',
    detailRows: [
      { label: 'Freight Solution', value: freight_type || 'Multimodal Freight' },
      { label: 'Origin (Departure)', value: departure_country || 'Unspecified' },
      { label: 'Destination (Recipient)', value: recipient_country || 'Unspecified' },
      { label: 'Estimated Weight', value: weight || 'Standard Freight Consignment' },
      { label: 'Contact Email', value: email || 'Not provided' },
      { label: 'Contact Phone', value: phone || 'Not provided' },
    ],
    preFooterHtml: nextStepsHtml,
  });
}

/**
 * Generate internal alert email HTML for WWIL Operations Team
 */
function buildOperationsAlertHtml(quote) {
  return buildExecutiveEmailShell({
    documentTitle: `Inbound Quote Alert (${quote.reference_number}) | TransGlobe-Logistics`,
    headerBadge: 'DISPATCH ALERT',
    greetingName: 'Operations Team',
    introHtml: `A new freight quotation inquiry (<strong style="color: #0F172A;">${escapeHtml(quote.reference_number)}</strong>) has been logged via the TransGlobe-Logistics portal.`,
    highlightLabel: 'QUOTATION REFERENCE',
    highlightValue: quote.reference_number,
    highlightIsMono: true,
    detailsTitle: 'INBOUND QUOTE DETAILS',
    detailRows: [
      { label: 'Client Name', value: quote.full_name || 'Unspecified' },
      { label: 'Contact', value: `${quote.email || 'N/A'} / ${quote.phone || 'N/A'}` },
      { label: 'Freight Mode', value: quote.freight_type || 'Unspecified' },
      { label: 'Origin', value: quote.departure_country || 'Unspecified' },
      { label: 'Destination', value: quote.recipient_country || 'Unspecified' },
      { label: 'Estimated Weight', value: quote.weight || 'Unspecified' },
      { label: 'Logged At (UTC)', value: new Date().toISOString(), isMono: true },
    ],
  });
}

/**
 * 1. Send Quotation Confirmation Email to the Client
 * @param {Object} quote - Quotation record
 * @returns {Promise<{success: boolean, data?: Object, error?: string, simulated?: boolean}>}
 */
async function sendQuoteConfirmationEmail(quote) {
  if (!quote || !quote.email) {
    console.warn('[Email Skipped - Missing recipient email]');
    return { success: true, simulated: true, message: 'Missing recipient email, skipped' };
  }

  if (!resend) {
    console.warn(`[Email Skipped - Resend not configured] Simulated quote confirmation to ${quote.email} (Ref: ${quote.reference_number})`);
    return {
      success: true,
      simulated: true,
      message: 'Simulated email dispatch (RESEND_API_KEY not configured).',
    };
  }

  try {
    const htmlContent = buildQuoteConfirmationHtml(quote);

    const result = await resend.emails.send({
      from: SENDER_EMAIL,
      replyTo: REPLY_TO_EMAIL,
      to: [quote.email],
      subject: `[TransGlobe-Logistics] Freight Quotation Confirmation (${quote.reference_number})`,
      html: htmlContent,
    });

    if (result.error) {
      console.warn(`[Email Skipped - Resend API error] (${result.error.name || 'Error'}): ${result.error.message || 'Unknown error'}`);
      return { success: true, simulated: true, error: result.error.message };
    }

    console.log(`✅ [EmailService] Confirmation email dispatched to ${quote.email} (ID: ${result.data?.id || 'OK'})`);
    return { success: true, data: result.data };
  } catch (error) {
    console.warn(`[Email Skipped - Resend not configured or domain error] ${error.message}`);
    return { success: true, simulated: true, error: error.message };
  }
}

/**
 * 2. Send Operations Team Alert for Inbound Quotations or Consignments
 * @param {Object} quote - Quotation record
 * @returns {Promise<{success: boolean, data?: Object, error?: string, simulated?: boolean}>}
 */
async function sendOperationsAlertEmail(quote) {
  if (!resend) {
    console.warn(`[Email Skipped - Resend not configured] Operations alert simulated for ${SUPPORT_TEAM_EMAIL}`);
    return { success: true, simulated: true };
  }

  try {
    const htmlContent = buildOperationsAlertHtml(quote);

    const result = await resend.emails.send({
      from: SENDER_EMAIL,
      replyTo: quote.email || REPLY_TO_EMAIL,
      to: [SUPPORT_TEAM_EMAIL],
      subject: `[DISPATCH ALERT] New Quote Request: ${quote.reference_number} (${quote.departure_country} -> ${quote.recipient_country})`,
      html: htmlContent,
    });

    if (result.error) {
      console.warn(`[Email Skipped - Resend API error for ops alert]: ${result.error.message}`);
      return { success: true, simulated: true, error: result.error.message };
    }

    console.log(`✅ [EmailService] Operations alert sent to ${SUPPORT_TEAM_EMAIL}`);
    return { success: true, data: result.data };
  } catch (error) {
    console.warn(`[Email Skipped - Resend not configured or domain error] ${error.message}`);
    return { success: true, simulated: true, error: error.message };
  }
}

/**
 * 3. Send Shipment Creation Notification to Consignee / Sender
 * @param {Object} parcel - Parcel database record
 * @returns {Promise<{success: boolean, data?: Object, error?: string, simulated?: boolean}>}
 */
async function sendShipmentCreatedEmail(parcel) {
  const recipientEmail = parcel.recipient_email || parcel.email;
  if (!recipientEmail) {
    console.warn(`[Email Skipped - No recipient email for consignment ${parcel.tracking_number}]`);
    return { success: true, simulated: true };
  }

  if (!resend) {
    console.warn(`[Email Skipped - Resend not configured] Simulated shipment registration email to ${recipientEmail} for ${parcel.tracking_number}`);
    return { success: true, simulated: true };
  }

  try {
    const status = parcel.status || 'Order Received';
    const htmlContent = buildShipmentEmailHtml(
      parcel,
      {
        location_name: parcel.current_location_name || parcel.origin_address,
        notes: 'Consignment manifested and registered into the TransGlobe-Logistics global network.',
      },
      'created'
    );

    const result = await resend.emails.send({
      from: SENDER_EMAIL,
      replyTo: REPLY_TO_EMAIL,
      to: [recipientEmail],
      subject: `[TransGlobe-Logistics] Shipment Status Update: ${status} (${parcel.tracking_number})`,
      html: htmlContent,
    });

    if (result.error) {
      console.warn(`[Email Skipped - Resend API error]: ${result.error.message}`);
      return { success: true, simulated: true };
    }

    return { success: true, data: result.data };
  } catch (error) {
    console.warn(`[Email Skipped - Resend not configured or domain error] ${error.message}`);
    return { success: true, simulated: true };
  }
}

/**
 * 4. Send Status / Waypoint Update Email
 * @param {Object} parcel - Parcel database record
 * @param {Object} checkpoint - Waypoint update details
 * @returns {Promise<{success: boolean, data?: Object, error?: string, simulated?: boolean}>}
 */
async function sendStatusUpdateEmail(parcel, checkpoint = {}) {
  const recipientEmail = parcel.recipient_email || parcel.email;
  if (!recipientEmail) {
    return { success: true, simulated: true };
  }

  if (!resend) {
    console.warn(`[Email Skipped - Resend not configured] Simulated status update email to ${recipientEmail} for ${parcel.tracking_number}: ${parcel.status}`);
    return { success: true, simulated: true };
  }

  try {
    const status = parcel.status || 'In Transit';
    const htmlContent = buildShipmentEmailHtml(parcel, checkpoint, 'update');

    const result = await resend.emails.send({
      from: SENDER_EMAIL,
      replyTo: REPLY_TO_EMAIL,
      to: [recipientEmail],
      subject: `[TransGlobe-Logistics] Shipment Status Update: ${status} (${parcel.tracking_number})`,
      html: htmlContent,
    });

    if (result.error) {
      console.warn(`[Email Skipped - Resend API error]: ${result.error.message}`);
      return { success: true, simulated: true };
    }

    return { success: true, data: result.data };
  } catch (error) {
    console.warn(`[Email Skipped - Resend not configured or domain error] ${error.message}`);
    return { success: true, simulated: true };
  }
}

module.exports = {
  buildShipmentEmailHtml,
  buildQuoteConfirmationHtml,
  buildOperationsAlertHtml,
  sendQuoteConfirmationEmail,
  sendOperationsAlertEmail,
  sendShipmentCreatedEmail,
  sendStatusUpdateEmail,
};
