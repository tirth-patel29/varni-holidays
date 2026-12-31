/**
 * VARNI HOLIDAYS - Customer Email Integration Service
 * Powered by Resend with Branded Responsive LIGHT HTML Templates
 * Color Palette:
 * - Outer Background: #F8F6F0
 * - Content Card: #FFFFFF
 * - Heading: #153650
 * - Body Text: #35475C
 * - Accent Gold: #E9B95E
 * - Secondary Background: #F1EEE5
 * - Subtle Borders: #E8E3D8
 */

import { UpdateCategory } from '../crm/types';
import { COMPANY_CONTACT } from '../config/contact';

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailSendOptions {
  to: string;
  toName: string;
  subject: string;
  category?: UpdateCategory;
  headline?: string;
  bodyHtml?: string;
  customHtml?: string;
  ctaText?: string;
  ctaUrl?: string;
  bookingRef?: string;
  quotationRef?: string;
  metadata?: Record<string, any>;
  attachments?: Array<{
    filename: string;
    content: string; // base64 encoded string
  }>;
}

export interface EmailSendResult {
  success: boolean;
  messageId: string;
  providerStatus: 'PROVIDER_ACCEPTED' | 'SENT' | 'SIMULATED' | 'FAILED';
  recipient: string;
  subject: string;
  dispatchedAt: string;
  error?: string;
}

export interface EnquiryConfirmationParams {
  to: string;
  customerName: string;
  referenceId: string;
  serviceType: 'PACKAGE' | 'FLIGHT' | 'VISA' | 'CONTACT' | 'CUSTOM_HOLIDAY' | 'TRAVEL_INSURANCE';
  details: {
    packageName?: string;
    hotelTier?: string;
    duration?: string;
    travelDates?: string;
    adultsCount?: number;
    childrenCount?: number;
    infantsCount?: number;
    roomsCount?: number;
    vehicleType?: string;
    totalEstimate?: number;
    currency?: "INR" | "USD";
    originAirport?: string;
    destinationAirport?: string;
    tripType?: string;
    departureDate?: string;
    returnDate?: string | null;
    cabinClass?: string;
    mealPreference?: string;
    wheelchairAssistance?: string;
    segments?: Array<{
      legType?: string;
      airlineName?: string;
      flightNumber?: string;
      originAirport: string;
      originIata?: string;
      destinationAirport: string;
      destinationIata?: string;
      departureDate?: string;
      departureTime?: string;
      arrivalDate?: string;
      arrivalTime?: string;
      layoverDuration?: string;
      layoverAirport?: string;
    }>;
    destinationCountry?: string;
    visaCategory?: string;
    applicantCount?: number;
    stayDurationDays?: number | null;
    specialRequirements?: string | null;
    subject?: string;
    message?: string;
  };
}

/**
 * Standard Light-Themed Branded Email HTML Wrapper
 */
