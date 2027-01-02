import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth/rbac';
import { buildDepartureReminderEmailHtml } from '@/lib/flights/passenger-care';
import { sendCustomerEmail } from '@/lib/integrations/email-service';

export const dynamic = 'force-dynamic';

/**
 * Admin-only isolated test trigger for the 24-hour pre-departure reminder email.
 * Does NOT touch production bookings, customer records, or the real 24h scheduler.
 */
export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user || !['OWNER', 'SUPER_ADMIN', 'ADMIN'].includes(user.role)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized. Admin access required.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const recipient = String(body?.to || 'tirthchaudhary2957@gmail.com').trim();
    if (!recipient || !recipient.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'Valid recipient email is required.' },
        { status: 400 }
      );
    }

    // 25 January 2027 19:30 IST = 2027-01-25T14:00:00.000Z
    const departureDt = new Date('2027-01-25T14:00:00.000Z');
    const html = buildDepartureReminderEmailHtml({
      isTest: true,
      passengerName: 'Tirth Patel',
      bookingReference: 'TEST-VARNI-001',
      pnr: 'TESTPNR',
      airline: 'American Airlines',
      flightNumber: 'AA 9208',
      origin: 'Ahmedabad (AMD)',
      originTerminal: '1',
      destination: 'Delhi (DEL)',
      destinationTerminal: '2',
      departureDateTime: departureDt,
      arrivalDateTimeLabel: '25 Jan 2027, 21:05 IST',
      baggageAllowance: '1 PC',
      connectingSegments: [
        {
          airline: 'American Airlines',
          flightNumber: 'AA 293',
          origin: 'Delhi (DEL)',
          originTerminal: '3',
          destination: 'New York JFK (JFK)',
          destinationTerminal: '8',
          departureDateTimeLabel: '25 Jan 2027, 23:55 IST',
          arrivalDateTimeLabel: '26 Jan 2027, 06:10 EST',
          baggageAllowance: '1 PC',
          layoverDuration: '2H 50M',
        },
      ],
    });

    const result = await sendCustomerEmail({
      to: recipient,
      toName: 'Tirth Patel',
      subject: '[TEST] 24-Hour Departure Reminder: Flight AA 9208 (PNR: TESTPNR) – Varni Holidays',
      customHtml: html,
    });

    return NextResponse.json({
      success: result.success,
      template: 'buildDepartureReminderEmailHtml (lib/flights/passenger-care.ts)',
      recipient: result.recipient,
      messageId: result.messageId,
      providerStatus: result.providerStatus,
      dispatchedAt: result.dispatchedAt,
      error: result.error,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to send test departure reminder' },
      { status: 500 }
    );
  }
}
