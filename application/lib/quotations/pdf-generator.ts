/**
 * VARNI HOLIDAYS — Redesigned Dynamic Quotation PDF Generator
 *
 * - Real, dynamically generated vector + selectable-text PDFs (jsPDF + jspdf-autotable)
 * - Unified Varni Holidays Design System: White / Deep Navy (#0B2545) / Sky Blue (#1D70B8) / Ice Blue (#EEF4FB)
 * - Separate dedicated templates for:
 *     1. FLIGHT   (Multi-option, Onward/Return/Multi-City timeline cards, layover pills, baggage, class, fare type)
 *     2. HOTEL    (Hotel & room details, occupancy, check-in/check-out, nights, meal plan, taxes & pricing)
 *     3. PACKAGE  (Multi-page day-by-day itinerary, accommodation/transport/meals, inclusions/exclusions, pricing)
 *     4. CUSTOM   (Multi-service itemized breakdown by category, optional itinerary, inclusions/exclusions, pricing)
 * - Never embeds background images; uses crisp vector icons, sharp Varni Holidays logo, and 100% live quotation data.
 * - Multi-page safe with automatic page breaks, repeated compact headers on pages 2+, and consistent contact footers.
 */

import fs from 'node:fs';
import path from 'node:path';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { COMPANY_CONTACT } from '../config/contact';
import type { FlightQuotationDetails, FlightQuotationOption, FlightQuotationSegment } from '../crm/types';
import { computeFlightDateDayDiff } from './pricing';
import { computeCanonicalFlightRoute, toPdfSafeRouteText } from '../flights/route-formatter';

export interface QuotationPdfData {
  quotationNumber: string;
  quotationType: 'PACKAGE' | 'HOTEL' | 'CUSTOM' | 'FLIGHT';
  version: number;
  revisionNumber?: number;
  title: string;
  createdAt: string;
  validUntil: string;
  createdByName?: string;

  customer: {
    fullName: string;
    email?: string | null;
    phoneNumber: string;
    city?: string | null;
  };

  destination?: string | null;
  durationNights?: number | null;
  durationDays?: number | null;
  travelStartDate?: string | null;
  travelEndDate?: string | null;
  adultsCount: number;
  childrenCount: number;
  infantsCount?: number;
  roomsCount: number;
  currency?: string;
  hotelCategory?: string | null;
  mealPlan?: string | null;
  transportType?: string | null;

  flightDetails?: FlightQuotationDetails;
  attachmentFilenames?: string[];

  itineraryDays?: Array<{
    dayNumber: number;
    title: string;
    description: string;
    meals?: string;
    stayDestination?: string;
  }>;

  hotelDetails?: {
    hotelName: string;
    location: string;
    roomType: string;
    mealPlan: string;
    checkInTime?: string;
    checkOutTime?: string;
    perks?: string[];
  };

  inclusions: string[];
  exclusions: string[];

  // Pricing
  basePriceInr: number;
  unitAdultPriceInr?: number;
  pricingBasis?: 'PER_PERSON' | 'TOTAL_GROUP';
  childPricePerPaxInr?: number;
  infantPricePerPaxInr?: number;
  additionalServices?: Array<{ id?: string; title: string; quantity: number; unitPriceInr: number }>;
  transportChargesInr?: number;
  additionalServicesTotalInr?: number;
  extraChargesInr?: number;
  grossSubtotalInr: number;
  discountType?: 'FIXED' | 'PERCENTAGE';
  discountValue?: number;
  discountAmountInr: number;
  taxableSubtotalInr: number;
  taxPercent: number;
  taxAmountInr: number;
  totalPayableAmountInr: number;

  lineItems?: Array<{
    itemOrder: number;
    description: string;
    serviceCategory?: string;
    quantity: number;
    unitPriceInr: number;
    totalAmountInr: number;
  }>;

  termsAndConditions?: string;
  customerNotes?: string;
}

type RGB = [number, number, number];

const PALETTE = {
  navy: [11, 37, 69] as RGB,         // #0B2545
  blue: [29, 112, 184] as RGB,       // #1D70B8
  brandOrange: [233, 136, 42] as RGB, // #E9882A Varni Brand Orange
  brandOrangeDark: [212, 114, 24] as RGB,
  skySoft: [238, 244, 251] as RGB,   // #EEF4FB
  iceLight: [246, 249, 253] as RGB,  // #F6F9FD
  white: [255, 255, 255] as RGB,
  border: [216, 226, 238] as RGB,    // #D8E2EE
  charcoal: [30, 41, 59] as RGB,     // #1E293B
  slate: [100, 116, 139] as RGB,     // #64748B
  muted: [148, 163, 184] as RGB,     // #94A3B8
  emerald: [21, 128, 61] as RGB,     // #15803D
  crimson: [185, 28, 28] as RGB,     // #B91C1C
  amberBg: [254, 249, 195] as RGB,
  amberText: [146, 64, 14] as RGB,
};

let cachedLogoDataUrl: string | null | undefined;

function getBrandLogoDataUrl(): string | null {
  if (cachedLogoDataUrl !== undefined) return cachedLogoDataUrl;
  try {
    for (const fileName of ['logo.png', 'favicon.png']) {
      const logoPath = path.join(process.cwd(), 'public', fileName);
      if (fs.existsSync(logoPath)) {
        const buf = fs.readFileSync(logoPath);
        cachedLogoDataUrl = `data:image/png;base64,${buf.toString('base64')}`;
        return cachedLogoDataUrl;
      }
    }
  } catch {
    // Fallback to vector emblem
  }
  cachedLogoDataUrl = null;
  return null;
}

function formatDate(isoString?: string | null, withWeekday = false): string {
  if (!isoString) return 'Flexible / TBA';
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    if (withWeekday) {
      return d.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return isoString;
  }
}