export function buildVarniEmailHtml(options: EmailSendOptions): string {
  const { toName, headline, bodyHtml, ctaText, ctaUrl, bookingRef, quotationRef } = options;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${escapeHtml(options.subject)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; margin: 0; padding: 0; background-color: #F8F6F0; color: #35475C; -webkit-font-smoothing: antialiased; }
    table { border-collapse: collapse; }
    .email-container { max-width: 600px; width: 100%; margin: 30px auto; background-color: #FFFFFF; border-radius: 14px; overflow: hidden; border: 1px solid #E8E3D8; box-shadow: 0 4px 20px rgba(21, 54, 80, 0.06); }
    .header-table { width: 100%; background-color: #FFFFFF; border-bottom: 2px solid #E9B95E; }
    .content-table { width: 100%; padding: 32px 32px 24px 32px; }
    .footer-table { width: 100%; background-color: #F1EEE5; border-top: 1px solid #E8E3D8; padding: 24px 32px; text-align: center; }
    @media only screen and (max-width: 620px) {
      .email-container { margin: 0 auto !important; border-radius: 0 !important; border: none !important; }
      .content-table { padding: 24px 18px !important; }
      .footer-table { padding: 20px 18px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F8F6F0; color: #35475C;">
  <center style="width: 100%; background-color: #F8F6F0; padding: 20px 0;">
    <div class="email-container" style="max-width: 600px; margin: 0 auto; background-color: #FFFFFF; border-radius: 14px; overflow: hidden; border: 1px solid #E8E3D8;">
      
      <!-- Brand Header -->
      <table class="header-table" cellpadding="0" cellspacing="0" style="width: 100%; background-color: #FFFFFF; border-bottom: 2px solid #E9B95E;">
        <tr>
          <td style="padding: 22px 32px;">
            <img src="https://www.varnitours.com/logo.png" alt="Varni Holidays" height="42" style="height: 42px; width: auto; max-width: 180px; display: block; border: 0;" />
            <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #C28B2B; margin-top: 6px;">Anand, Gujarat • Bespoke Journeys & Hospitality</div>
          </td>
        </tr>
      </table>

      <!-- Main Content -->
      <table class="content-table" cellpadding="0" cellspacing="0" style="width: 100%; padding: 32px 32px 24px 32px;">
        <tr>
          <td style="font-size: 14px; line-height: 1.65; color: #35475C;">
            <div style="font-size: 15px; font-weight: 600; color: #153650; margin-bottom: 14px;">Dear ${escapeHtml(toName)},</div>
            
            ${headline ? `<h1 style="font-family: Georgia, serif; font-size: 20px; font-weight: 700; color: #153650; margin: 0 0 16px 0; line-height: 1.35;">${escapeHtml(headline)}</h1>` : ''}

            ${bookingRef ? `
              <div style="background-color: #F1EEE5; border-left: 4px solid #E9B95E; border-radius: 0 8px 8px 0; padding: 12px 18px; margin-bottom: 20px;">
                <span style="font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #C28B2B;">Booking Reference</span>
                <div style="font-family: monospace; font-size: 17px; font-weight: 800; color: #153650; margin-top: 2px;">${escapeHtml(bookingRef)}</div>
              </div>
            ` : ''}

            ${quotationRef ? `
              <div style="background-color: #F1EEE5; border-left: 4px solid #E9B95E; border-radius: 0 8px 8px 0; padding: 12px 18px; margin-bottom: 20px;">
                <span style="font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #C28B2B;">Official Proposal Reference</span>
                <div style="font-family: monospace; font-size: 17px; font-weight: 800; color: #153650; margin-top: 2px;">${escapeHtml(quotationRef)}</div>
              </div>
            ` : ''}

            <div style="font-size: 14px; color: #35475C; line-height: 1.65;">
              ${bodyHtml || ''}
            </div>

            ${ctaText && ctaUrl ? `
              <div style="text-align: center; margin: 28px 0 16px 0;">
                <a href="${escapeHtml(/^https?:\/\//i.test(ctaUrl) || ctaUrl.startsWith('/') ? ctaUrl : '#')}" target="_blank" style="display: inline-block; background-color: #153650; color: #FFFFFF !important; font-size: 13px; font-weight: 700; padding: 13px 28px; border-radius: 8px; text-decoration: none; box-shadow: 0 4px 12px rgba(21, 54, 80, 0.15);">
                  ${escapeHtml(ctaText)}
                </a>
              </div>
            ` : ''}
          </td>
        </tr>
      </table>

      <!-- Branded Footer -->
      <table class="footer-table" cellpadding="0" cellspacing="0" style="width: 100%; background-color: #F1EEE5; border-top: 1px solid #E8E3D8; padding: 22px 32px; text-align: center;">
        <tr>
          <td style="font-size: 11px; color: #666E79; line-height: 1.6;">
            <div style="font-weight: 700; color: #153650; margin-bottom: 4px; font-size: 12px;">VARNI HOLIDAYS • ANAND HEADQUARTERS</div>
            <div>${COMPANY_CONTACT.address.full}</div>
            <div style="margin-top: 4px;">
              Phone: <a href="${/^FLT/i.test(bookingRef || '') || /flight/i.test(options.subject) ? COMPANY_CONTACT.flightPhone.tel : COMPANY_CONTACT.phone.tel}" style="color: #153650; font-weight: 600; text-decoration: none;">${/^FLT/i.test(bookingRef || '') || /flight/i.test(options.subject) ? COMPANY_CONTACT.flightPhone.display : COMPANY_CONTACT.phone.display}</a> | 
              Email: <a href="${COMPANY_CONTACT.email.mailto}" style="color: #153650; font-weight: 600; text-decoration: none;">${COMPANY_CONTACT.email.primary}</a>
            </div>
            <div style="margin-top: 8px; color: #969CA5; font-size: 10px;">© ${new Date().getFullYear()} Varni Holidays. All rights reserved.</div>
          </td>
        </tr>
      </table>

    </div>
  </center>
</body>
</html>
  `.trim();
}

/**
 * Builds the instant acknowledgement email sent to customers when they submit an enquiry
 * Uses strict Light Theme palette (No pure black sections).
 */
export function buildEnquiryConfirmationEmailHtml(params: EnquiryConfirmationParams): string {
  const { customerName, referenceId, serviceType, details } = params;

  let serviceTitle = 'Tour Package Enquiry';
  let detailsRowsHtml = '';

  if (serviceType === 'PACKAGE') {
    serviceTitle = details.packageName
      ? `${details.packageName} Enquiry`
      : 'Tour Package Enquiry';
    detailsRowsHtml = `
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8; width: 38%;">Package</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.packageName || 'Holiday Package')}</td></tr>
      ${details.duration ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Duration</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.duration)}</td></tr>` : ''}
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Hotel Tier</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.hotelTier || 'Deluxe')}</td></tr>
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Travelers</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.adultsCount || 2)} Adults${details.childrenCount ? `, ${escapeHtml(details.childrenCount)} Children` : ''}</td></tr>
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Rooms</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.roomsCount || 1)} Room(s)</td></tr>
      ${details.vehicleType ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Dedicated Vehicle</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.vehicleType)}</td></tr>` : ''}
      ${details.travelDates ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Travel Date</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.travelDates)}</td></tr>` : ''}
      ${details.totalEstimate ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Initial Estimate</td><td style="padding: 9px 12px; color: #16A34A; font-weight: 700; font-size: 14px; border-bottom: 1px solid #E8E3D8;">${details.currency === 'USD' ? `$${Number(details.totalEstimate).toLocaleString('en-US')} USD` : `₹${Number(details.totalEstimate).toLocaleString('en-IN')} (All Taxes Incl.)`}</td></tr>` : ''}
    `;
  } else if (serviceType === 'FLIGHT') {
    serviceTitle = 'Flight Booking Enquiry';
    const segs = Array.isArray(details.segments) ? details.segments : [];
    const onwardSegs = segs.filter((s) => !s.legType || s.legType.toUpperCase() === 'ONWARD');
    const returnSegs = segs.filter((s) => s.legType?.toUpperCase() === 'RETURN');
    const otherSegs = segs.filter((s) => s.legType && !['ONWARD', 'RETURN'].includes(s.legType.toUpperCase()));

    const buildChain = (list: typeof segs) => {
      if (list.length === 0) return '';
      const pts = [list[0].originIata || list[0].originAirport];
      for (const s of list) pts.push(s.destinationIata || s.destinationAirport);
      return pts.filter(Boolean).join(' &rarr; ');
    };

    const routingDisplay =
      segs.length > 0
        ? [
            onwardSegs.length > 0 ? `Onward: ${buildChain(onwardSegs)}` : '',
            returnSegs.length > 0 ? `Return: ${buildChain(returnSegs)}` : '',
            otherSegs.length > 0 ? buildChain(otherSegs) : '',
          ]
            .filter(Boolean)
            .join(' &nbsp;|&nbsp; ')
        : `${escapeHtml(details.originAirport)} &rarr; ${escapeHtml(details.destinationAirport)}`;

    const renderSegGroup = (label: string, list: typeof segs) => {
      if (list.length === 0) return '';
      const rows = list
        .map((s, idx) => {
          const origLabel = s.originIata && !s.originAirport.includes(s.originIata) ? `${s.originAirport} (${s.originIata})` : s.originAirport;
          const destLabel = s.destinationIata && !s.destinationAirport.includes(s.destinationIata) ? `${s.destinationAirport} (${s.destinationIata})` : s.destinationAirport;
          const airlineLabel = [s.airlineName, s.flightNumber].filter(Boolean).join(' • ');
          const depMeta = [s.departureDate, s.departureTime].filter(Boolean).join(' ');
          const arrMeta = [s.arrivalDate, s.arrivalTime].filter(Boolean).join(' ');
          const layoverHtml =
            idx < list.length - 1 && (s.layoverDuration || s.layoverAirport)
              ? `<div style="margin-top: 4px; font-size: 11px; color: #92400E; background-color: #FEF3C7; padding: 3px 8px; border-radius: 4px; display: inline-block;">Layover${s.layoverAirport ? ` at ${escapeHtml(s.layoverAirport)}` : ''}${s.layoverDuration ? `: ${escapeHtml(s.layoverDuration)}` : ''}</div>`
              : '';
          return `
            <div style="padding: 8px 0; ${idx < list.length - 1 ? 'border-bottom: 1px dashed #E8E3D8;' : ''}">
              <div style="font-size: 12px; font-weight: 700; color: #153650;">
                ${escapeHtml(origLabel)} &rarr; ${escapeHtml(destLabel)}
                ${airlineLabel ? `<span style="font-weight: 600; color: #24689B; margin-left: 6px;">(${escapeHtml(airlineLabel)})</span>` : ''}
              </div>
              ${depMeta || arrMeta ? `<div style="font-size: 11px; color: #666E79; margin-top: 2px;">${depMeta ? `Dep: ${escapeHtml(depMeta)}` : ''}${depMeta && arrMeta ? ' &nbsp;|&nbsp; ' : ''}${arrMeta ? `Arr: ${escapeHtml(arrMeta)}` : ''}</div>` : ''}
              ${layoverHtml}
            </div>
          `;
        })
        .join('');
      return `
        <tr>
          <td colspan="2" style="padding: 10px 12px; border-bottom: 1px solid #E8E3D8; background-color: #FAF9F5;">
            <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #153650; margin-bottom: 4px;">${escapeHtml(label)}</div>
            ${rows}
          </td>
        </tr>
      `;
    };

    detailsRowsHtml = `
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8; width: 38%;">Routing</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${routingDisplay}</td></tr>
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Trip Type</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml((details.tripType || 'ONE_WAY').replace(/_/g, ' '))}</td></tr>
      ${details.departureDate ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Departure Date</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.departureDate)}</td></tr>` : ''}
      ${details.returnDate ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Return Date</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.returnDate)}</td></tr>` : ''}
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Passengers</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.adultsCount || 1)} Adult(s)${details.childrenCount ? `, ${escapeHtml(details.childrenCount)} Child(ren)` : ''}${details.infantsCount ? `, ${escapeHtml(details.infantsCount)} Infant(s)` : ''}</td></tr>
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Cabin Class</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml((details.cabinClass || 'ECONOMY').replace(/_/g, ' '))}</td></tr>
      ${details.mealPreference ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Meal Preference</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.mealPreference)}</td></tr>` : ''}
      ${details.wheelchairAssistance ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Wheelchair Assistance</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.wheelchairAssistance)}</td></tr>` : ''}
      ${renderSegGroup('Onward Journey Segments', onwardSegs)}
      ${renderSegGroup('Return Journey Segments', returnSegs)}
      ${renderSegGroup('Additional Journey Segments', otherSegs)}
    `;
  } else if (serviceType === 'VISA') {
    serviceTitle = 'Visa Assistance Enquiry';
    detailsRowsHtml = `
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8; width: 38%;">Country</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.destinationCountry)}</td></tr>
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Visa Category</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.visaCategory || 'Tourist')} Visa</td></tr>
      ${details.packageName ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Visa Subtype</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.packageName)}</td></tr>` : ''}
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Applicants</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.applicantCount || 1)} Person(s)</td></tr>
      ${details.departureDate ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Planned Travel</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.departureDate)}</td></tr>` : ''}
      ${details.stayDurationDays ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Duration</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.stayDurationDays)} Days</td></tr>` : ''}
    `;
  } else if (serviceType === 'TRAVEL_INSURANCE') {
    serviceTitle = 'Travel Insurance Consultation Enquiry';
    detailsRowsHtml = `
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8; width: 38%;">Destination Country</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.destinationCountry || 'International Travel')}</td></tr>
      ${details.travelDates ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Travel Date</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.travelDates)}</td></tr>` : ''}
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Notice</td><td style="padding: 9px 12px; color: #153650; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Our travel insurance team will connect with you to review suitable policy plans. Please note this acknowledgement confirms an enquiry and does not issue an insurance policy.</td></tr>
    `;
  } else if (serviceType === 'CONTACT') {
    serviceTitle = 'General Enquiry / Office Consultation';
    detailsRowsHtml = `
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8; width: 38%;">Subject</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.subject || 'Travel Enquiry')}</td></tr>
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Message</td><td style="padding: 9px 12px; color: #153650; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.message || 'Consultation request')}</td></tr>
    `;
  } else if (serviceType === 'CUSTOM_HOLIDAY') {
    serviceTitle = details.destinationCountry
      ? `Custom Holiday Enquiry – ${details.destinationCountry}`
      : 'Custom Holiday Enquiry';
    detailsRowsHtml = `
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8; width: 38%;">Destination(s)</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.destinationCountry || 'Custom Destination')}</td></tr>
      ${details.travelDates ? `<tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Travel Dates</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.travelDates)}</td></tr>` : ''}
      <tr><td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8;">Travelers</td><td style="padding: 9px 12px; color: #153650; font-weight: 600; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(details.adultsCount || 2)} Adult(s)${details.childrenCount ? `, ${escapeHtml(details.childrenCount)} Child(ren)` : ''}${details.infantsCount ? `, ${escapeHtml(details.infantsCount)} Infant(s)` : ''}</td></tr>
    `;
  }

  const remarksText = (details.specialRequirements || '').trim();
  if (remarksText) {
    detailsRowsHtml += `
      <tr>
        <td style="padding: 9px 12px; color: #666E79; font-size: 13px; border-bottom: 1px solid #E8E3D8; vertical-align: top;">Additional Remarks</td>
        <td style="padding: 9px 12px; color: #153650; font-weight: 500; font-size: 13px; border-bottom: 1px solid #E8E3D8;">${escapeHtml(remarksText).replace(/\n/g, '<br/>')}</td>
      </tr>
    `;
  }

  const waMessage = encodeURIComponent(
    `Hello Varni Holidays Anand! I submitted an enquiry for ${serviceTitle}. My Reference ID is ${referenceId}. Could you please assist me with the status and next steps?`
  );

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>Thank You for Your Enquiry – Varni Holidays</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #F8F6F0; color: #35475C; -webkit-font-smoothing: antialiased; }
    .email-container { max-width: 600px; width: 100%; margin: 30px auto; background-color: #FFFFFF; border-radius: 14px; overflow: hidden; border: 1px solid #E8E3D8; box-shadow: 0 4px 20px rgba(21, 54, 80, 0.06); }
    .content-table { width: 100%; padding: 32px 32px 24px 32px; }
    .footer-table { width: 100%; background-color: #F1EEE5; border-top: 1px solid #E8E3D8; padding: 22px 32px; text-align: center; }
    @media only screen and (max-width: 620px) {
      .email-container { margin: 0 auto !important; border-radius: 0 !important; border: none !important; }
      .content-table { padding: 24px 18px !important; }
      .footer-table { padding: 20px 18px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F8F6F0; color: #35475C;">
  <center style="width: 100%; background-color: #F8F6F0; padding: 20px 0;">
    <div class="email-container" style="max-width: 600px; margin: 0 auto; background-color: #FFFFFF; border-radius: 14px; overflow: hidden; border: 1px solid #E8E3D8;">
      
      <!-- Brand Header (Light Theme) -->
      <table cellpadding="0" cellspacing="0" style="width: 100%; background-color: #FFFFFF; border-bottom: 2px solid #E9B95E;">
        <tr>
          <td style="padding: 22px 32px;">
            <img src="https://www.varnitours.com/logo.png" alt="Varni Holidays" height="42" style="height: 42px; width: auto; max-width: 180px; display: block; border: 0;" />
            <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #C28B2B; margin-top: 6px;">Anand, Gujarat • Bespoke Journeys & Hospitality</div>
          </td>
        </tr>
      </table>

      <!-- Main Body -->
      <table class="content-table" cellpadding="0" cellspacing="0" style="width: 100%; padding: 32px 32px 24px 32px;">
        <tr>
          <td style="font-size: 14px; line-height: 1.65; color: #35475C;">
            <div style="font-size: 15px; font-weight: 600; color: #153650; margin-bottom: 12px;">Dear ${escapeHtml(customerName)},</div>

            <h1 style="font-family: Georgia, serif; font-size: 21px; font-weight: 700; color: #153650; margin: 0 0 14px 0; line-height: 1.35;">
              Thank You for Choosing Varni Holidays!
            </h1>

            <p style="margin: 0 0 20px 0; font-size: 14px; color: #35475C; line-height: 1.65;">
              We have received your enquiry for <strong>${escapeHtml(serviceTitle)}</strong>. Our dedicated travel desk in Anand is already reviewing your details to ensure the highest standards of comfort, transparency, and value.
            </p>

            <!-- Reference ID Highlight Pill -->
            <div style="background-color: #F1EEE5; border: 1px solid #E8E3D8; border-left: 4px solid #E9B95E; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px;">
              <span style="display: inline-block; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #C28B2B;">Your Official Reference ID</span>
              <div style="font-family: monospace; font-size: 18px; font-weight: 800; color: #153650; margin-top: 4px; letter-spacing: 0.5px;">${escapeHtml(referenceId)}</div>
              <p style="margin: 4px 0 0 0; font-size: 11px; color: #666E79;">Please quote this reference ID for all upcoming inquiries or communication.</p>
            </div>

            <!-- Itemized Summary Table -->
            <div style="background-color: #FFFFFF; border: 1px solid #E8E3D8; border-radius: 8px; overflow: hidden; margin-bottom: 24px;">
              <div style="background-color: #F1EEE5; padding: 10px 14px; font-size: 12px; font-weight: 700; color: #153650; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #E8E3D8;">
                Summary of Your Request
              </div>
              <table style="width: 100%; border-collapse: collapse; text-align: left;">
                <tbody>
                  ${detailsRowsHtml}
                </tbody>
              </table>
            </div>

            <!-- What Happens Next -->
            <div style="background-color: #F4FAF7; border: 1px solid #D1EAD9; border-radius: 8px; padding: 16px 18px; margin-bottom: 24px;">
              <div style="font-size: 13px; font-weight: 700; color: #166534; margin-bottom: 6px;">What Happens Next?</div>
              <p style="font-size: 13px; color: #2D6A4F; margin: 0; line-height: 1.55;">
                Our destination specialist is personally reviewing your requirements. We will contact you shortly via <strong>Phone</strong> or <strong>WhatsApp</strong> to discuss custom flight timings, hotel choices, or visa document checklists.
              </p>
            </div>

            <!-- CTA WhatsApp Button -->
            <div style="text-align: center; margin: 28px 0 16px 0;">
              <a href="${serviceType === 'FLIGHT' ? COMPANY_CONTACT.flightWhatsapp.url : COMPANY_CONTACT.whatsapp.url}?text=${waMessage}" target="_blank" style="display: inline-block; background-color: #25D366; color: #FFFFFF !important; font-size: 13px; font-weight: 700; padding: 13px 26px; border-radius: 8px; text-decoration: none; box-shadow: 0 4px 12px rgba(37, 211, 102, 0.25);">
                Chat Directly on WhatsApp (${serviceType === 'FLIGHT' ? COMPANY_CONTACT.flightWhatsapp.display : COMPANY_CONTACT.whatsapp.display})
              </a>
            </div>

            <!-- Contact Details Block -->
            <div style="border-top: 1px solid #E8E3D8; padding-top: 18px; margin-top: 24px; font-size: 12px; color: #666E79; line-height: 1.6;">
              <strong style="color: #153650; display: block; margin-bottom: 4px;">Need Immediate Assistance?</strong>
              <div>📍 <strong>Head Office:</strong> ${COMPANY_CONTACT.address.full}</div>
              <div>📞 <strong>Phone:</strong> <a href="${serviceType === 'FLIGHT' ? COMPANY_CONTACT.flightPhone.tel : COMPANY_CONTACT.phone.tel}" style="color: #153650; text-decoration: none; font-weight: 600;">${serviceType === 'FLIGHT' ? COMPANY_CONTACT.flightPhone.display : COMPANY_CONTACT.phone.display}</a></div>
              <div>✉️ <strong>Email:</strong> <a href="${COMPANY_CONTACT.email.mailto}" style="color: #153650; text-decoration: none; font-weight: 600;">${COMPANY_CONTACT.email.primary}</a></div>
              <div>⏰ <strong>Office Hours:</strong> ${COMPANY_CONTACT.hours.detailed}</div>
            </div>
          </td>
        </tr>
      </table>

      <!-- Footer (Light Theme) -->
      <table class="footer-table" cellpadding="0" cellspacing="0" style="width: 100%; background-color: #F1EEE5; border-top: 1px solid #E8E3D8; padding: 22px 32px; text-align: center;">
        <tr>
          <td style="font-size: 11px; color: #666E79; line-height: 1.6;">
            <div style="font-weight: 700; color: #153650; margin-bottom: 4px;">VARNI HOLIDAYS • ANAND</div>
            <div>Bespoke Tours • Worldwide Flights • Express Visa Assistance • Luxury Hotels</div>
            <div style="margin-top: 8px; color: #969CA5; font-size: 10px;">© ${new Date().getFullYear()} Varni Holidays. All rights reserved.</div>
          </td>
        </tr>
      </table>

    </div>
  </center>
</body>
</html>
  `.trim();
}

