'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  getQuotationDetailsAction,
  acceptQuotationByTokenAction,
  selectQuotationOptionByTokenAction,
  requestQuotationChangesByTokenAction,
} from '@/app/actions/phase3';
import { COMPANY_CONTACT } from '@/lib/config/contact';
import {
  Printer,
  MessageSquare,
  ShieldCheck,
  CreditCard,
  Building,
  Phone,
  Calendar,
  Check,
  X,
  Compass,
} from 'lucide-react';

export default function PublicQuotationViewPage() {
  const params = useParams();
  const quotationId = params?.id as string;

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string>('');
  const [accepting, setAccepting] = useState(false);
  const [acceptNotice, setAcceptNotice] = useState<string | null>(null);
  const [selectingOption, setSelectingOption] = useState(false);
  const [changeModalOpen, setChangeModalOpen] = useState(false);
  const [changeRequestText, setChangeRequestText] = useState('');
  const [submittingChange, setSubmittingChange] = useState(false);

  useEffect(() => {
    async function load() {
      if (!quotationId) return;
      setLoading(true);
      const tokenParam =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('token') || ''
          : '';
      setAccessToken(tokenParam);
      const res = await getQuotationDetailsAction(quotationId, tokenParam || undefined);
      if (res.success) {
        setData(res);
      } else {
        setError(res.error || 'Quotation not found');
      }
      setLoading(false);
    }
    load();
  }, [quotationId]);

  const handlePrint = () => {
    window.print();
  };

  const handleSelectPackageOption = async (optIdx: number) => {
    if (!accessToken) return;
    setSelectingOption(true);
    const res = await selectQuotationOptionByTokenAction(quotationId, accessToken, optIdx);
    setSelectingOption(false);
    if (res.success) {
      setData((prev: any) =>
        prev
          ? {
              ...prev,
              quotation: {
                ...prev.quotation,
                selectedOptionIndex: res.selectedOptionIndex,
                totalAmountInr: res.totalAmountInr ?? prev.quotation.totalAmountInr,
              },
            }
          : prev
      );
      setAcceptNotice('Preferred option saved! Click "Accept Proposal" when ready to confirm.');
    }
  };

  const handleAcceptProposal = async () => {
    if (!data?.quotation || !accessToken) return;
    setAccepting(true);
    const res = await acceptQuotationByTokenAction(
      quotationId,
      accessToken,
      data.quotation.selectedOptionIndex ?? undefined
    );
    setAccepting(false);
    if (res.success) {
      setData((prev: any) =>
        prev ? { ...prev, quotation: { ...prev.quotation, status: 'ACCEPTED' } } : prev
      );
      setAcceptNotice('Proposal accepted! Our team has received your confirmation.');
    } else {
      setAcceptNotice(res.error || 'Could not accept proposal.');
    }
  };

  const handleSubmitChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !changeRequestText.trim()) return;
    setSubmittingChange(true);
    const res = await requestQuotationChangesByTokenAction(
      quotationId,
      accessToken,
      changeRequestText
    );
    setSubmittingChange(false);
    if (res.success) {
      setChangeModalOpen(false);
      setChangeRequestText('');
      setAcceptNotice('Modification request sent to your Varni Holidays specialist.');
    }
  };

  const handleConfirmWhatsApp = async () => {
    if (!data?.quotation) return;
    const q = data.quotation;
    if (accessToken && (q.status === 'DRAFT' || q.status === 'SENT')) {
      setAccepting(true);
      const res = await acceptQuotationByTokenAction(quotationId, accessToken);
      setAccepting(false);
      if (res.success) {
        setData((prev: any) => prev ? { ...prev, quotation: { ...prev.quotation, status: 'ACCEPTED' } } : prev);
        setAcceptNotice('Quotation accepted and recorded!');
      }
    }
    window.open(COMPANY_CONTACT.whatsapp.buildUrl(`Hello Varni Holidays Anand! I have reviewed quotation ${q.quotationNumber} for "${q.title}" (Total: ₹${(q.totalAmountInr ?? 0).toLocaleString('en-IN')}). I would like to proceed with the booking confirmation. Please guide me with next steps!`), '_blank');
  };

  const handleShareToCustomerWhatsApp = () => {
    if (!data?.quotation) return;
    const q = data.quotation;
    const c = data.customer;
    const rawPhone = (c?.phoneCountryCode || '+91') + (c?.phoneNumber || '');
    const cleanPhone = rawPhone.replace(/\D/g, '');
    const quoteUrl = typeof window !== 'undefined' ? window.location.href : `https://varni-holidays.vercel.app/quotation/${q.quotationNumber}`;
    const totalFormatted = (q.totalAmountInr ?? 0).toLocaleString('en-IN');
    const msg = encodeURIComponent(
      `Namaste ${c?.fullName || 'Valued Guest'} Ji 🙏\n\nGreetings from Varni Holidays Anand!\n\nHere is your official travel proposal & quotation for *${q.title || 'Your Journey'}*:\n\n📋 *Quotation Ref:* ${q.quotationNumber}\n💰 *Total Investment:* ₹${totalFormatted} (All Taxes Included)\n📅 *Validity:* ${new Date(q.validUntil).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}\n\n📄 *View & Print Official Quotation / PDF:* \n${quoteUrl}\n\nPlease review the itemized itinerary and inclusions. Feel free to reply here to confirm your reservations or ask any questions!\n\nWarm Regards,\n*Varni Holidays Anand*\n📞 +91 63570 50505`
    );
    window.open(`https://wa.me/${cleanPhone}?text=${msg}`, '_blank');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-8 text-slate-300">
        <div className="flex items-center gap-3 text-sm font-medium">
          <div className="w-5 h-5 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
          <span>Loading Official Quotation...</span>
        </div>
      </div>
    );
  }

  if (error || !data?.quotation) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6 text-slate-800">
        <div className="max-w-md w-full bg-white p-8 rounded-xl shadow-lg border border-slate-200 text-center space-y-4">
          <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
            <X size={24} />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Quotation Not Found</h2>
          <p className="text-xs text-slate-600">The requested proposal could not be retrieved or has expired.</p>
          <a
            href="/"
            className="inline-block px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold"
          >
            Visit Varni Holidays
          </a>
        </div>
      </div>
    );
  }

  const q = data.quotation;
  const c = data.customer;
  const lineItems = data.lineItems || q.lineItems || [];
  const isExpired = q.status === 'EXPIRED' || (q.validUntil ? new Date(q.validUntil).getTime() < Date.now() : false);
  const isFinalized = q.status === 'ACCEPTED' || q.status === 'REJECTED' || q.status === 'SUPERSEDED';

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 py-6 md:py-10 px-4 flex flex-col items-center">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm 10mm;
          }
          body, html, #__next, div {
            background: #ffffff !important;
            background-color: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
            box-shadow: none !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print, header, nav, aside {
            display: none !important;
          }
          .print-card {
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            background: #ffffff !important;
          }
        }
      `}</style>

      {/* Floating Action Header for Mobile & Desktop */}
      {acceptNotice && (
        <div className="no-print w-full max-w-4xl mb-3 p-3 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-semibold">
          {acceptNotice}
        </div>
      )}
      <div className="no-print w-full max-w-4xl mb-4 bg-slate-900 text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-amber-500 text-slate-950 font-bold flex items-center justify-center text-sm font-serif">
            V
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400 block">Varni Holidays Proposal</span>
            <span className="text-[11px] text-slate-300 font-mono">{q.quotationNumber}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={`/api/quotations/${quotationId}/pdf?download=1${accessToken ? `&token=${encodeURIComponent(accessToken)}` : ''}`}
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 inline-flex items-center gap-1.5 transition-colors"
          >
            <Printer size={13} className="text-amber-400" />
            <span>Download Official PDF</span>
          </a>
          <button
            onClick={handlePrint}
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 inline-flex items-center gap-1.5 transition-colors"
          >
            <Printer size={13} className="text-amber-400" />
            <span>Print View</span>
          </button>
          <button
            onClick={handleShareToCustomerWhatsApp}
            className="px-3.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#20ba59] text-xs font-bold text-slate-950 inline-flex items-center gap-1.5 transition-all shadow-md"
            title="Send proposal to client on WhatsApp"
          >
            <MessageSquare size={14} />
            <span>Send to Client via WhatsApp</span>
          </button>
          <button
            onClick={handleConfirmWhatsApp}
            disabled={accepting}
            className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-xs font-bold text-slate-950 inline-flex items-center gap-1.5 transition-all shadow-md"
          >
            <span>{q.status === 'ACCEPTED' ? 'Proposal Accepted ✓' : accepting ? 'Confirming...' : 'Accept & Confirm Booking'}</span>
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* LUXURY A4 QUOTATION SHEET                                      */}
      {/* ============================================================== */}
      <div className="print-card w-full max-w-4xl bg-white rounded-xl shadow-xl p-8 md:p-12 border border-slate-200 space-y-7">
        
        {/* Header & Letterhead */}
        <div className="pb-6 border-b-2 border-slate-950 flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-2xl font-serif font-black tracking-tight text-slate-950 uppercase">
                Varni Holidays
              </span>
              <span className="text-[10px] uppercase font-bold tracking-widest px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                Official Travel Proposal
              </span>
            </div>
            <p className="text-xs text-slate-600 font-medium">{COMPANY_CONTACT.address.full}</p>
            <p className="text-xs text-slate-500">Phone: {COMPANY_CONTACT.phone.display} • Email: {COMPANY_CONTACT.email.primary} • GSTIN: {COMPANY_CONTACT.gstin}</p>
          </div>

          <div className="md:text-right">
            <span className="text-xs uppercase tracking-wider font-bold text-slate-500 block">Proposal Reference</span>
            <span className="text-base font-mono font-bold text-slate-950 block">{q.quotationNumber}</span>
            <div className="text-xs text-slate-600 mt-1 space-y-0.5">
              <div>Issue Date: <strong className="text-slate-800">{new Date(q.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}</strong></div>
              <div>Valid Until: <strong className="text-amber-800">{new Date(q.validUntil).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}</strong></div>
            </div>
          </div>
        </div>

        {/* Guest & Trip Details Card */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs">
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block mb-1">
              Prepared Exclusively For
            </span>
            <div className="text-sm font-bold text-slate-950">{c?.fullName || 'Valued Guest'}</div>
            <div className="text-slate-700 font-mono mt-0.5 font-medium">{c?.phoneCountryCode || '+91'} {c?.phoneNumber}</div>
            <div className="text-slate-600">{c?.email || 'Direct Traveler'}</div>
            <div className="text-slate-500 mt-0.5">{c?.city || 'Anand, Gujarat'}</div>
          </div>

          <div className="md:text-right">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block mb-1">
              {q.quotationType === 'FLIGHT' ? 'Flight Quotation & Specialist' : 'Tour Package & Specialist'}
            </span>
            <div className="text-sm font-bold text-slate-950">{q.title}</div>
            {q.quotationType === 'FLIGHT' && q.destination && (
              <div className="text-slate-600 mt-0.5">Route: <strong className="text-slate-800">{q.destination}</strong></div>
            )}
            <div className="text-slate-600 mt-0.5">Specialist: <strong className="text-slate-800">{q.createdByName || 'Neel Patel'}</strong></div>
            <div className="text-slate-500">Concierge Desk: Varni Holidays Anand HQ</div>
          </div>
        </div>

        {/* Package Options Comparison (when multi-option package quote) */}
        {Array.isArray(q.packageOptions) && q.packageOptions.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs uppercase font-bold tracking-wider text-slate-700">
              Compare Package Tiers &amp; Select Your Preferred Option
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {q.packageOptions.map((opt: any, idx: number) => {
                const isSelected = (q.selectedOptionIndex ?? 0) === (opt.optionIndex ?? idx);
                return (
                  <div
                    key={idx}
                    className={`p-4 rounded-lg border text-xs flex flex-col justify-between space-y-3 ${
                      isSelected
                        ? 'border-slate-900 bg-amber-50/40 ring-1 ring-slate-900'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-slate-950 text-sm">{opt.label}</span>
                        {opt.isRecommended && (
                          <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase bg-amber-200 text-amber-950 rounded">
                            Recommended
                          </span>
                        )}
                      </div>
                      <div className="text-lg font-mono font-black text-emerald-700">
                        ₹{Number(opt.priceInr || 0).toLocaleString('en-IN')}
                      </div>
                      {opt.hotelCategory && <div className="text-slate-700">🏨 {opt.hotelCategory}</div>}
                      {opt.transportType && <div className="text-slate-700">🚗 {opt.transportType}</div>}
                      {opt.mealPlan && <div className="text-slate-700">🍽️ {opt.mealPlan}</div>}
                      {opt.notes && <div className="text-slate-500 pt-1">{opt.notes}</div>}
                    </div>
                    {accessToken && !isExpired && !isFinalized && (
                      <button
                        type="button"
                        disabled={selectingOption}
                        onClick={() => handleSelectPackageOption(opt.optionIndex ?? idx)}
                        className={`w-full py-2 rounded font-bold text-xs ${
                          isSelected
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-900'
                        }`}
                      >
                        {isSelected ? '✓ Selected Option' : 'Select This Option'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Day-by-Day Itinerary (for Package Quotes) */}
        {Array.isArray(q.itineraryDays) && q.itineraryDays.length > 0 && q.quotationType !== 'FLIGHT' && (
          <div className="space-y-3">
            <h3 className="text-xs uppercase font-bold tracking-wider text-slate-700">
              Day-Wise Tour Itinerary ({q.itineraryDays.length} Days)
            </h3>
            <div className="space-y-2">
              {q.itineraryDays.map((day: any, idx: number) => (
                <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded text-xs space-y-1">
                  <div className="font-bold text-slate-950">
                    Day {day.dayNumber}: {day.title}
                    {day.stayDestination ? ` • Overnight: ${day.stayDestination}` : ''}
                  </div>
                  <p className="text-slate-600">{day.description}</p>
                  {day.meals && <div className="text-[11px] text-slate-500">Meals: {day.meals}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Flight Options OR Itemized Services Breakdown */}
        {q.quotationType === 'FLIGHT' && q.flightDetails ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs uppercase font-bold tracking-wider text-slate-700">
                Flight Options ({q.flightDetails.options?.length || 0}) •{' '}
                {String(q.flightDetails.tripType || 'ONE_WAY').replace(/_/g, ' ')}
              </h3>
              <span className="text-xs text-slate-600 font-medium">
                Passengers: {q.flightDetails.adultsCount} Adult(s)
                {q.flightDetails.childrenCount > 0 ? `, ${q.flightDetails.childrenCount} Child(ren)` : ''}
                {q.flightDetails.infantsCount > 0 ? `, ${q.flightDetails.infantsCount} Infant(s)` : ''}
              </span>
            </div>

            {(q.flightDetails.options || []).map((opt: any, optIdx: number) => {
              const isRec = Boolean(opt.isRecommended || q.flightDetails.recommendedOptionId === opt.id);
              const curr = q.flightDetails.currency || q.currency || 'INR';
              return (
                <div
                  key={opt.id || optIdx}
                  className={`rounded-lg border p-4 space-y-3 ${
                    isRec ? 'border-amber-400 bg-amber-50/30' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-950">
                        {opt.optionLabel || `Option ${optIdx + 1}`}
                      </span>
                      {opt.airlineSummary && (
                        <span className="text-xs text-slate-500">• {opt.airlineSummary}</span>
                      )}
                      {isRec && (
                        <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-100 text-amber-900 border border-amber-300">
                          Recommended
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-base font-extrabold text-emerald-700">
                      {curr} {Number(opt.pricing?.totalAmountInr || 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 text-[10px] uppercase">
                          <th className="py-2 px-2.5">Airline & Flight</th>
                          <th className="py-2 px-2.5">Route</th>
                          <th className="py-2 px-2.5">Departure</th>
                          <th className="py-2 px-2.5">Arrival</th>
                          <th className="py-2 px-2.5">Class & Stops</th>
                          <th className="py-2 px-2.5">Baggage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {(opt.segments || []).map((seg: any, sIdx: number) => (
                          <tr key={seg.id || sIdx}>
                            <td className="py-2 px-2.5">
                              <div className="font-semibold text-slate-900">{seg.airlineName}</div>
                              <div className="font-mono text-[11px] text-slate-500">{seg.flightNumber}</div>
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="font-medium text-slate-900">
                                {seg.origin} → {seg.destination}
                              </div>
                              {(seg.transitInfo || seg.remarks) && (
                                <div className="text-[11px] text-slate-500">
                                  {[seg.transitInfo, seg.remarks].filter(Boolean).join(' • ')}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2.5 font-mono">
                              <div>{seg.departureDate}</div>
                              <div className="text-[11px] text-slate-500">{seg.departureTime || '--:--'}</div>
                            </td>
                            <td className="py-2 px-2.5 font-mono">
                              <div>{seg.arrivalDate}</div>
                              <div className="text-[11px] text-slate-500">{seg.arrivalTime || '--:--'}</div>
                            </td>
                            <td className="py-2 px-2.5">
                              <div>{String(seg.cabinClass || 'ECONOMY').replace(/_/g, ' ')}</div>
                              <div className="text-[11px] text-slate-500">
                                {Number(seg.stops || 0) === 0 ? 'Non-stop' : `${seg.stops} Stop(s)`}
                              </div>
                            </td>
                            <td className="py-2 px-2.5 text-[11px]">
                              <div>Chk: {seg.checkInBaggage || 'N/A'}</div>
                              <div className="text-slate-500">Cab: {seg.cabinBaggage || 'N/A'}</div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Per-Option Fare Breakdown */}
                  <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="space-x-3 text-slate-600">
                      {(() => {
                        const p = opt.pricing || {};
                        const totalPax = Math.max(1, (p.adultsCount || 1) + (p.childrenCount || 0) + (p.infantsCount || 0));
                        const baseTotal = Math.round((p.baseFarePerPax || 0) * totalPax * 100) / 100;
                        return (
                          <>
                            <span>
                              Base ({curr} {Number(p.baseFarePerPax || 0).toLocaleString('en-IN')} × {totalPax} Pax):{' '}
                              <strong className="font-mono text-slate-900">{curr} {baseTotal.toLocaleString('en-IN')}</strong>
                            </span>
                            <span>
                              Taxes & Fees: <strong className="font-mono text-slate-900">{curr} {Number(p.taxesAndFees || 0).toLocaleString('en-IN')}</strong>
                            </span>
                            {p.additionalCharges > 0 && (
                              <span>
                                Addl: <strong className="font-mono text-slate-900">{curr} {Number(p.additionalCharges).toLocaleString('en-IN')}</strong>
                              </span>
                            )}
                            {p.discountInr > 0 && (
                              <span className="text-emerald-700">
                                Discount: <strong className="font-mono">-{curr} {Number(p.discountInr).toLocaleString('en-IN')}</strong>
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </div>
                    {opt.pricing?.fareRemarks && (
                      <span className="text-[11px] italic text-slate-500">{opt.pricing.fareRemarks}</span>
                    )}
                  </div>
                </div>
              );
            })}

            {q.flightDetails?.fareRemarks && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-700">
                <span className="font-bold uppercase text-[10px] tracking-wider text-slate-600 block mb-1">
                  Fare & Baggage Notes
                </span>
                <p>{q.flightDetails.fareRemarks}</p>
              </div>
            )}

            {q.attachments && q.attachments.length > 0 && (
              <div className="no-print bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-600 block">
                  Attached Airline / Supplier Documents
                </span>
                <div className="flex flex-wrap gap-2">
                  {q.attachments.map((att: any) => (
                    <a
                      key={att.id}
                      href={`/api/quotations/attachments/${att.downloadToken}?download=1`}
                      className="px-3 py-1.5 bg-white border border-slate-300 rounded text-xs font-medium text-slate-800 hover:bg-slate-100"
                    >
                      Download {att.fileName}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
        <div>
          <h3 className="text-xs uppercase font-bold tracking-wider text-slate-700 mb-2">Service Inclusions & Accommodation</h3>
          <div className="overflow-x-auto rounded border border-slate-200">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-100 text-slate-800 border-b border-slate-200 font-bold uppercase text-[10px]">
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Service & Accommodation Description</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 text-center">Qty</th>
                  <th className="py-2.5 px-3 text-right">Unit Rate (₹)</th>
                  <th className="py-2.5 px-3 text-right">Total Amount (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {lineItems.map((li: any, idx: number) => (
                  <tr key={idx} className="hover:bg-slate-50/50">
                    <td className="py-3 px-3 font-mono text-slate-500">{li.itemOrder || idx + 1}</td>
                    <td className="py-3 px-3 font-semibold text-slate-900">{li.description}</td>
                    <td className="py-3 px-3 uppercase text-[10px] font-medium text-slate-600">{li.serviceCategory}</td>
                    <td className="py-3 px-3 text-center tabular-nums font-medium text-slate-800">{li.quantity}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      ₹{(li.unitPriceInr ?? 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-950 tabular-nums">
                      ₹{(li.totalPriceInr ?? 0).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        )}

        {/* Financial Totals Breakdown (Non-Flight) */}
        {q.quotationType !== 'FLIGHT' && (
        <>
        <div className="bg-slate-50 rounded-lg p-5 border border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
              <ShieldCheck size={16} />
              <span>All Taxes & Government Surcharges Included</span>
            </div>
            <p className="text-[11px] text-slate-500">Covers private transfers, accommodation, meal plan as booked, tolls & driver allowances.</p>
          </div>

          <div className="w-full md:w-64 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span className="font-mono tabular-nums">₹{(q.subtotalInr || q.totalAmountInr || 0).toLocaleString('en-IN')}</span>
            </div>
            {q.discountInr > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Promotional Discount:</span>
                <span className="font-mono tabular-nums">-₹{q.discountInr.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>GST (5%):</span>
              <span className="font-mono tabular-nums">Included</span>
            </div>
            <div className="pt-2 border-t border-slate-300 flex justify-between text-base font-bold text-slate-950">
              <span>Total Payable:</span>
              <span className="font-mono text-emerald-700 tabular-nums">₹{(q.totalAmountInr ?? 0).toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>

        {/* Inclusions & Exclusions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          <div className="bg-emerald-50/60 p-4 rounded-lg border border-emerald-200">
            <span className="font-bold text-emerald-950 uppercase text-[10px] tracking-wider block mb-2">
              ✓ What is Included in this Package
            </span>
            <ul className="space-y-1 text-slate-700">
              {(q.inclusions && q.inclusions.length > 0
                ? q.inclusions
                : [
                    'Hotel / Resort accommodation with breakfast as specified',
                    'Dedicated Private AC Vehicle with courteous chauffeur',
                    'Pickup and drop transfers from Airport / Railway Station',
                    'All interstate tolls, parking, and driver daily allowances',
                  ]
              ).map((inc: string, i: number) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="text-emerald-600 font-bold">✓</span>
                  <span>{inc}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-rose-50/60 p-4 rounded-lg border border-rose-200">
            <span className="font-bold text-rose-950 uppercase text-[10px] tracking-wider block mb-2">
              ✗ What is Excluded
            </span>
            <ul className="space-y-1 text-slate-700">
              {(q.exclusions && q.exclusions.length > 0
                ? q.exclusions
                : [
                    'Airfare / Train tickets (unless booked separately)',
                    'Personal expenses (laundry, room service, alcoholic beverages)',
                    'Monument entrance tickets & optional adventure activities',
                    'Any service not explicitly mentioned in inclusions',
                  ]
              ).map((exc: string, i: number) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="text-rose-600 font-bold">✗</span>
                  <span>{exc}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        </>
        )}

        {/* Bank & Payment Details */}
        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs">
          <div className="flex items-center gap-2 mb-2 font-bold text-slate-900 uppercase text-[10px] tracking-wider">
            <CreditCard size={14} className="text-amber-700" />
            <span>Official Bank Transfer Details (Varni Holidays)</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-slate-700 font-medium">
            <div>
              <span className="text-[10px] uppercase text-slate-500 block">Bank Name</span>
              <span className="font-bold text-slate-900">HDFC Bank Ltd.</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-500 block">Beneficiary Name</span>
              <span className="font-bold text-slate-900">Varni Holidays</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-500 block">Current Account No.</span>
              <span className="font-mono font-bold text-slate-900">50200012345678</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-500 block">IFSC Code & Branch</span>
              <span className="font-mono font-bold text-slate-900">HDFC0001234 (Anand Branch)</span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
            <span>UPI ID: <strong className="font-mono text-slate-900">varniholidays@okaxis</strong></span>
            <span>Schedule: 50% advance to confirm, balance 7 days prior to travel.</span>
          </div>
        </div>

        {/* Terms */}
        {q.terms && (
          <div className="text-xs text-slate-600 bg-slate-50/50 p-3.5 rounded border border-slate-200">
            <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
              Booking Policy & Cancellation Terms
            </span>
            <p className="leading-relaxed">{q.terms}</p>
          </div>
        )}

        {/* Signatures */}
        <div className="pt-6 border-t border-slate-200 flex items-end justify-between text-xs text-slate-600">
          <div>
            <p className="font-semibold text-slate-900">Thank you for choosing Varni Holidays!</p>
            <p className="text-[11px] text-slate-500">For inquiries or modifications, call {COMPANY_CONTACT.phone.display} or WhatsApp {COMPANY_CONTACT.whatsapp.display}.</p>
          </div>

          <div className="text-right">
            <div className="h-10 border-b border-dashed border-slate-400 w-44 ml-auto mb-1"></div>
            <span className="font-bold text-slate-900 block">Authorized Signatory</span>
            <span className="text-[10px] text-slate-500 uppercase">Varni Holidays Anand Desk</span>
          </div>
        </div>

      </div>

      {isExpired && (
        <div className="no-print mt-4 px-5 py-3 bg-rose-50 border border-rose-300 text-rose-900 rounded-xl text-xs font-bold max-w-4xl w-full text-center">
          This quotation expired on {new Date(q.validUntil).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}. Please contact Varni Holidays for a refreshed quote.
        </div>
      )}

      {/* Bottom Sticky Action for Mobile */}
      <div className="no-print mt-6 flex flex-wrap items-center justify-center gap-3">
        {accessToken && !isExpired && !isFinalized && (
          <>
            <button
              type="button"
              disabled={accepting}
              onClick={handleAcceptProposal}
              className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-sm font-bold text-slate-950 inline-flex items-center gap-2 shadow-xl transition-all"
            >
              <Check size={16} />
              <span>{accepting ? 'Accepting...' : 'Accept Proposal'}</span>
            </button>
            <button
              type="button"
              onClick={() => setChangeModalOpen(true)}
              className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-bold text-white inline-flex items-center gap-2 shadow-xl transition-all border border-slate-700"
            >
              <span>Request Modifications</span>
            </button>
          </>
        )}
        <button
          onClick={handleConfirmWhatsApp}
          className="px-6 py-3 rounded-xl bg-[#25D366] hover:bg-[#20ba59] text-sm font-bold text-slate-950 inline-flex items-center gap-2 shadow-xl transition-all"
        >
          <MessageSquare size={16} />
          <span>Confirm Booking on WhatsApp</span>
        </button>
      </div>

      {acceptNotice && (
        <div className="no-print mt-3 px-4 py-2 bg-emerald-950 text-emerald-200 border border-emerald-700 rounded-lg text-xs font-semibold">
          {acceptNotice}
        </div>
      )}

      {changeModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitChangeRequest}
            className="bg-white text-slate-900 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold">Request Modifications / Clarification</h3>
            <textarea
              required
              rows={4}
              value={changeRequestText}
              onChange={(e) => setChangeRequestText(e.target.value)}
              placeholder="Tell us what you would like adjusted (dates, hotel category, transport, meals)..."
              className="w-full p-3 text-xs border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setChangeModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingChange}
                className="px-4 py-2 text-xs font-bold bg-slate-900 text-white rounded-lg"
              >
                {submittingChange ? 'Sending...' : 'Send Request'}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}