function formatCurrency(amount: number, currency = 'INR'): string {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  return `${currency.toUpperCase()} ${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function safeText(val?: string | null, fallback = ''): string {
  const s = toPdfSafeRouteText((val ?? '').toString().trim());
  return s || fallback;
}

// ==========================================
// CRISP VECTOR ICONS (NO MISSING GLYPHS)
// ==========================================

function drawPlaneIcon(doc: jsPDF, cx: number, cy: number, size: number, color: RGB) {
  doc.setFillColor(...color);
  doc.setDrawColor(...color);
  doc.setLineWidth(0.35);
  // Fuselage
  doc.line(cx - size * 0.6, cy, cx + size * 0.6, cy);
  // Nose & wings
  doc.triangle(
    cx + size * 0.65,
    cy,
    cx + size * 0.25,
    cy - size * 0.22,
    cx + size * 0.25,
    cy + size * 0.22,
    'F'
  );
  doc.triangle(
    cx + size * 0.1,
    cy,
    cx - size * 0.25,
    cy - size * 0.6,
    cx - size * 0.05,
    cy,
    'F'
  );
  doc.triangle(
    cx + size * 0.1,
    cy,
    cx - size * 0.25,
    cy + size * 0.6,
    cx - size * 0.05,
    cy,
    'F'
  );
}

function drawCalendarIcon(doc: jsPDF, x: number, y: number, color: RGB) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, 3.2, 3.0, 0.4, 0.4, 'S');
  doc.line(x, y + 1.0, x + 3.2, y + 1.0);
  doc.line(x + 0.9, y - 0.5, x + 0.9, y + 0.4);
  doc.line(x + 2.3, y - 0.5, x + 2.3, y + 0.4);
}

function drawUserIcon(doc: jsPDF, x: number, y: number, color: RGB) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.3);
  doc.circle(x + 1.6, y + 0.9, 0.85, 'S');
  doc.line(x + 0.3, y + 3.1, x + 2.9, y + 3.1);
  doc.line(x + 0.3, y + 3.1, x + 0.8, y + 2.1);
  doc.line(x + 2.9, y + 3.1, x + 2.4, y + 2.1);
  doc.line(x + 0.8, y + 2.1, x + 2.4, y + 2.1);
}

function drawBaggageIcon(doc: jsPDF, x: number, y: number, color: RGB) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y + 0.6, 3.2, 2.5, 0.4, 0.4, 'S');
  doc.line(x + 1.0, y + 0.6, x + 1.0, y);
  doc.line(x + 2.2, y + 0.6, x + 2.2, y);
  doc.line(x + 1.0, y, x + 2.2, y);
}

function drawClockIcon(doc: jsPDF, cx: number, cy: number, r: number, color: RGB) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.3);
  doc.circle(cx, cy, r, 'S');
  doc.line(cx, cy, cx, cy - r * 0.55);
  doc.line(cx, cy, cx + r * 0.45, cy + r * 0.15);
}

function drawInfoIcon(doc: jsPDF, cx: number, cy: number, r: number, color: RGB) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.35);
  doc.circle(cx, cy, r, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...color);
  doc.text('i', cx, cy + 0.9, { align: 'center' });
}

function drawArrowRight(doc: jsPDF, x1: number, x2: number, y: number, color: RGB) {
  doc.setDrawColor(...color);
  doc.setFillColor(...color);
  doc.setLineWidth(0.35);
  doc.line(x1, y, x2 - 1.2, y);
  doc.triangle(x2, y, x2 - 1.6, y - 0.9, x2 - 1.6, y + 0.9, 'F');
}

function drawPhoneIcon(doc: jsPDF, x: number, y: number, color: RGB) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.32);
  doc.roundedRect(x + 0.5, y, 2.0, 3.2, 0.4, 0.4, 'S');
  doc.line(x + 1.2, y + 2.6, x + 1.8, y + 2.6);
}

function drawMailIcon(doc: jsPDF, x: number, y: number, color: RGB) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y + 0.3, 3.4, 2.4, 0.3, 0.3, 'S');
  doc.line(x + 0.2, y + 0.5, x + 1.7, y + 1.7);
  doc.line(x + 3.2, y + 0.5, x + 1.7, y + 1.7);
}

function drawGlobeIcon(doc: jsPDF, cx: number, cy: number, r: number, color: RGB) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.28);
  doc.circle(cx, cy, r, 'S');
  doc.line(cx - r, cy, cx + r, cy);
  doc.line(cx, cy - r, cx, cy + r);
}

// ==========================================
// SHARED HEADER, HERO & FOOTER HELPERS
// ==========================================

function getTypeTitles(type: QuotationPdfData['quotationType']): {
  prefix: string;
  suffix: string;
  badge: string;
} {
  switch (type) {
    case 'FLIGHT':
      return { prefix: 'Flight ', suffix: 'Quotation', badge: 'Flight Quotation' };
    case 'HOTEL':
      return { prefix: 'Hotel ', suffix: 'Quotation', badge: 'Hotel Quotation' };
    case 'PACKAGE':
      return { prefix: 'Tour Package ', suffix: 'Quotation', badge: 'Tour Package Quotation' };
    case 'CUSTOM':
    default:
      return { prefix: 'Custom Travel ', suffix: 'Quotation', badge: 'Custom Travel Quotation' };
  }
}

function drawFirstPageHeader(doc: jsPDF, data: QuotationPdfData, margin: number): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;
  const titles = getTypeTitles(data.quotationType);
  const revText = data.revisionNumber && data.revisionNumber > 0 ? ` (Rev ${data.revisionNumber})` : '';

  // Subtle decorative brand accent on top-right
  doc.setFillColor(...PALETTE.skySoft);
  doc.triangle(pageWidth - 90, 0, pageWidth, 0, pageWidth, 44, 'F');
  doc.setFillColor(...PALETTE.brandOrange);
  doc.triangle(pageWidth - 24, 0, pageWidth, 0, pageWidth, 15, 'F');
  doc.setFillColor(...PALETTE.navy);
  doc.rect(0, 0, pageWidth, 2.2, 'F');

  // Official Varni Holidays Logo (Left, preserving 1080:592 aspect ratio, no redundant text)
  const logoDataUrl = getBrandLogoDataUrl();
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', margin, 6.5, 25.5, 14);
    } catch {
      drawPlaneIcon(doc, margin + 5, 13, 4.5, PALETTE.brandOrange);
    }
  } else {
    drawPlaneIcon(doc, margin + 5, 13, 4.5, PALETTE.brandOrange);
  }

  // Right Meta Block (Document Type, Ref No, Date, Validity)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...PALETTE.navy);
  doc.text(titles.badge, pageWidth - margin, 11.5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...PALETTE.brandOrange);
  doc.text(`Ref. No. ${data.quotationNumber}${revText}`, pageWidth - margin, 17.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...PALETTE.slate);
  doc.text(`Issue Date: ${formatDate(data.createdAt)}`, pageWidth - margin, 22, { align: 'right' });
  doc.text(`Valid Until: ${formatDate(data.validUntil)}`, pageWidth - margin, 26.5, { align: 'right' });

  // Hero Title (Navy + Brand Orange)
  let y = 32;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...PALETTE.navy);
  doc.text(titles.prefix, margin, y);
  const prefixW = doc.getTextWidth(titles.prefix);
  doc.setTextColor(...PALETTE.brandOrange);
  doc.text(titles.suffix, margin + prefixW, y);
  y += 6.5;

  // Route / Proposal Subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...PALETTE.charcoal);
  let rawSubtitle = safeText(data.destination) || safeText(data.title, 'Travel Proposal');
  if (data.quotationType === 'FLIGHT' && data.flightDetails?.options?.length) {
    const recOpt =
      data.flightDetails.options.find(
        (o) => o.isRecommended || o.id === data.flightDetails?.recommendedOptionId
      ) || data.flightDetails.options[0];
    if (recOpt?.segments?.length) {
      const canonical = computeCanonicalFlightRoute({
        segments: recOpt.segments,
        tripType: recOpt.tripType || data.flightDetails.tripType,
      });
      rawSubtitle = canonical.headlineRouteAscii;
    }
  }
  const subtitle = safeText(rawSubtitle, 'Travel Proposal');
  const subtitleLines = doc.splitTextToSize(subtitle, contentWidth - 4);
  doc.text(subtitleLines.slice(0, 2), margin, y);
  y += Math.min(2, subtitleLines.length) * 4.8 + 1.5;

  // Metadata Icon Strip (Dates | Passengers | Baggage/Duration/Rooms)
  const metaItems: Array<{ kind: 'cal' | 'user' | 'bag'; text: string }> = [];
  if (data.travelStartDate || data.travelEndDate) {
    const startStr = formatDate(data.travelStartDate);
    const endStr = data.travelEndDate ? formatDate(data.travelEndDate) : '';
    metaItems.push({ kind: 'cal', text: endStr && endStr !== startStr ? `${startStr} - ${endStr}` : startStr });
  } else if (data.durationNights || data.durationDays) {
    metaItems.push({
      kind: 'cal',
      text: `${data.durationNights || 0} Nights / ${data.durationDays || (data.durationNights || 0) + 1} Days`,
    });
  }

  const adults = data.flightDetails?.adultsCount || data.adultsCount || 1;
  const children = data.flightDetails?.childrenCount ?? data.childrenCount ?? 0;
  const infants = data.flightDetails?.infantsCount ?? data.infantsCount ?? 0;
  const paxParts = [
    `${adults} Adult${adults > 1 ? 's' : ''}`,
    children > 0 ? `${children} Child${children > 1 ? 'ren' : ''}` : '',
    infants > 0 ? `${infants} Infant${infants > 1 ? 's' : ''}` : '',
  ].filter(Boolean);
  if (data.quotationType !== 'FLIGHT' && data.roomsCount > 0) {
    paxParts.push(`${data.roomsCount} Room${data.roomsCount > 1 ? 's' : ''}`);
  }
  metaItems.push({ kind: 'user', text: paxParts.join(', ') });

  if (data.quotationType === 'FLIGHT' && data.flightDetails) {
    const firstBag = data.flightDetails.options?.[0]?.segments?.[0]?.checkInBaggage;
    if (firstBag) {
      metaItems.push({ kind: 'bag', text: `${firstBag} Baggage` });
    }
  } else if (data.mealPlan) {
    metaItems.push({ kind: 'bag', text: `Meal Plan: ${data.mealPlan}` });
  } else if (data.hotelCategory) {
    metaItems.push({ kind: 'bag', text: data.hotelCategory });
  }

  let mx = margin;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  for (const item of metaItems) {
    if (item.kind === 'cal') drawCalendarIcon(doc, mx, y - 2.6, PALETTE.navy);
    else if (item.kind === 'user') drawUserIcon(doc, mx, y - 2.6, PALETTE.navy);
    else drawBaggageIcon(doc, mx, y - 2.6, PALETTE.navy);

    doc.setTextColor(...PALETTE.charcoal);
    doc.text(item.text, mx + 4.8, y);
    mx += 4.8 + doc.getTextWidth(item.text) + 7;
  }
  y += 5;

  // Prepared For Customer Strip (Clean single-row card)
  doc.setFillColor(...PALETTE.iceLight);
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentWidth, 12.5, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...PALETTE.blue);
  doc.text('PREPARED FOR', margin + 3.5, y + 4.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...PALETTE.navy);
  doc.text(safeText(data.customer.fullName, 'Valued Guest'), margin + 3.5, y + 9.5);

  const contactBits = [
    data.customer.phoneNumber ? `Tel: ${data.customer.phoneNumber}` : '',
    data.customer.email ? `Email: ${data.customer.email}` : '',
    data.customer.city ? `City: ${data.customer.city}` : '',
  ]
    .filter(Boolean)
    .join('   |   ');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...PALETTE.slate);
  doc.text(contactBits || 'Varni Holidays Client', pageWidth - margin - 3.5, y + 9.3, {
    align: 'right',
    maxWidth: contentWidth * 0.62,
  });

  return y + 16.5;
}

function drawContinuationHeadersAndFooters(doc: jsPDF, data: QuotationPdfData, margin: number) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  const totalPages = (doc.internal as any).getNumberOfPages();
  const titles = getTypeTitles(data.quotationType);
  const revText = data.revisionNumber && data.revisionNumber > 0 ? ` (Rev ${data.revisionNumber})` : '';

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    // Compact repeated header on pages 2+
    if (p > 1) {
      doc.setFillColor(...PALETTE.brandOrange);
      doc.rect(0, 0, pageWidth, 1.5, 'F');

      const contLogo = getBrandLogoDataUrl();
      if (contLogo) {
        try {
          doc.addImage(contLogo, 'PNG', margin, 3.2, 16.4, 9);
        } catch {
          // ignore
        }
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(...PALETTE.slate);
      doc.text(
        `${titles.badge}  •  Ref: ${data.quotationNumber}${revText}  •  ${safeText(data.customer.fullName, 'Client')}`,
        pageWidth - margin,
        10.5,
        { align: 'right' }
      );

      doc.setDrawColor(...PALETTE.border);
      doc.setLineWidth(0.25);
      doc.line(margin, 13.5, pageWidth - margin, 13.5);
    }

    // Footer Contact Strip on every page
    const fy = pageHeight - 13.5;
    doc.setFillColor(...PALETTE.iceLight);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, fy, contentWidth, 9, 1.8, 1.8, 'FD');

    const cy = fy + 5.6;
    let fx = margin + 3.5;

    drawPhoneIcon(doc, fx, fy + 2.8, PALETTE.navy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...PALETTE.charcoal);
    const phoneTxt =
      data.quotationType === 'FLIGHT'
        ? COMPANY_CONTACT.flightPhone.display
        : COMPANY_CONTACT.phone.display;
    doc.text(phoneTxt, fx + 4, cy);
    fx += 4 + doc.getTextWidth(phoneTxt) + 6;

    doc.setDrawColor(...PALETTE.border);
    doc.line(fx - 3, fy + 2, fx - 3, fy + 7);

    drawMailIcon(doc, fx, fy + 2.9, PALETTE.navy);
    const emailTxt = COMPANY_CONTACT.email.primary;
    doc.text(emailTxt, fx + 4.8, cy);
    fx += 4.8 + doc.getTextWidth(emailTxt) + 6;

    doc.line(fx - 3, fy + 2, fx - 3, fy + 7);

    drawGlobeIcon(doc, fx + 1.5, fy + 4.4, 1.5, PALETTE.navy);
    doc.text('www.varnitours.com', fx + 4.4, cy);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...PALETTE.slate);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin - 3.5, cy, { align: 'right' });
  }
}

function ensureSpace(doc: jsPDF, currentY: number, neededHeight: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight > pageHeight - 19) {
    doc.addPage();
    return 19;
  }
  return currentY;
}

function drawNotesAndTotalSummary(
  doc: jsPDF,
  currentY: number,
  margin: number,
  notes: string[],
  totalLabel: string,
  totalAmountStr: string,
  totalSubtext: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;
  const leftW = contentWidth * 0.62;
  const rightW = contentWidth - leftW - 5;
  const rightX = margin + leftW + 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  const wrappedNotes: string[] = [];
  for (const n of notes) {
    const lines = doc.splitTextToSize(`• ${n}`, leftW - 8);
    wrappedNotes.push(...lines);
  }
  const boxHeight = Math.max(28, 12 + wrappedNotes.length * 3.7);
  let y = ensureSpace(doc, currentY, boxHeight + 6);

  // Left: Important Notes Card
  doc.setFillColor(...PALETTE.iceLight);
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, leftW, boxHeight, 2.5, 2.5, 'FD');

  drawInfoIcon(doc, margin + 5.5, y + 5.5, 2.2, PALETTE.blue);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...PALETTE.navy);
  doc.text('Important Notes', margin + 9.5, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...PALETTE.charcoal);
  let ny = y + 11.5;
  for (const line of wrappedNotes) {
    doc.text(line, margin + 4, ny);
    ny += 3.7;
  }

  // Right: Varni Brand Orange Total Fare Card
  doc.setFillColor(...PALETTE.brandOrange);
  doc.roundedRect(rightX, y, rightW, boxHeight, 2.5, 2.5, 'F');
  // Subtle decorative vector plane watermark on right
  drawPlaneIcon(doc, rightX + rightW - 10, y + boxHeight * 0.55, 7, PALETTE.brandOrangeDark);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 247, 237);
  doc.text(totalLabel, rightX + 5.5, y + 8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...PALETTE.white);
  doc.text(totalAmountStr, rightX + 5.5, y + 16.5, { maxWidth: rightW - 11 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 247, 237);
  doc.text(totalSubtext, rightX + 5.5, y + 22, { maxWidth: rightW - 11 });

  return y + boxHeight + 5;
}

function drawTermsAndBankSection(
  doc: jsPDF,
  currentY: number,
  margin: number,
  data: QuotationPdfData
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;
  const colW = (contentWidth - 5) / 2;
  const rightX = margin + colW + 5;

  const y = ensureSpace(doc, currentY, 36);

  // Bank Details
  doc.setFillColor(...PALETTE.white);
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, colW, 30, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...PALETTE.navy);
  doc.text('BANK REMITTANCE DETAILS', margin + 3.5, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(...PALETTE.charcoal);
  doc.text(`Account: ${COMPANY_CONTACT.bank.accountName}`, margin + 3.5, y + 10, { maxWidth: colW - 7 });
  doc.text(`Bank: ${COMPANY_CONTACT.bank.bankName}  |  Branch: ${COMPANY_CONTACT.bank.branch}`, margin + 3.5, y + 14.5, { maxWidth: colW - 7 });
  doc.text(`A/C No: ${COMPANY_CONTACT.bank.accountNumber}`, margin + 3.5, y + 19);
  doc.text(`IFSC Code: ${COMPANY_CONTACT.bank.ifsc}`, margin + 3.5, y + 23.2);
  doc.text(`GSTIN: ${COMPANY_CONTACT.gstin}`, margin + 3.5, y + 27.2);

  // Terms / Acceptance
  doc.setFillColor(...PALETTE.white);
  doc.roundedRect(rightX, y, colW, 30, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...PALETTE.navy);
  doc.text('TERMS & AUTHORIZED SIGNATORY', rightX + 3.5, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(...PALETTE.charcoal);
  if (data.termsAndConditions) {
    const tLines = doc.splitTextToSize(data.termsAndConditions, colW - 7).slice(0, 3);
    doc.text(tLines, rightX + 3.5, y + 9.8);
  } else {
    doc.text(`• Quotation valid until ${formatDate(data.validUntil)}.`, rightX + 3.5, y + 10);
    doc.text('• Subject to supplier availability at time of confirmation.', rightX + 3.5, y + 14.2);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...PALETTE.navy);
  doc.text('FOR VARNI HOLIDAYS PVT. LTD.', rightX + colW - 3.5, y + 23.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...PALETTE.slate);
  doc.text(
    data.createdByName ? `Prepared by: ${data.createdByName}` : 'Authorized Travel Specialist',
    rightX + colW - 3.5,
    y + 27.3,
    { align: 'right' }
  );

  return y + 34;
}

// ==========================================
// 1. FLIGHT QUOTATION TEMPLATE
// ==========================================

function drawJourneyCard(
  doc: jsPDF,
  startY: number,
  margin: number,
  journeyTitle: string,
  totalDuration: string | undefined,
  segments: FlightQuotationSegment[]
): number {
  if (segments.length === 0) return startY;

  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;

  // Estimate height for clean card container; if > remaining space, break page cleanly before card
  const layoverCount = segments.filter((s, i) => i < segments.length - 1 && (s.layoverDuration || s.layoverAirport || s.transitInfo)).length;
  const estHeight = 14 + segments.length * 16.5 + layoverCount * 8.5;
  let y = ensureSpace(doc, startY, Math.min(estHeight, 85));

  // If a very large journey spans across pages, render header first and each segment safely
  const drawCardHeader = (topY: number, continued = false) => {
    doc.setFillColor(...PALETTE.skySoft);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, topY, contentWidth, 9.5, 2, 2, 'FD');

    doc.setFillColor(...PALETTE.blue);
    doc.circle(margin + 5.5, topY + 4.75, 2.5, 'F');
    drawPlaneIcon(doc, margin + 5.5, topY + 4.75, 2.2, PALETTE.white);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PALETTE.navy);
    doc.text(continued ? `${journeyTitle} (Continued)` : journeyTitle, margin + 10, topY + 6.1);

    if (totalDuration) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...PALETTE.slate);
      const durLabel = 'Total Duration: ';
      const durVal = totalDuration;
      const totalW = doc.getTextWidth(durLabel) + doc.getTextWidth(durVal) + 2;
      doc.text(durLabel, pageWidth - margin - 3.5 - doc.getTextWidth(durVal), topY + 6, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...PALETTE.navy);
      doc.text(durVal, pageWidth - margin - 3.5, topY + 6, { align: 'right' });
      void totalW;
    }
    return topY + 11.5;
  };

  y = drawCardHeader(y, false);

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const hasLayoverAfter =
      i < segments.length - 1 && Boolean(seg.layoverDuration || seg.layoverAirport || seg.transitInfo);
    const blockHeight = 16.5 + (hasLayoverAfter ? 8.5 : 0);

    if (y + blockHeight > doc.internal.pageSize.getHeight() - 19) {
      doc.addPage();
      y = drawCardHeader(19, true);
    }

    // Subtle segment card row
    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, y, contentWidth, 15.5, 1.5, 1.5, 'FD');

    // Left timeline node
    const nodeX = margin + 4.5;
    const nodeY = y + 7.75;
    doc.setDrawColor(...PALETTE.blue);
    doc.setLineWidth(0.45);
    doc.circle(nodeX, nodeY, 1.4, 'S');
    if (i < segments.length - 1) {
      doc.setLineWidth(0.25);
      doc.line(nodeX, nodeY + 1.6, nodeX, y + 16.5);
    }

    // Col 1: Flight No + Airline Name (x: margin + 8.5 .. margin + 41)
    const col1X = margin + 8.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...PALETTE.navy);
    doc.text(safeText(seg.flightNumber, seg.airlineCode || 'FLT'), col1X, y + 5.8, { maxWidth: 32 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PALETTE.slate);
    const airlineLabel = seg.operatingAirline
      ? `${safeText(seg.airlineName)} (Op: ${seg.operatingAirline})`
      : safeText(seg.airlineName, 'Airline');
    doc.text(airlineLabel, col1X, y + 10.2, { maxWidth: 33 });

    // Col 2: Origin IATA + Airport/City (x: margin + 42 .. margin + 72)
    const col2X = margin + 42;
    const origCode = seg.originIata || seg.origin.slice(0, 3).toUpperCase();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PALETTE.navy);
    doc.text(origCode, col2X, y + 5.8);
    if (seg.originTerminal) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...PALETTE.blue);
      doc.text(`T${seg.originTerminal}`, col2X + doc.getTextWidth(origCode) + 1.5, y + 5.6);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...PALETTE.slate);
    const origDesc = seg.origin.replace(/^[A-Z]{3}\s*-\s*/i, '') || seg.originCity || '';
    const origLines = doc.splitTextToSize(origDesc, 29).slice(0, 2);
    doc.text(origLines, col2X, y + 9.6);

    // Col 3: Departure Time + Date (x: margin + 73 .. margin + 96)
    const col3X = margin + 73;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PALETTE.navy);
    doc.text(safeText(seg.departureTime, '--:--'), col3X, y + 5.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...PALETTE.slate);
    doc.text(formatDate(seg.departureDate, true), col3X, y + 10.2, { maxWidth: 23 });

    // Vector Arrow between Departure & Arrival
    drawArrowRight(doc, margin + 98, margin + 103.5, y + 6.5, PALETTE.blue);

    // Col 4: Destination IATA + Airport/City (x: margin + 106 .. margin + 135)
    const col4X = margin + 106;
    const destCode = seg.destinationIata || seg.destination.slice(0, 3).toUpperCase();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PALETTE.navy);
    doc.text(destCode, col4X, y + 5.8);
    if (seg.destinationTerminal) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...PALETTE.blue);
      doc.text(`T${seg.destinationTerminal}`, col4X + doc.getTextWidth(destCode) + 1.5, y + 5.6);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...PALETTE.slate);
    const destDesc = seg.destination.replace(/^[A-Z]{3}\s*-\s*/i, '') || seg.destinationCity || '';
    const destLines = doc.splitTextToSize(destDesc, 28).slice(0, 2);
    doc.text(destLines, col4X, y + 9.6);

    // Col 5: Arrival Time + Date (+Nd) (x: margin + 137 .. margin + 160)
    const col5X = margin + 137;
    const dayDiff = computeFlightDateDayDiff(seg.departureDate, seg.arrivalDate);
    const arrTimeStr = safeText(seg.arrivalTime, '--:--');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PALETTE.navy);
    doc.text(arrTimeStr, col5X, y + 5.8);
    const arrTimeW = doc.getTextWidth(arrTimeStr);
    if (dayDiff > 0) {
      doc.setFontSize(6.5);
      doc.setTextColor(...PALETTE.blue);
      doc.text(`+${dayDiff}d`, col5X + arrTimeW + 2.0, y + 5.3);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...PALETTE.slate);
    doc.text(formatDate(seg.arrivalDate, true), col5X, y + 10.2, { maxWidth: 23 });

    // Col 6: Baggage Pill (right aligned, clean gap from Col 5)
    const pillW = 21;
    const pillX = pageWidth - margin - pillW - 1.5;
    doc.setFillColor(...PALETTE.skySoft);
    doc.setDrawColor(...PALETTE.border);
    doc.roundedRect(pillX, y + 2.5, pillW, 10.5, 1.5, 1.5, 'FD');
    drawBaggageIcon(doc, pillX + 2.0, y + 4.4, PALETTE.navy);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...PALETTE.navy);
    doc.text(safeText(seg.checkInBaggage, 'As per fare'), pillX + 6.0, y + 6.8, { maxWidth: pillW - 6.5 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.0);
    doc.setTextColor(...PALETTE.slate);
    doc.text(`Cabin: ${safeText(seg.cabinBaggage, '7 kg')}`, pillX + 2.0, y + 11.2, { maxWidth: pillW - 3 });

    y += 16.5;

    // Layover Pill between consecutive segments
    if (hasLayoverAfter) {
      const layLabel = [
        seg.layoverDuration ? `Layover: ${seg.layoverDuration}` : '',
        seg.layoverAirport ? `${seg.layoverAirport}` : '',
        !seg.layoverDuration && seg.transitInfo ? seg.transitInfo : '',
      ]
        .filter(Boolean)
        .join('  |  ');

      doc.setFillColor(...PALETTE.skySoft);
      doc.setDrawColor(...PALETTE.border);
      doc.roundedRect(margin + 12, y - 0.5, contentWidth - 16, 6.5, 1.5, 1.5, 'FD');

      const centerX = margin + 12 + (contentWidth - 16) / 2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      const txtW = doc.getTextWidth(layLabel);
      drawClockIcon(doc, centerX - txtW / 2 - 3, y + 2.75, 1.4, PALETTE.blue);
      doc.setTextColor(...PALETTE.charcoal);
      doc.text(layLabel, centerX + 1.5, y + 3.8, { align: 'center' });

      y += 8.2;
    }
  }

  return y + 3;
}

function renderFlightTemplate(doc: jsPDF, data: QuotationPdfData, startY: number, margin: number): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;
  const details = data.flightDetails!;
  const currency = details.currency || data.currency || 'INR';
  const options: FlightQuotationOption[] = details.options || [];
  let y = startY;

  // Multi-Option Comparison Table if > 1 option
  if (options.length > 1) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...PALETTE.navy);
    doc.text('FLIGHT OPTIONS COMPARISON', margin, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin, top: 18, bottom: 18 },
      head: [['Option', 'Airline & Route', 'Duration / Class', 'Fare Type', 'Total Fare', 'Tag']],
      body: options.map((opt, idx) => {
        const first = opt.segments[0];
        const canonical = opt.segments.length
          ? computeCanonicalFlightRoute({
              segments: opt.segments,
              tripType: opt.tripType || details.tripType,
            })
          : null;
        const routeStr = canonical ? canonical.headlineRouteAscii : '-';
        const airlines = Array.from(new Set(opt.segments.map((s) => s.airlineName).filter(Boolean))).join(', ') || opt.airlineSummary || '-';
        const durStr = [opt.onwardDuration ? `Onw: ${opt.onwardDuration}` : '', opt.returnDuration ? `Ret: ${opt.returnDuration}` : ''].filter(Boolean).join(' / ') || '-';
        const clsStr = opt.fareBasis || first?.cabinClass?.replace(/_/g, ' ') || 'Economy';
        const isRec = Boolean(opt.isRecommended || details.recommendedOptionId === opt.id);
        return [
          opt.optionLabel || `Option ${idx + 1}`,
          `${airlines}\n${routeStr}`,
          `${durStr}\n${clsStr}`,
          opt.fareType || opt.refundability || 'Standard',
          formatCurrency(opt.pricing.totalAmountInr, currency),
          isRec ? 'RECOMMENDED' : 'Alternative',
        ];
      }),
      theme: 'grid',
      headStyles: { fillColor: PALETTE.navy, textColor: 255, fontSize: 7.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 7.3, textColor: PALETTE.charcoal, cellPadding: 2.3 },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 26 },
        4: { halign: 'right', fontStyle: 'bold', cellWidth: 29, textColor: PALETTE.navy },
        5: { halign: 'center', fontStyle: 'bold', cellWidth: 29 },
      },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  // Render Each Option
  for (let idx = 0; idx < options.length; idx++) {
    const opt = options[idx];
    const isRec = Boolean(opt.isRecommended || details.recommendedOptionId === opt.id);

    if (idx > 0) {
      y = ensureSpace(doc, y, 45);
    }

    // Option Summary Strip (Airline | Class | Fare Type | Total Fare)
    y = ensureSpace(doc, y, 18);
    doc.setFillColor(...PALETTE.skySoft);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y, contentWidth, 14.5, 2, 2, 'FD');

    const airlines = Array.from(new Set(opt.segments.map((s) => s.airlineName).filter(Boolean))).join(' / ') || opt.airlineSummary || 'Airline';
    const classLabel = opt.fareBasis || opt.segments[0]?.cabinClass?.replace(/_/g, ' ') || 'Economy';
    const fareTypeLabel = opt.fareType || opt.refundability || 'Standard';
    const totalFareStr = formatCurrency(opt.pricing.totalAmountInr, currency);

    const c1 = margin + 4;
    const c2 = margin + contentWidth * 0.34;
    const c3 = margin + contentWidth * 0.56;
    const c4 = pageWidth - margin - 4;

    if (options.length > 1) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(...PALETTE.blue);
      doc.text(`OPTION ${idx + 1}${isRec ? ' • RECOMMENDED' : ''}`, c1, y + 4.3, { maxWidth: contentWidth * 0.3 });
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...PALETTE.slate);
      doc.text('Airline', c1, y + 4.3);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PALETTE.navy);
    doc.text(airlines, c1, y + 10.5, { maxWidth: contentWidth * 0.3 });

    doc.setDrawColor(...PALETTE.border);
    doc.line(c2 - 3, y + 2.5, c2 - 3, y + 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PALETTE.slate);
    doc.text('Class', c2, y + 4.3);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...PALETTE.charcoal);
    doc.text(classLabel, c2, y + 10.2, { maxWidth: contentWidth * 0.2 });

    doc.line(c3 - 3, y + 2.5, c3 - 3, y + 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PALETTE.slate);
    doc.text('Fare Type', c3, y + 4.3);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...PALETTE.charcoal);
    doc.text(fareTypeLabel, c3, y + 10.2, { maxWidth: contentWidth * 0.22 });

    doc.line(c4 - 38, y + 2.5, c4 - 38, y + 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PALETTE.slate);
    doc.text('Total Fare', c4, y + 4.3, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...PALETTE.blue);
    doc.text(totalFareStr, c4, y + 10.8, { align: 'right' });

    y += 18;

    // Group segments by legType
    const onwardSegs = opt.segments.filter((s) => !s.legType || s.legType === 'ONWARD');
    const returnSegs = opt.segments.filter((s) => s.legType === 'RETURN');
    const multiSegs = opt.segments.filter((s) => s.legType === 'LEG');

    if (onwardSegs.length > 0) {
      y = drawJourneyCard(doc, y, margin, 'Onward Journey', opt.onwardDuration, onwardSegs);
    }
    if (returnSegs.length > 0) {
      y = drawJourneyCard(doc, y, margin, 'Return Journey', opt.returnDuration, returnSegs);
    }
    if (multiSegs.length > 0) {
      y = drawJourneyCard(doc, y, margin, 'Multi-City Journey', undefined, multiSegs);
    }

    // Always render itemized passenger-wise / tax / charges / discount / total fare breakdown
    const p = opt.pricing;
    if (p) {
      y = ensureSpace(doc, y, 25);
      const breakdownRows: any[] = [];
      const adults = Math.max(1, p.adultsCount || 1);
      const isGroupBasis = p.pricingBasis === 'TOTAL_GROUP';
      const aUnit = p.adultFarePerPax ?? p.baseFarePerPax ?? 0;
      const aTotal = p.adultFareTotal ?? (isGroupBasis ? aUnit : adults * aUnit);

      breakdownRows.push([
        isGroupBasis
          ? `Adult Fare (${adults} Adult${adults > 1 ? 's' : ''} - Group Total)`
          : `Adult Fare (${adults} x ${formatCurrency(aUnit, currency)})`,
        formatCurrency(aTotal, currency),
      ]);

      if ((p.childrenCount || 0) > 0) {
        const cUnit = p.childFarePerPax ?? p.baseFarePerPax ?? 0;
        const cTotal = p.childFareTotal ?? (isGroupBasis ? cUnit : p.childrenCount * cUnit);
        breakdownRows.push([
          isGroupBasis
            ? `Child Fare (${p.childrenCount} Child${p.childrenCount > 1 ? 'ren' : ''} - Group Total)`
            : `Child Fare (${p.childrenCount} x ${formatCurrency(cUnit, currency)})`,
          formatCurrency(cTotal, currency),
        ]);
      }

      if ((p.infantsCount || 0) > 0) {
        const iUnit = p.infantFarePerPax ?? p.baseFarePerPax ?? 0;
        const iTotal = p.infantFareTotal ?? (isGroupBasis ? iUnit : p.infantsCount * iUnit);
        breakdownRows.push([
          isGroupBasis
            ? `Infant Fare (${p.infantsCount} Infant${p.infantsCount > 1 ? 's' : ''} - Group Total)`
            : `Infant Fare (${p.infantsCount} x ${formatCurrency(iUnit, currency)})`,
          formatCurrency(iTotal, currency),
        ]);
      }

      if ((p.taxesAndFees || 0) > 0) {
        breakdownRows.push(['Airline Taxes & Airport Fees', formatCurrency(p.taxesAndFees, currency)]);
      }
      if ((p.additionalCharges || 0) > 0) {
        breakdownRows.push(['Additional / Service Charges', formatCurrency(p.additionalCharges, currency)]);
      }
      if ((p.discountInr || 0) > 0) {
        breakdownRows.push(['Discount', `- ${formatCurrency(p.discountInr, currency)}`]);
      }
      breakdownRows.push(['Total Payable', formatCurrency(p.totalAmountInr, currency)]);

      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin, top: 18, bottom: 18 },
        head: [['Fare Breakdown Component', 'Amount']],
        body: breakdownRows,
        theme: 'grid',
        headStyles: { fillColor: PALETTE.skySoft, textColor: PALETTE.navy, fontSize: 7.5, fontStyle: 'bold' },
        bodyStyles: { fontSize: 7.3, textColor: PALETTE.charcoal, cellPadding: 2 },
        didParseCell: (hookData: any) => {
          if (hookData.section === 'body' && hookData.row.index === breakdownRows.length - 1) {
            hookData.cell.styles.fontStyle = 'bold';
            hookData.cell.styles.fillColor = PALETTE.skySoft;
            hookData.cell.styles.textColor = PALETTE.navy;
          }
        },
        columnStyles: {
          1: { halign: 'right', fontStyle: 'bold', cellWidth: 42 },
        },
      });
      y = (doc as any).lastAutoTable.finalY + 5;
    }

    // Option-specific customer-facing details & policies (never include internalStaffNotes / internalRemarks)
    const optTitle = opt.optionLabel || `Option ${idx + 1}`;
    const optPolicies: Array<{ label: string; text: string }> = [];
    if (opt.fareValidity && opt.fareValidity.trim()) {
      optPolicies.push({ label: `${optTitle} • Fare Validity`, text: opt.fareValidity.trim() });
    }
    if (opt.customerRemarks && opt.customerRemarks.trim()) {
      optPolicies.push({ label: `${optTitle} • Customer Remarks`, text: opt.customerRemarks.trim() });
    }
    if (opt.generalPolicies && opt.generalPolicies.trim()) {
      optPolicies.push({ label: `${optTitle} • General Policies`, text: opt.generalPolicies.trim() });
    }
    if (opt.cancellationReschedulingDetails && opt.cancellationReschedulingDetails.trim()) {
      optPolicies.push({
        label: `${optTitle} • Cancellation & Rescheduling Details`,
        text: opt.cancellationReschedulingDetails.trim(),
      });
    }
    if (optPolicies.length > 0) {
      for (const pol of optPolicies) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        const lines = doc.splitTextToSize(pol.text, contentWidth - 8);
        const boxH = Math.max(13, 8.5 + lines.length * 3.5);
        y = ensureSpace(doc, y, boxH + 3);
        doc.setFillColor(...PALETTE.iceLight);
        doc.setDrawColor(...PALETTE.border);
        doc.setLineWidth(0.25);
        doc.roundedRect(margin, y, contentWidth, boxH, 1.5, 1.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.6);
        doc.setTextColor(...PALETTE.navy);
        doc.text(pol.label, margin + 4, y + 5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(...PALETTE.charcoal);
        doc.text(lines, margin + 4, y + 9.2);
        y += boxH + 3;
      }
    }
  }

  // General Fare & Customer Remarks Section (when present)
  const generalFareTexts = [
    details.fareRemarks?.trim() ? `General Fare & Baggage Remarks: ${details.fareRemarks.trim()}` : '',
    data.customerNotes?.trim() ? `Customer Remarks: ${data.customerNotes.trim()}` : '',
  ].filter(Boolean);

  if (generalFareTexts.length > 0) {
    const gfText = generalFareTexts.join('\n');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    const gfLines = doc.splitTextToSize(gfText, contentWidth - 8);
    const gfH = Math.max(14, 9 + gfLines.length * 3.6);
    y = ensureSpace(doc, y, gfH + 4);
    doc.setFillColor(...PALETTE.skySoft);
    doc.setDrawColor(...PALETTE.brandOrange);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, contentWidth, gfH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...PALETTE.navy);
    doc.text('General Fare & Remarks', margin + 4, y + 5.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...PALETTE.charcoal);
    doc.text(gfLines, margin + 4, y + 10.2);
    y += gfH + 4;
  }

  // Primary Option for Bottom Total Card
  const primaryOpt =
    options.find((o) => o.id === details.selectedOptionId) ||
    options.find((o) => o.isRecommended || o.id === details.recommendedOptionId) ||
    options[0];
  const primaryFare = primaryOpt ? formatCurrency(primaryOpt.pricing.totalAmountInr, currency) : formatCurrency(data.totalPayableAmountInr, currency);
  const firstBag = primaryOpt?.segments?.[0]?.checkInBaggage || 'As per airline policy';
  const primaryFareType = primaryOpt?.fareType || 'As per airline rules';

  const notes = [
    '100% advance payment is required before ticket issuance.',
    'Fares and seat availability are dynamic and subject to change until ticket issuance.',
    `Baggage allowance: ${firstBag} per passenger (as per airline policy).`,
    `Ticket fare type: ${primaryFareType}.`,
    'Schedule, terminals, and timings are subject to airline operational changes.',
    details.fareRemarks || data.customerNotes || 'Passport must be valid for at least 6 months for international travel.',
  ].filter(Boolean);

  if (details.cancellationReissueDetails && details.cancellationReissueDetails.trim()) {
    y = ensureSpace(doc, y, 22);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    const crLines = doc.splitTextToSize(details.cancellationReissueDetails.trim(), contentWidth - 8);
    const crH = Math.max(14, 9 + crLines.length * 3.6);
    y = ensureSpace(doc, y, crH + 4);
    doc.setFillColor(...PALETTE.iceLight);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y, contentWidth, crH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...PALETTE.navy);
    doc.text('Cancellation & Reissue Details', margin + 4, y + 5.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...PALETTE.charcoal);
    doc.text(crLines, margin + 4, y + 10.2);
    y += crH + 4;
  }

  y = drawNotesAndTotalSummary(
    doc,
    y,
    margin,
    notes,
    options.length > 1 ? 'Recommended Total Fare' : 'Total Fare',
    primaryFare,
    `(All Inclusive • Valid till ${formatDate(data.validUntil)})`
  );

  y = drawTermsAndBankSection(doc, y, margin, data);
  return y;
}

// ==========================================
// 2. HOTEL QUOTATION TEMPLATE
// ==========================================

function renderHotelTemplate(doc: jsPDF, data: QuotationPdfData, startY: number, margin: number): number {
  const currency = data.currency || 'INR';
  let y = startY;

  const h = data.hotelDetails;
  const nights = data.durationNights || 1;
  const hotelRows: string[][] = [
    ['Hotel / Resort Name', safeText(h?.hotelName, data.title)],
    ['Destination / Location', safeText(h?.location, safeText(data.destination, 'Confirmed Destination'))],
    ['Room Category', safeText(h?.roomType, safeText(data.hotelCategory, 'Deluxe Room'))],
    ['Occupancy & Rooms', `${data.adultsCount} Adult(s)${data.childrenCount > 0 ? `, ${data.childrenCount} Child(ren)` : ''} • ${data.roomsCount} Room(s)`],
    ['Check-In', `${formatDate(data.travelStartDate)} (${safeText(h?.checkInTime, '02:00 PM')})`],
    ['Check-Out', `${formatDate(data.travelEndDate)} (${safeText(h?.checkOutTime, '11:00 AM')})`],
    ['Total Stay Duration', `${nights} Night(s)`],
    ['Meal Plan', safeText(h?.mealPlan, safeText(data.mealPlan, 'Breakfast Included (CP)'))],
  ];
  if (h?.perks && h.perks.length > 0) {
    hotelRows.push(['Exclusive Resort Perks', h.perks.join('  •  ')]);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PALETTE.navy);
  doc.text('ACCOMMODATION & STAY DETAILS', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, top: 18, bottom: 18 },
    head: [['Stay Specification', 'Confirmed Details']],
    body: hotelRows,
    theme: 'grid',
    headStyles: { fillColor: PALETTE.navy, textColor: 255, fontSize: 8, fontStyle: 'bold' },
    bodyStyles: { fontSize: 7.8, textColor: PALETTE.charcoal, cellPadding: 2.5 },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold', textColor: PALETTE.navy, fillColor: PALETTE.iceLight },
      1: { cellWidth: 'auto' },
    },
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  y = drawInclusionsExclusions(doc, y, margin, data.inclusions, data.exclusions);
  y = drawStandardPricingTable(doc, y, margin, data, currency);

  const notes = [
    'Standard hotel check-in and check-out timings apply unless early check-in/late check-out is confirmed.',
    'Rooms are subject to availability at the time of final booking confirmation.',
    data.customerNotes || 'Valid photo ID / passport required at hotel check-in.',
  ];
  y = drawNotesAndTotalSummary(
    doc,
    y,
    margin,
    notes,
    'Total Stay Fare',
    formatCurrency(data.totalPayableAmountInr, currency),
    `(Inclusive of applicable taxes • ${nights} Night(s))`
  );
  return drawTermsAndBankSection(doc, y, margin, data);
}

// ==========================================
// 3. TOUR PACKAGE QUOTATION TEMPLATE
// ==========================================

function renderPackageTemplate(doc: jsPDF, data: QuotationPdfData, startY: number, margin: number): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;
  const currency = data.currency || 'INR';
  let y = startY;

  // Package Highlights Strip
  const highlights: Array<[string, string]> = [
    ['Accommodation', safeText(data.hotelCategory, 'Selected Hotels')],
    ['Meal Plan', safeText(data.mealPlan, 'As per Itinerary')],
    ['Transfers & Sightseeing', safeText(data.transportType, 'Private Vehicle')],
    [
      'Duration',
      data.durationNights || data.durationDays
        ? `${data.durationNights || 0}N / ${data.durationDays || (data.durationNights || 0) + 1}D`
        : 'Custom',
    ],
  ];

  doc.setFillColor(...PALETTE.skySoft);
  doc.setDrawColor(...PALETTE.border);
  doc.roundedRect(margin, y, contentWidth, 13.5, 2, 2, 'FD');
  const stepW = contentWidth / 4;
  highlights.forEach(([lbl, val], idx) => {
    const hx = margin + idx * stepW + 3.5;
    if (idx > 0) {
      doc.setDrawColor(...PALETTE.border);
      doc.line(margin + idx * stepW, y + 2.5, margin + idx * stepW, y + 11);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...PALETTE.slate);
    doc.text(lbl, hx, y + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...PALETTE.navy);
    doc.text(val, hx, y + 10, { maxWidth: stepW - 6 });
  });
  y += 17.5;

  // Day-by-Day Itinerary
  if (data.itineraryDays && data.itineraryDays.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PALETTE.navy);
    doc.text('DAY-BY-DAY TOUR ITINERARY', margin, y);
    y += 3;

    const itineraryRows = data.itineraryDays.map((day) => {
      const extras = [
        day.stayDestination ? `Stay: ${day.stayDestination}` : '',
        day.meals ? `Meals: ${day.meals}` : '',
      ]
        .filter(Boolean)
        .join('  |  ');
      return [
        `DAY ${day.dayNumber}`,
        `${day.title}\n${day.description}${extras ? `\n[${extras}]` : ''}`,
      ];
    });

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin, top: 18, bottom: 18 },
      head: [['Day', 'Itinerary Schedule, Transfers & Sightseeing']],
      body: itineraryRows,
      theme: 'grid',
      rowPageBreak: 'avoid',
      headStyles: { fillColor: PALETTE.navy, textColor: 255, fontSize: 8, fontStyle: 'bold' },
      styles: { fontSize: 7.5, textColor: PALETTE.charcoal, cellPadding: 2.6, overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 18, fontStyle: 'bold', textColor: PALETTE.blue, halign: 'center', fillColor: PALETTE.iceLight },
        1: { cellWidth: 'auto' },
      },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  y = drawInclusionsExclusions(doc, y, margin, data.inclusions, data.exclusions);
  y = drawStandardPricingTable(doc, y, margin, data, currency);

  const notes = [
    '25% advance token required to initiate hotel & transport reservations.',
    'Itinerary sequence may be adjusted locally due to weather or traffic conditions.',
    data.customerNotes || 'Package rates are subject to availability at time of confirmation.',
  ];
  y = drawNotesAndTotalSummary(
    doc,
    y,
    margin,
    notes,
    'Total Package Investment',
    formatCurrency(data.totalPayableAmountInr, currency),
    `(All Inclusive • ${data.adultsCount} Adult(s)${data.childrenCount > 0 ? `, ${data.childrenCount} Child(ren)` : ''})`
  );
  return drawTermsAndBankSection(doc, y, margin, data);
}

// ==========================================
// 4. CUSTOM TRAVEL QUOTATION TEMPLATE
// ==========================================

function renderCustomTemplate(doc: jsPDF, data: QuotationPdfData, startY: number, margin: number): number {
  const currency = data.currency || 'INR';
  let y = startY;

  // Optional Itinerary if Custom Travel includes day-wise plan
  if (data.itineraryDays && data.itineraryDays.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PALETTE.navy);
    doc.text('BESPOKE TRAVEL PLAN', margin, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin, top: 18, bottom: 18 },
      head: [['Day', 'Planned Services & Experiences']],
      body: data.itineraryDays.map((d) => [
        `DAY ${d.dayNumber}`,
        `${d.title}\n${d.description}${d.stayDestination ? `\nStay: ${d.stayDestination}` : ''}${d.meals ? ` | Meals: ${d.meals}` : ''}`,
      ]),
      theme: 'grid',
      rowPageBreak: 'avoid',
      headStyles: { fillColor: PALETTE.navy, textColor: 255, fontSize: 8, fontStyle: 'bold' },
      styles: { fontSize: 7.5, textColor: PALETTE.charcoal, cellPadding: 2.5, overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 18, fontStyle: 'bold', textColor: PALETTE.blue, halign: 'center', fillColor: PALETTE.iceLight },
      },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  y = drawStandardPricingTable(doc, y, margin, data, currency, 'ITEMIZED SERVICES & PRICING');
  y = drawInclusionsExclusions(doc, y, margin, data.inclusions, data.exclusions);

  const notes = [
    'Custom services are quoted based on current supplier tariffs and availability.',
    data.customerNotes || 'Please review all itemized services prior to booking confirmation.',
  ];
  y = drawNotesAndTotalSummary(
    doc,
    y,
    margin,
    notes,
    'Total Custom Quote',
    formatCurrency(data.totalPayableAmountInr, currency),
    `(Valid until ${formatDate(data.validUntil)})`
  );
  return drawTermsAndBankSection(doc, y, margin, data);
}

// ==========================================
// SHARED INCLUSIONS / EXCLUSIONS & PRICING
// ==========================================

function drawInclusionsExclusions(
  doc: jsPDF,
  currentY: number,
  margin: number,
  inclusions: string[],
  exclusions: string[]
): number {
  if (inclusions.length === 0 && exclusions.length === 0) return currentY;
  const contentWidth = doc.internal.pageSize.getWidth() - margin * 2;
  let y = ensureSpace(doc, currentY, 35);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PALETTE.navy);
  doc.text('INCLUSIONS & EXCLUSIONS', margin, y);
  y += 3;

  const maxLen = Math.max(inclusions.length, exclusions.length);
  const rows: string[][] = [];
  for (let i = 0; i < maxLen; i++) {
    rows.push([
      inclusions[i] ? `[+] ${inclusions[i]}` : '',
      exclusions[i] ? `[-] ${exclusions[i]}` : '',
    ]);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, top: 18, bottom: 18 },
    head: [['Included in Quotation', 'Excluded from Quotation']],
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: PALETTE.navy, textColor: 255, fontSize: 7.8, fontStyle: 'bold' },
    styles: { fontSize: 7.2, textColor: PALETTE.charcoal, cellPadding: 2, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: contentWidth / 2, textColor: PALETTE.emerald },
      1: { cellWidth: contentWidth / 2, textColor: PALETTE.crimson },
    },
  });

  return (doc as any).lastAutoTable.finalY + 6;
}

function drawStandardPricingTable(
  doc: jsPDF,
  currentY: number,
  margin: number,
  data: QuotationPdfData,
  currency: string,
  heading = 'ITEMIZED PRICING & TAX BREAKDOWN'
): number {
  let y = ensureSpace(doc, currentY, 45);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PALETTE.navy);
  doc.text(heading, margin, y);
  y += 3;

  const rows: any[] = [];
  if (data.lineItems && data.lineItems.length > 0) {
    data.lineItems.forEach((item, idx) => {
      const catPrefix = item.serviceCategory ? `[${item.serviceCategory}] ` : '';
      rows.push([
        String(item.itemOrder || idx + 1),
        `${catPrefix}${item.description}`,
        String(item.quantity),
        formatCurrency(item.unitPriceInr, currency),
        formatCurrency(item.totalAmountInr, currency),
      ]);
    });
  } else {
    if (data.pricingBasis === 'PER_PERSON' && data.unitAdultPriceInr) {
      rows.push([
        '1',
        `Adult Package Rate (${data.adultsCount} Adult(s) × ${formatCurrency(data.unitAdultPriceInr, currency)})`,
        String(data.adultsCount),
        formatCurrency(data.unitAdultPriceInr, currency),
        formatCurrency(data.unitAdultPriceInr * Math.max(1, data.adultsCount), currency),
      ]);
      if ((data.childrenCount || 0) > 0 && (data.childPricePerPaxInr || 0) > 0) {
        rows.push([
          '1b',
          `Child Package Rate (${data.childrenCount} Child(ren) × ${formatCurrency(data.childPricePerPaxInr!, currency)})`,
          String(data.childrenCount),
          formatCurrency(data.childPricePerPaxInr!, currency),
          formatCurrency(data.childPricePerPaxInr! * data.childrenCount, currency),
        ]);
      }
      if ((data.infantsCount || 0) > 0 && (data.infantPricePerPaxInr || 0) > 0) {
        rows.push([
          '1c',
          `Infant Package Rate (${data.infantsCount} Infant(s) × ${formatCurrency(data.infantPricePerPaxInr!, currency)})`,
          String(data.infantsCount),
          formatCurrency(data.infantPricePerPaxInr!, currency),
          formatCurrency(data.infantPricePerPaxInr! * data.infantsCount!, currency),
        ]);
      }
    } else {
      rows.push([
        '1',
        `Base Package / Accommodation (${data.adultsCount} Adults${data.childrenCount > 0 ? `, ${data.childrenCount} Children` : ''}, ${data.roomsCount} Rooms)`,
        '1',
        formatCurrency(data.basePriceInr, currency),
        formatCurrency(data.basePriceInr, currency),
      ]);
    }
    if (data.transportChargesInr && data.transportChargesInr > 0) {
      rows.push(['2', 'Private Transfers & Sightseeing', '1', formatCurrency(data.transportChargesInr, currency), formatCurrency(data.transportChargesInr, currency)]);
    }
    if (data.additionalServices && data.additionalServices.length > 0) {
      data.additionalServices.forEach((svc, idx) => {
        const lineTotal = (Number(svc.quantity) || 1) * (Number(svc.unitPriceInr) || 0);
        rows.push([
          `3.${idx + 1}`,
          svc.title || 'Additional Service',
          String(svc.quantity || 1),
          formatCurrency(svc.unitPriceInr || 0, currency),
          formatCurrency(lineTotal, currency),
        ]);
      });
    } else if (data.additionalServicesTotalInr && data.additionalServicesTotalInr > 0) {
      rows.push(['3', 'Additional Services / Supplements', '1', formatCurrency(data.additionalServicesTotalInr, currency), formatCurrency(data.additionalServicesTotalInr, currency)]);
    }
    if (data.extraChargesInr && data.extraChargesInr > 0) {
      rows.push(['4', 'Extra Charges / Supplements', '1', formatCurrency(data.extraChargesInr, currency), formatCurrency(data.extraChargesInr, currency)]);
    }
  }

  rows.push(['', 'Gross Subtotal', '', '', formatCurrency(data.grossSubtotalInr, currency)]);
  if (data.discountAmountInr > 0) {
    const discLabel =
      data.discountType === 'PERCENTAGE'
        ? `Special Discount (${data.discountValue}%)`
        : 'Special Client Discount';
    rows.push(['', discLabel, '', '', `- ${formatCurrency(data.discountAmountInr, currency)}`]);
    rows.push(['', 'Taxable Amount', '', '', formatCurrency(data.taxableSubtotalInr, currency)]);
  }
  if (data.taxAmountInr > 0) {
    rows.push([
      '',
      `GST (${data.taxPercent}%) - CGST (${(data.taxPercent / 2).toFixed(1)}%) + SGST (${(data.taxPercent / 2).toFixed(1)}%)`,
      '',
      '',
      `+ ${formatCurrency(data.taxAmountInr, currency)}`,
    ]);
  }
  rows.push(['', 'TOTAL PAYABLE AMOUNT', '', '', formatCurrency(data.totalPayableAmountInr, currency)]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, top: 18, bottom: 18 },
    head: [['#', 'Service / Item Description', 'Qty', 'Unit Rate', 'Total Amount']],
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: PALETTE.navy, textColor: 255, fontSize: 7.8, fontStyle: 'bold' },
    styles: { fontSize: 7.4, textColor: PALETTE.charcoal, cellPadding: 2.2 },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 13, halign: 'center' },
      3: { cellWidth: 28, halign: 'right' },
      4: { cellWidth: 34, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (hookData: any) => {
      if (hookData.row.index === rows.length - 1) {
        hookData.cell.styles.fillColor = PALETTE.skySoft;
        hookData.cell.styles.textColor = PALETTE.navy;
        hookData.cell.styles.fontSize = 8.2;
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
  });

  return (doc as any).lastAutoTable.finalY + 6;
}

// ==========================================
// MAIN ENTRY POINT
// ==========================================

export function generateQuotationPdf(data: QuotationPdfData): Buffer {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const margin = 13;
  let currentY = drawFirstPageHeader(doc, data, margin);

  if (data.quotationType === 'FLIGHT' && data.flightDetails) {
    renderFlightTemplate(doc, data, currentY, margin);
  } else if (data.quotationType === 'HOTEL') {
    renderHotelTemplate(doc, data, currentY, margin);
  } else if (data.quotationType === 'CUSTOM') {
    renderCustomTemplate(doc, data, currentY, margin);
  } else {
    renderPackageTemplate(doc, data, currentY, margin);
  }

  drawContinuationHeadersAndFooters(doc, data, margin);

  const arrayBuffer = doc.output('arraybuffer');
  return Buffer.from(arrayBuffer);
}