/**
 * Newsletter Welcome Email Template (Light Theme)
 */
export function buildNewsletterWelcomeEmailHtml(email: string): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>Welcome to Varni Travel Gazette!</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #F8F6F0; color: #35475C; -webkit-font-smoothing: antialiased; }
    .email-container { max-width: 600px; width: 100%; margin: 30px auto; background-color: #FFFFFF; border-radius: 14px; overflow: hidden; border: 1px solid #E8E3D8; box-shadow: 0 4px 20px rgba(21, 54, 80, 0.06); }
    .content-table { width: 100%; padding: 32px 32px 24px 32px; }
    .footer-table { width: 100%; background-color: #F1EEE5; border-top: 1px solid #E8E3D8; padding: 22px 32px; text-align: center; }
    @media only screen and (max-width: 620px) {
      .email-container { margin: 0 auto !important; border-radius: 0 !important; border: none !important; }
      .content-table { padding: 24px 18px !important; }
      .footer-table { padding: 20px 18px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F8F6F0; color: #35475C;">
  <center style="width: 100%; background-color: #F8F6F0; padding: 20px 0;">
    <div class="email-container" style="max-width: 600px; margin: 0 auto; background-color: #FFFFFF; border-radius: 14px; overflow: hidden; border: 1px solid #E8E3D8;">
      
      <!-- Brand Header -->
      <table cellpadding="0" cellspacing="0" style="width: 100%; background-color: #FFFFFF; border-bottom: 2px solid #E9B95E;">
        <tr>
          <td style="padding: 22px 32px;">
            <img src="https://www.varnitours.com/logo.png" alt="Varni Holidays" height="42" style="height: 42px; width: auto; max-width: 180px; display: block; border: 0;" />
            <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #C28B2B; margin-top: 6px;">Varni Travel Gazette • Anand, Gujarat</div>
          </td>
        </tr>
      </table>

      <!-- Main Body -->
      <table class="content-table" cellpadding="0" cellspacing="0" style="width: 100%; padding: 32px 32px 24px 32px;">
        <tr>
          <td style="font-size: 14px; line-height: 1.65; color: #35475C;">
            <div style="font-size: 15px; font-weight: 600; color: #153650; margin-bottom: 12px;">Namaste Traveler,</div>

            <h1 style="font-family: Georgia, serif; font-size: 21px; font-weight: 700; color: #153650; margin: 0 0 14px 0; line-height: 1.35;">
              Welcome to Varni Travel Gazette!
            </h1>

            <p style="margin: 0 0 16px 0; font-size: 14px; color: #35475C; line-height: 1.65;">
              Thank you for subscribing with <strong>${escapeHtml(email)}</strong>. You are now officially on our VIP dispatch list for handpicked travel experiences, seasonal flight bargains, and curated domestic & international packages.
            </p>

            <!-- Highlights Box -->
            <div style="background-color: #F1EEE5; border: 1px solid #E8E3D8; border-radius: 10px; padding: 18px; margin: 20px 0;">
              <div style="font-size: 13px; font-weight: 700; color: #153650; margin-bottom: 8px;">What to Expect in Your Inbox:</div>
              <ul style="margin: 0; padding-left: 20px; font-size: 13px; color: #35475C; line-height: 1.7;">
                <li>Exclusive Kerala & South India private tour departures</li>
                <li>Group block fares on UK, USA, Dubai, & Singapore flights</li>
                <li>Express visa regulation alerts & student travel checklists</li>
                <li>Personalized festive vacation ideas from our Anand specialists</li>
              </ul>
            </div>

            <p style="margin: 0 0 20px 0; font-size: 13px; color: #666E79;">
              Have an upcoming travel plan in mind? You can always reach our Anand headquarters directly for immediate assistance.
            </p>

            <!-- CTA Button -->
            <div style="text-align: center; margin: 26px 0 16px 0;">
              <a href="https://varni-holidays.vercel.app/packages" target="_blank" style="display: inline-block; background-color: #153650; color: #FFFFFF !important; font-size: 13px; font-weight: 700; padding: 13px 28px; border-radius: 8px; text-decoration: none; box-shadow: 0 4px 12px rgba(21, 54, 80, 0.15);">
                Explore Trending Packages
              </a>
            </div>
          </td>
        </tr>
      </table>

      <!-- Footer -->
      <table class="footer-table" cellpadding="0" cellspacing="0" style="width: 100%; background-color: #F1EEE5; border-top: 1px solid #E8E3D8; padding: 22px 32px; text-align: center;">
        <tr>
          <td style="font-size: 11px; color: #666E79; line-height: 1.6;">
            <div style="font-weight: 700; color: #153650; margin-bottom: 4px;">VARNI HOLIDAYS • ANAND</div>
            <div>${COMPANY_CONTACT.address.full}</div>
            <div style="margin-top: 4px;">
              Phone: <a href="${COMPANY_CONTACT.phone.tel}" style="color: #153650; text-decoration: none; font-weight: 600;">${COMPANY_CONTACT.phone.display}</a> | 
              Email: <a href="${COMPANY_CONTACT.email.mailto}" style="color: #153650; text-decoration: none; font-weight: 600;">${COMPANY_CONTACT.email.primary}</a>
            </div>
            <div style="margin-top: 8px; color: #969CA5; font-size: 10px;">© ${new Date().getFullYear()} Varni Holidays. All rights reserved.</div>
          </td>
        </tr>
      </table>

    </div>
  </center>
</body>
</html>
  `.trim();
}

/**
 * Helper to dispatch instant acknowledgement email to customer
 */
export async function sendEnquiryConfirmationEmail(params: EnquiryConfirmationParams): Promise<EmailSendResult> {
  const serviceNames: Record<string, string> = {
    PACKAGE: params.details.packageName ? `${params.details.packageName} Enquiry` : 'Tour Package Enquiry',
    FLIGHT: 'Flight Booking Enquiry',
    VISA: 'Visa Assistance Enquiry',
    CONTACT: 'Consultation Enquiry',
    CUSTOM_HOLIDAY: 'Custom Holiday Itinerary Request',
    TRAVEL_INSURANCE: 'Travel Insurance Consultation',
  };
  const serviceName = serviceNames[params.serviceType] || 'Travel Enquiry';

  return sendCustomerEmail({
    to: params.to,
    toName: params.customerName,
    subject: `Enquiry Received (${params.referenceId}) – ${serviceName} | Varni Holidays`,
    customHtml: buildEnquiryConfirmationEmailHtml(params),
  });
}

/**
 * Builds a dedicated Branded Quotation Proposal Email HTML for Resend dispatch
 */
export function buildQuotationProposalEmailHtml(params: {
  customerName: string;
  quotationNumber: string;
  title: string;
  destination?: string | null;
  totalAmountInr: number;
  validUntil: string;
  customMessage?: string;
  remarks?: string;
  proposalUrl: string;
  isFlight?: boolean;
}): string {
  const { customerName, quotationNumber, title, destination, totalAmountInr, validUntil, customMessage, remarks, proposalUrl, isFlight } = params;
  const contactPhone = isFlight ? COMPANY_CONTACT.flightPhone.display : COMPANY_CONTACT.phone.display;
  const contactWhatsapp = isFlight ? COMPANY_CONTACT.flightWhatsapp.display : COMPANY_CONTACT.whatsapp.display;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Official Travel Proposal - ${escapeHtml(quotationNumber)} | Varni Holidays</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F8F6F0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #35475C;">
  <center style="width: 100%; background-color: #F8F6F0; padding: 24px 0;">
    <div style="max-width: 620px; margin: 0 auto; background-color: #FFFFFF; border-radius: 12px; overflow: hidden; border: 1px solid #E8E3D8; box-shadow: 0 4px 18px rgba(21, 54, 80, 0.08);">
      
      <!-- Brand Header -->
      <table cellpadding="0" cellspacing="0" style="width: 100%; background-color: #002037; border-bottom: 3px solid #E9B95E;">
        <tr>
          <td style="padding: 24px 32px;">
            <div style="background-color: #FFFFFF; border-radius: 8px; padding: 8px 16px; display: inline-block; margin-bottom: 8px; box-shadow: 0 2px 6px rgba(0,0,0,0.15);">
              <img src="https://www.varnitours.com/logo.png" alt="Varni Holidays" height="38" style="height: 38px; width: auto; max-width: 170px; display: block; border: 0;" />
            </div>
            <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #E9B95E; margin-top: 4px;">YOUR GATEWAY TO JOYFUL HOLIDAYS • ANAND, GUJARAT</div>
          </td>
        </tr>
      </table>

      <!-- Main Body -->
      <table cellpadding="0" cellspacing="0" style="width: 100%; padding: 32px 32px 24px 32px;">
        <tr>
          <td>
            <div style="font-size: 14px; font-weight: 600; color: #153650; margin-bottom: 12px;">
              Namaste ${escapeHtml(customerName || 'Valued Guest')} Ji 🙏
            </div>

            <h1 style="font-family: Georgia, serif; font-size: 20px; font-weight: 700; color: #153650; margin: 0 0 16px 0; line-height: 1.35;">
              Official Travel Proposal & Quotation
            </h1>

            ${customMessage ? `<p style="font-size: 13.5px; color: #35475C; line-height: 1.6; margin: 0 0 18px 0; background-color: #F8FAFC; padding: 14px 16px; border-left: 3px solid #153650;">${escapeHtml(customMessage).replace(/\n/g, '<br/>')}</p>` : `
            <p style="font-size: 13.5px; color: #35475C; line-height: 1.6; margin: 0 0 18px 0;">
              Thank you for choosing <strong>Varni Holidays</strong>. We are delighted to present your tailor-made travel proposal for <strong>${escapeHtml(title)}</strong>. An official itemized PDF document has been attached to this email for your review and records.
            </p>`}

            ${remarks && remarks.trim() ? `
            <div style="font-size: 13px; color: #15365C; line-height: 1.6; margin: 0 0 18px 0; background-color: #FFFBEB; padding: 12px 16px; border: 1px solid #FDE68A; border-radius: 6px;">
              <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #92400E; margin-bottom: 4px;">Additional Remarks</div>
              <div>${escapeHtml(remarks.trim()).replace(/\n/g, '<br/>')}</div>
            </div>` : ''}

            <!-- Proposal Highlights Card -->
            <table cellpadding="0" cellspacing="0" style="width: 100%; background-color: #F1EEE5; border: 1px solid #E8E3D8; border-radius: 8px; margin: 20px 0;">
              <tr>
                <td style="padding: 18px 20px;">
                  <table cellpadding="0" cellspacing="0" style="width: 100%; font-size: 13px; line-height: 1.8;">
                    <tr>
                      <td style="color: #718096; width: 140px;">Quotation Ref:</td>
                      <td style="font-weight: 700; color: #153650; font-family: monospace;">${escapeHtml(quotationNumber)}</td>
                    </tr>
                    <tr>
                      <td style="color: #718096;">Itinerary / Tour:</td>
                      <td style="font-weight: 600; color: #153650;">${escapeHtml(title)}${destination ? ` (${escapeHtml(destination)})` : ''}</td>
                    </tr>
                    <tr>
                      <td style="color: #718096;">Total Investment:</td>
                      <td style="font-weight: 800; color: #168653; font-size: 15px;">₹${totalAmountInr.toLocaleString('en-IN')} (All Taxes Included)</td>
                    </tr>
                    <tr>
                      <td style="color: #718096;">Proposal Validity:</td>
                      <td style="font-weight: 600; color: #D97706;">Valid until ${new Date(validUntil).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <p style="font-size: 12.5px; color: #666E79; line-height: 1.6; margin: 16px 0;">
              📎 <strong>PDF Attached:</strong> Your official quotation with day-by-day itinerary, hotel details, inclusions, exclusions, tax breakdown, and payment instructions is attached to this email.
            </p>

            <!-- Actions / Button -->
            <div style="text-align: center; margin: 28px 0 20px 0;">
              <a href="${escapeHtml(/^https?:\/\//i.test(proposalUrl) || proposalUrl.startsWith('/') ? proposalUrl : '#')}" target="_blank" style="display: inline-block; background-color: #002037; color: #FFFFFF !important; font-size: 13px; font-weight: 700; padding: 13px 28px; border-radius: 4px; text-decoration: none; box-shadow: 0 4px 10px rgba(0, 32, 55, 0.2);">
                View Online Proposal & Details →
              </a>
            </div>

            <!-- Contact Box -->
            <div style="border-top: 1px dashed #E2E8F0; padding-top: 16px; margin-top: 24px; font-size: 12px; color: #718096; line-height: 1.5;">
              Questions about this itinerary? Reply directly to this email or call our Anand headquarters at <strong>${contactPhone}</strong>.
            </div>
          </td>
        </tr>
      </table>

      <!-- Footer -->
      <table cellpadding="0" cellspacing="0" style="width: 100%; background-color: #F1EEE5; border-top: 1px solid #E8E3D8; padding: 20px 32px; text-align: center;">
        <tr>
          <td style="font-size: 11px; color: #666E79; line-height: 1.6;">
            <div style="font-weight: 700; color: #153650; margin-bottom: 4px;">VARNI HOLIDAYS PVT. LTD. • ANAND</div>
            <div>${COMPANY_CONTACT.address.full}</div>
            <div style="margin-top: 4px;">
              Phone: ${contactPhone} | WhatsApp: ${contactWhatsapp} | Email: ${COMPANY_CONTACT.email.primary}
            </div>
          </td>
        </tr>
      </table>

    </div>
  </center>
</body>
</html>
  `.trim();
}

/**
 * Dispatches an email via Resend API or simulates if key is absent
 * Gracefully handles domain verification 403 errors by falling back to onboarding@resend.dev
 */
export async function sendCustomerEmail(options: EmailSendOptions): Promise<EmailSendResult> {
  const resendApiKey = process.env.RESEND_API_KEY;
  // Resend verified domain is 'varnitours.com' (Status: verified, Sending: enabled in ap-northeast-1).
  // 'varniholidays.com' domain DNS records are not yet verified in Resend.
  // We send from verified 'Varni Holidays <noreply@varnitours.com>' (or process.env.RESEND_FROM_EMAIL sanitized to @varnitours.com)
  // with reply_to set to official Anand HQ inbox: 'varniinternational7@gmail.com'.
  let fromEmail = process.env.RESEND_FROM_EMAIL || 'Varni Holidays <noreply@varnitours.com>';
  if (fromEmail.includes('@varniholidays.com')) {
    fromEmail = fromEmail.replace('@varniholidays.com', '@varnitours.com');
  }

  const now = new Date().toISOString();
  const renderedHtml = options.customHtml || buildVarniEmailHtml(options);

  // If live Resend API key is present, invoke Resend REST endpoint
  if (resendApiKey && resendApiKey.startsWith('re_')) {
    try {
      const emailPayload: Record<string, any> = {
        from: fromEmail,
        reply_to: COMPANY_CONTACT.email.primary,
        to: [options.to],
        subject: options.subject,
        html: renderedHtml,
      };

      if (options.attachments && options.attachments.length > 0) {
        emailPayload.attachments = options.attachments;
      }

      let response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(emailPayload),
        signal: AbortSignal.timeout(3500),
      });

      // If domain verification error (403), automatically fallback to verified noreply@varnitours.com
      if (!response.ok) {
        let errText = await response.text();
        console.warn(`[Resend Error]: status=${response.status}`);

        if (response.status === 403 && (errText.includes('Domain not verified') || errText.includes('domain'))) {
          console.log('[Resend Fallback] Retrying with verified noreply@varnitours.com...');
          emailPayload.from = 'Varni Holidays <noreply@varnitours.com>';
          response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(emailPayload),
            signal: AbortSignal.timeout(3500),
          });
          if (!response.ok) {
            errText = await response.text();
          }
        }

        if (!response.ok) {
          console.error('[Resend Final Error]', response.status);
          return {
            success: false,
            messageId: `err-${Date.now()}`,
            providerStatus: 'FAILED',
            recipient: options.to,
            subject: options.subject,
            dispatchedAt: now,
            error: `Resend error: ${response.status}`,
          };
        }
      }

      const resData = await response.json();
      console.log(`[Resend Success] Email dispatched (ID: ${resData.id || 'n/a'})`);
      return {
        success: true,
        messageId: resData.id || `msg-${Date.now()}`,
        providerStatus: 'PROVIDER_ACCEPTED',
        recipient: options.to,
        subject: options.subject,
        dispatchedAt: now,
      };
    } catch (err: any) {
      console.error('[Resend Exception]', err);
      return {
        success: false,
        messageId: `err-${Date.now()}`,
        providerStatus: 'FAILED',
        recipient: options.to,
        subject: options.subject,
        dispatchedAt: now,
        error: err.message || 'Unknown network error during email dispatch',
      };
    }
  }

  // Fallback simulation when no live Resend API key is configured
  console.log(`[Email Simulation] Dispatching messageId=${`sim-${Date.now()}`}`);
  return {
    success: true,
    messageId: `sim-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    providerStatus: 'SIMULATED',
    recipient: options.to,
    subject: options.subject,
    dispatchedAt: now,
  };
}
