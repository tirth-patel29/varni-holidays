'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCrm } from '@/components/crm/CrmContext';
import {
  getInquiryDossierAction,
  assignLeadAction,
  updateLeadStageAction,
  createFollowUpAction,
  convertLeadToBookingAction,
} from '@/app/actions/crm-unified';
import {
  updateLeadPriorityAction,
  logCallActivityAction,
  recordWhatsAppClickAction,
  addGeneralNoteAction,
} from '@/app/actions/crm';
import { invalidateCrmCache } from '@/lib/crm/client-cache';
import { PipelineStageCode, PriorityLevelCode } from '@/lib/auth/types';
import { Breadcrumbs } from '@/components/admin/Breadcrumbs';
import {
  formatSourceLabel,
  formatServiceLabel,
  formatStageLabel,
  formatDateIn,
} from '@/lib/crm/lead-labels';
import {
  ArrowLeft,
  MessageSquare,
  Phone,
  FileText,
  Mail,
  Calendar,
  AlertTriangle,
  User,
  ExternalLink,
  Clock,
  CheckCircle2,
  CreditCard,
  Briefcase,
  MapPin,
  Users,
  Plus,
} from 'lucide-react';

const STAGES: { code: string; label: string }[] = [
  { code: 'REQUESTS', label: 'New Request' },
  { code: 'NEW', label: 'New Inquiry' },
  { code: 'CONTACTED', label: 'Contacted' },
  { code: 'QUOTED', label: 'Quoted' },
  { code: 'NEGOTIATION', label: 'Negotiation' },
  { code: 'WON', label: 'Won / Converted' },
  { code: 'LOST', label: 'Lost' },
];

const LOSS_REASONS = [
  'Price too high',
  'Customer booked elsewhere',
  'No response',
  'Travel cancelled',
  'Visa rejected / documents issue',
  'Other',
];

const PRIORITIES: { code: PriorityLevelCode; label: string }[] = [
  { code: 'LOW', label: 'Low' },
  { code: 'MEDIUM', label: 'Medium' },
  { code: 'HIGH', label: 'High' },
  { code: 'URGENT', label: 'Urgent' },
];

function formatInr(val: any): string {
  const num = Number(val || 0);
  return `₹${num.toLocaleString('en-IN')}`;
}

export default function AdminLeadDetailPage() {
  const params = useParams();
  const router = useRouter();
  const leadId = params.id as string;
  const { currentUser, allUsers, staffLoading } = useCrm();

  const [dossier, setDossier] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [activeTab, setActiveTab] = useState<'NOTE' | 'FOLLOWUP' | 'CALL'>('NOTE');
  const [generalNote, setGeneralNote] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpNote, setFollowUpNote] = useState('');
  const [callDuration, setCallDuration] = useState('300');
  const [callOutcome, setCallOutcome] = useState<'CONNECTED' | 'BUSY' | 'UNANSWERED' | 'CALLBACK_REQUESTED'>('CONNECTED');
  const [callNotes, setCallNotes] = useState('');

  // Guardrail modals for WON Booking Conversion & LOST Reason
  const [wonModalOpen, setWonModalOpen] = useState(false);
  const [wonDestination, setWonDestination] = useState('');
  const [wonAmountInr, setWonAmountInr] = useState('');
  const [wonTravelDate, setWonTravelDate] = useState('');
  const [lossModalOpen, setLossModalOpen] = useState(false);
  const [lossReason, setLossReason] = useState(LOSS_REASONS[0]);
  const [lossDetail, setLossDetail] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const res = await getInquiryDossierAction(leadId);
      if (!res.success || !res.data) {
        setNotFound(true);
        return;
      }
      setDossier(res.data);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to load inquiry dossier.' });
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    if (leadId) loadData();
  }, [leadId, loadData]);

  const handleStageChange = async (newStage: string) => {
    if (newStage === 'LOST') {
      setLossReason(LOSS_REASONS[0]);
      setLossDetail('');
      setLossModalOpen(true);
      return;
    }
    if (newStage === 'WON' && !dossier?.booking) {
      openConvertToBookingModal();
      return;
    }
    setActionLoading(true);
    setFeedback(null);
    const res = await updateLeadStageAction(leadId, newStage as any);
    if (res.success) {
      invalidateCrmCache('inquiries');
      setFeedback({ type: 'ok', text: `Stage updated to ${formatStageLabel(newStage)}.` });
      await loadData();
    } else {
      setFeedback({ type: 'err', text: res.error || 'Failed to update stage.' });
    }
    setActionLoading(false);
  };

  const confirmLossStage = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    setFeedback(null);
    const res = await updateLeadStageAction(leadId, 'LOST' as any, lossReason, lossDetail.trim() || undefined);
    if (res.success) {
      setLossModalOpen(false);
      invalidateCrmCache('inquiries');
      setFeedback({ type: 'ok', text: `Marked as Lost (${lossReason}).` });
      await loadData();
    } else {
      setFeedback({ type: 'err', text: res.error || 'Failed to update lost stage.' });
    }
    setActionLoading(false);
  };

  const handleAssigneeChange = async (newUserId: string) => {
    setActionLoading(true);
    setFeedback(null);
    const res = await assignLeadAction(leadId, newUserId === 'UNASSIGNED' ? null : newUserId);
    if (res.success) {
      invalidateCrmCache('inquiries');
      setFeedback({ type: 'ok', text: 'Assigned consultant updated.' });
      await loadData();
    } else {
      setFeedback({ type: 'err', text: res.error || 'Failed to assign consultant.' });
    }
    setActionLoading(false);
  };

  const handlePriorityChange = async (newPriority: PriorityLevelCode) => {
    setActionLoading(true);
    await updateLeadPriorityAction(leadId, newPriority, currentUser.id);
    invalidateCrmCache('inquiries');
    await loadData();
    setActionLoading(false);
  };

  const submitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!generalNote.trim()) return;
    setActionLoading(true);
    await addGeneralNoteAction(leadId, generalNote.trim(), currentUser.id);
    setGeneralNote('');
    setFeedback({ type: 'ok', text: 'Internal note added.' });
    await loadData();
    setActionLoading(false);
  };

  const submitFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpDate) return;
    setActionLoading(true);
    const res = await createFollowUpAction({
      leadId: dossier?.id || leadId,
      customerId: dossier?.customer?.id,
      dueDate: followUpDate,
      title: followUpNote || 'Follow-up checkpoint',
      notes: followUpNote,
      priority: 'MEDIUM',
      assignedUserId: dossier?.assignedUserId || currentUser.id,
    });
    if (res.success) {
      setFollowUpNote('');
      setFollowUpDate('');
      invalidateCrmCache('followups');
      setFeedback({ type: 'ok', text: 'Follow-up scheduled.' });
      await loadData();
    } else {
      setFeedback({ type: 'err', text: res.error || 'Failed to schedule follow-up.' });
    }
    setActionLoading(false);
  };

  const submitCall = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    await logCallActivityAction(leadId, parseInt(callDuration, 10) || 60, callOutcome, callNotes || 'Call logged.', currentUser.id);
    setCallNotes('');
    setFeedback({ type: 'ok', text: 'Call logged.' });
    await loadData();
    setActionLoading(false);
  };

  const openConvertToBookingModal = () => {
    if (!dossier) return;
    const dest =
      dossier.destination ||
      dossier.packageDetail?.package?.title ||
      dossier.visaDetail?.destinationCountry ||
      dossier.customHolidayDetail?.destinations?.join(', ') ||
      dossier.title ||
      'Custom Travel Booking';
    const tDate = dossier.travelStartDate
      ? new Date(dossier.travelStartDate).toISOString().slice(0, 10)
      : new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const initialAmt = Number(
      dossier.expectedValueInr ||
        dossier.estimatedBudgetInr ||
        dossier.quotations?.[0]?.totalAmountInr ||
        dossier.packageDetail?.quotedTotalPriceInr ||
        0
    );
    setWonDestination(dest);
    setWonTravelDate(tDate);
    setWonAmountInr(initialAmt > 0 ? String(Math.round(initialAmt)) : '');
    setWonModalOpen(true);
  };

  const confirmConvertToBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dossier) return;
    const parsedAmount = Number(wonAmountInr);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFeedback({
        type: 'err',
        text: 'Please enter a valid agreed booking total greater than ₹0 before converting.',
      });
      return;
    }
    if (!wonDestination.trim() || !wonTravelDate) {
      setFeedback({ type: 'err', text: 'Travel destination and departure date are required.' });
      return;
    }
    setActionLoading(true);
    setFeedback(null);
    const res = await convertLeadToBookingAction(leadId, {
      serviceType: dossier.serviceType || 'PACKAGE',
      travelDestination: wonDestination.trim(),
      totalAmountInr: parsedAmount,
      travelDate: wonTravelDate,
      passengerCount: dossier.passengerCount || 1,
    });
    if (res.success && res.data) {
      setWonModalOpen(false);
      invalidateCrmCache('inquiries');
      invalidateCrmCache('bookings');
      setFeedback({ type: 'ok', text: `Converted to booking ${res.data.bookingReference || ''}.` });
      await loadData();
    } else {
      setFeedback({ type: 'err', text: res.error || 'Failed to convert inquiry to booking.' });
    }
    setActionLoading(false);
  };

  const triggerWhatsApp = async () => {
    if (!dossier?.customer?.phoneNumber) return;
    const cleanPhone = (dossier.customer.phoneCountryCode || '+91').replace('+', '') + dossier.customer.phoneNumber.replace(/\D/g, '');
    await recordWhatsAppClickAction(dossier.id, `${dossier.customer.phoneCountryCode} ${dossier.customer.phoneNumber}`, currentUser.id);
    window.open(
      `https://wa.me/${cleanPhone}?text=Hello%20${encodeURIComponent(dossier.contactName || dossier.customer.fullName)}%2C%20regarding%20your%20Varni%20Holidays%20enquiry%20${dossier.referenceId}`,
      '_blank'
    );
  };

  if (loading) {
    return (
      <div className="p-8 space-y-4 animate-pulse">
        <div className="h-8 bg-slate-200 w-1/3" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="h-64 bg-slate-100" />
          <div className="h-64 bg-slate-100" />
          <div className="h-64 bg-slate-100" />
        </div>
      </div>
    );
  }

  if (notFound || !dossier) {
    return (
      <div className="p-12 text-center bg-white border border-[#E5E8ED]">
        <AlertTriangle className="mx-auto text-amber-500 mb-3" size={28} />
        <h2 className="text-lg font-bold text-[#153650]">Inquiry Not Found</h2>
        <p className="text-xs text-slate-500 mt-1 mb-4">This inquiry may have been archived or removed.</p>
        <Link href="/admin/enquiries" className="px-4 py-2 bg-[#153650] text-white text-xs font-semibold">
          Back to All Inquiries
        </Link>
      </div>
    );
  }

  const customer = dossier.customer;
  const pax = dossier.passengerCount || (dossier.adultsCount || 0) + (dossier.childrenCount || 0) + (dossier.infantsCount || 0) || 1;
  const internalNotes = (dossier.activities || []).filter((a: any) => a.activityType === 'NOTE' || a.activityType === 'INTERNAL_NOTE');
  const whatsappMessages = (dossier.inboxConversations || []).flatMap((c: any) => c.messages || []);
  const routeLabel = dossier.flightDetail?.segments?.length
    ? `${dossier.flightDetail.segments[0].originAirport} → ${dossier.flightDetail.segments[dossier.flightDetail.segments.length - 1].destinationAirport}`
    : dossier.destination || dossier.packageDetail?.package?.title || dossier.visaDetail?.destinationCountry || dossier.customHolidayDetail?.destinations?.join(', ') || '—';

  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'CRM', href: '/admin/enquiries' },
          { label: 'All Inquiries', href: '/admin/enquiries' },
          { label: dossier.referenceId },
        ]}
      />

      {/* Top Action Header */}
      <div className="bg-white border border-[#E5E8ED] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Link href="/admin/enquiries" className="text-slate-500 hover:text-[#153650]">
              <ArrowLeft size={16} />
            </Link>
            <span className="font-mono text-sm font-extrabold text-[#153650]">{dossier.referenceId}</span>
            <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 border border-[#E5E8ED]">
              {formatSourceLabel(dossier.source)}
            </span>
            <span className="px-2 py-0.5 text-[10px] font-bold bg-[#EBF3F9] text-[#153650] border border-[#C6DAEC]">
              {formatServiceLabel(dossier.serviceType)}
            </span>
          </div>
          <h1 className="text-lg font-bold text-slate-900">{dossier.title || dossier.contactName || customer?.fullName}</h1>
        </div>

        {/* Primary Workflow Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Assigned Consultant"
            disabled={actionLoading || staffLoading}
            value={dossier.assignedUserId || 'UNASSIGNED'}
            onChange={(e) => handleAssigneeChange(e.target.value)}
            className="h-8 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] text-slate-800"
          >
            <option value="UNASSIGNED">{staffLoading ? 'Loading staff...' : 'Unassigned'}</option>
            {allUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName}
              </option>
            ))}
          </select>

          <select
            aria-label="Workflow Stage"
            disabled={actionLoading}
            value={dossier.stage}
            onChange={(e) => handleStageChange(e.target.value)}
            className="h-8 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] font-semibold text-[#153650]"
          >
            {STAGES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
            {!STAGES.some((s) => s.code === dossier.stage) && (
              <option value={dossier.stage}>{dossier.stage}</option>
            )}
          </select>

          <select
            aria-label="Priority"
            disabled={actionLoading}
            value={dossier.priorityLevel}
            onChange={(e) => handlePriorityChange(e.target.value as PriorityLevelCode)}
            className="h-8 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] text-slate-700"
          >
            {PRIORITIES.map((p) => (
              <option key={p.code} value={p.code}>
                {p.label}
              </option>
            ))}
          </select>

          <Link
            href={`/admin/quotations/create?leadId=${dossier.id}&customerId=${customer?.id || ''}&customerName=${encodeURIComponent(dossier.contactName || customer?.fullName || '')}&customerPhone=${encodeURIComponent(dossier.contactPhone || customer?.phoneNumber || '')}&destination=${encodeURIComponent(routeLabel !== '—' ? routeLabel : '')}`}
            className="h-8 px-3 bg-[#002037] hover:bg-[#24689B] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus size={13} /> Create Quotation
          </Link>

          {!dossier.booking ? (
            <button
              type="button"
              disabled={actionLoading}
              onClick={openConvertToBookingModal}
              className="h-8 px-3 bg-[#168653] hover:bg-[#126D43] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <CheckCircle2 size={13} /> Convert to Booking
            </button>
          ) : (
            <Link
              href={`/admin/bookings/${dossier.booking.id}`}
              className="h-8 px-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Briefcase size={13} /> {dossier.booking.bookingReference}
            </Link>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 border text-xs ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 3-Column 360 Dossier Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Column 1: Customer, Travel Specs & Booking/Payment */}
        <div className="space-y-4">
          {/* 1. Customer Profile */}
          <div className="bg-white border border-[#E5E8ED] p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#E5E8ED] pb-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#153650] flex items-center gap-1.5">
                <User size={14} /> Customer Profile
              </h2>
              {customer?.id && (
                <Link
                  href={`/admin/customers/${customer.id}`}
                  className="text-[11px] font-semibold text-[#24689B] hover:underline inline-flex items-center gap-1"
                >
                  Open Customer Dossier <ExternalLink size={11} />
                </Link>
              )}
            </div>
            <div className="text-xs space-y-1.5 text-slate-700">
              <p className="font-bold text-sm text-slate-900">{dossier.contactName || customer?.fullName || 'Unknown'}</p>
              {dossier.contactName && customer?.fullName && dossier.contactName !== customer.fullName && (
                <p className="text-[11px] text-slate-500">
                  Linked Customer Profile: <span className="font-semibold text-slate-700">{customer.fullName}</span>
                </p>
              )}
              <p className="flex items-center gap-1.5">
                <Phone size={12} className="text-slate-400" />
                {dossier.contactPhone || (customer ? `${customer.phoneCountryCode} ${customer.phoneNumber}` : '—')}
              </p>
              <p className="flex items-center gap-1.5">
                <Mail size={12} className="text-slate-400" />
                {dossier.contactEmail || customer?.email || 'No email'}
              </p>
              <p className="text-[11px] text-slate-500">
                Location: {[customer?.city, customer?.country].filter(Boolean).join(', ') || '—'}
              </p>
              {customer?.phoneNumber && (
                <button
                  type="button"
                  onClick={triggerWhatsApp}
                  className="mt-2 px-3 py-1.5 bg-[#168653] hover:bg-[#136f45] text-white text-[11px] font-semibold inline-flex items-center gap-1.5"
                >
                  <MessageSquare size={12} /> Open WhatsApp Chat
                </button>
              )}
            </div>
          </div>

          {/* 2 & 3. Destination, Dates, Travellers & Requirements */}
          <div className="bg-white border border-[#E5E8ED] p-4 space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#153650] border-b border-[#E5E8ED] pb-2 flex items-center gap-1.5">
              <MapPin size={14} /> Travel Requirements
            </h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Destination / Route</span>
                <span className="font-semibold text-slate-800">{routeLabel}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Travellers</span>
                <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                  <Users size={12} /> {pax} Pax
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Travel Date</span>
                <span className="text-slate-700">
                  {dossier.travelStartDate ? formatDateIn(dossier.travelStartDate) : 'Flexible'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Estimated Value</span>
                <span className="font-semibold text-slate-800">
                  {dossier.expectedValueInr || dossier.estimatedBudgetInr
                    ? formatInr(dossier.expectedValueInr || dossier.estimatedBudgetInr)
                    : '—'}
                </span>
              </div>
            </div>
            {dossier.description && (
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[10px] text-slate-400 uppercase block mb-1">Original Inquiry Message</span>
                <p className="text-xs text-slate-700 whitespace-pre-wrap bg-[#F8FAFC] p-2.5 border border-[#E5E8ED]">
                  {dossier.description}
                </p>
              </div>
            )}
          </div>

          {/* Dedicated Bali Package Configuration Tracking Panel */}
          {(() => {
            const pd = dossier.packageDetail;
            const snap = pd?.priceSnapshotJson as any;
            const isKailash =
              snap?.type === 'KAILASH' ||
              pd?.rateBasis?.startsWith('Kailash ') ||
              Boolean(dossier.kailashJourneySession);
            if (!isKailash || !pd) return null;

            const journeyEvents = Array.isArray(dossier.kailashJourneySession?.events)
              ? dossier.kailashJourneySession.events
              : [];
            const breakdown = Array.isArray(snap?.breakdown) ? snap.breakdown : [];
            const unitUsd = Number(snap?.unitPriceUsd ?? pd.quotedUnitPriceInr ?? 0);
            const totalUsd = Number(snap?.estimatedTotalUsd ?? pd.quotedTotalPriceInr ?? 0);

            return (
              <div className="bg-white border-2 border-[#0B2545]/40 p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between border-b border-[#E5E8ED] pb-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#0B2545]">
                    Kailash Yatra Configuration &amp; Journey
                  </h2>
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-[#E0F2FE] text-[#0B2545]">
                    {snap?.departureCode || pd.rateBasis}
                  </span>
                </div>

                <div className="text-xs space-y-1">
                  <div className="font-bold text-slate-900">
                    {snap?.variantTitle || pd.packageNameSnapshot || 'Kailash Mansarovar Yatra'}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-700 pt-1">
                    <div>
                      <span className="text-slate-400 block">Batch &amp; Dates</span>
                      <span className="font-semibold">
                        {snap?.departureCode} ({snap?.departureDateDisplay || '—'} – {snap?.endDateDisplay || '—'})
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Tour Mode / Tier</span>
                      <span className="font-semibold">{snap?.tierLabel || pd.preferredHotelCategory || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Travellers &amp; Rooms</span>
                      <span className="font-semibold">
                        {pd.adultsCount}A
                        {pd.childrenWithBedCount + pd.childrenNoBedCount > 0 ? ` · ${pd.childrenWithBedCount + pd.childrenNoBedCount}C` : ''}
                        {pd.infantsCount > 0 ? ` · ${pd.infantsCount}I` : ''} · {pd.roomsCount} Room(s)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Authoritative Total</span>
                      <span className="font-bold text-emerald-700">
                        ${totalUsd.toLocaleString('en-US')} USD (${unitUsd.toLocaleString('en-US')}/adult)
                      </span>
                    </div>
                  </div>
                </div>

                {breakdown.length > 0 && (
                  <div className="pt-2 border-t border-[#E5E8ED] space-y-1 text-[11px]">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Pricing Breakdown Snapshot
                    </div>
                    {breakdown.map((b: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between text-slate-700">
                        <span>{b.label} ({b.quantityLabel})</span>
                        <span className="font-semibold">
                          {b.totalUsd !== null && b.totalUsd !== undefined ? `$${Number(b.totalUsd).toLocaleString('en-US')}` : b.note || 'Quote req.'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {journeyEvents.length > 0 && (
                  <div className="pt-2 border-t border-[#E5E8ED] space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#0B2545]">
                      Customer Selection Journey ({journeyEvents.length} actions)
                    </div>
                    <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                      {journeyEvents.map((ev: any) => (
                        <div key={ev.id} className="flex items-start justify-between gap-2 text-[11px] bg-slate-50 px-2 py-1 rounded">
                          <span className="text-slate-700">
                            <strong className="text-[#0B2545]">{ev.eventType}:</strong> {ev.label || '—'}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {ev.createdAt ? new Date(ev.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {(() => {
            const pd = dossier.packageDetail;
            const snap = pd?.priceSnapshotJson as any;
            const isBali =
              pd?.rateBasis?.startsWith('Bali ') ||
              snap?.packageSlug === 'bali-air-inclusive-group-tour';
            if (!isBali || !pd) return null;

            const dep = snap?.departure || {};
            const opt = snap?.hotelOption || {};
            const kuta = opt?.kutaStay || {};
            const second = opt?.secondStay || {};
            const unitPrice = Number(pd.quotedUnitPriceInr ?? snap?.pricePerPersonInr ?? 0);
            const totalEst = Number(pd.quotedTotalPriceInr ?? snap?.estimatedTotalInr ?? 0);
            const additionalCharges = Number(snap?.additionalChargesInr ?? 0);
            const childrenTotal = (pd.childrenWithBedCount || 0) + (pd.childrenNoBedCount || 0);

            return (
              <div className="bg-white border-2 border-[#0F766E]/40 p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between border-b border-[#E5E8ED] pb-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                    Bali Package Configuration
                  </h2>
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-[#E6F4F1] text-[#0F766E]">
                    {dep.id || pd.rateBasis}
                  </span>
                </div>

                {/* Customer Information */}
                <div className="bg-[#F8FAFC] border border-[#E5E8ED] p-2.5 text-xs space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Customer Information
                  </div>
                  <div className="font-semibold text-slate-900">
                    {dossier.contactName || customer?.fullName || 'Unknown'}
                  </div>
                  <div className="text-slate-600">
                    {dossier.contactEmail || customer?.email || 'No email'} ·{' '}
                    {dossier.contactPhone || (customer ? `${customer.phoneCountryCode} ${customer.phoneNumber}` : '—')}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Enquiry Date: {dossier.createdAt ? formatDateIn(dossier.createdAt) : '—'}
                  </div>
                </div>

                {/* Selected Package */}
                <div className="text-xs space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#153650]">
                    Selected Package
                  </div>
                  <div className="font-bold text-slate-900">
                    {dep.title || pd.packageNameSnapshot || 'Bali Air-Inclusive Group Series'}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-700 pt-1">
                    <div>
                      <span className="text-slate-400 block">Departure</span>
                      <span className="font-semibold">
                        {snap?.selectedDepartureDateDisplay || (pd.preferredTravelDate ? formatDateIn(pd.preferredTravelDate) : '—')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Duration</span>
                      <span className="font-semibold">{dep.durationLabel || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Airline</span>
                      <span className="font-semibold">{dep.airline || pd.vehicleType || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Route</span>
                      <span className="font-semibold">{dep.sector || 'AMD → Bali → AMD'}</span>
                    </div>
                  </div>
                </div>

                {/* Hotel Configuration */}
                <div className="pt-2 border-t border-[#E5E8ED] text-xs space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#153650]">
                    Hotel Configuration {opt.optionNumber ? `— Option ${opt.optionNumber}` : ''}
                  </div>
                  {kuta.hotelName ? (
                    <div className="space-y-1 text-[11px] text-slate-700">
                      <p>
                        <strong>{kuta.nights || 4}N Kuta:</strong> {kuta.hotelName} ({kuta.roomCategory})
                      </p>
                      <p>
                        <strong>{second.nights || 2}N {opt.secondLocation || second.location}:</strong>{' '}
                        {second.hotelName} ({second.roomCategory})
                      </p>
                      <p className="text-slate-600">
                        Pool Villa: <strong>{opt.hasPrivatePoolVilla ? 'Yes' : 'No'}</strong> · Floating Breakfast:{' '}
                        <strong>{opt.floatingBreakfastLabel || opt.floatingBreakfastStatus || '—'}</strong>
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-700">{pd.preferredHotelCategory || pd.variantName}</p>
                  )}
                </div>

                {/* Traveller Configuration */}
                <div className="pt-2 border-t border-[#E5E8ED] text-xs space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#153650]">
                    Traveller Configuration
                  </div>
                  <div className="text-[11px] text-slate-700 font-medium">
                    {pd.adultsCount} Adults · {childrenTotal} Children
                    {Array.isArray(pd.childAges) && pd.childAges.length > 0
                      ? ` (ages: ${pd.childAges.join(', ')})`
                      : ''}{' '}
                    · {pd.infantsCount || 0} Infants · {pd.roomsCount} Room(s)
                    {pd.occupancyType ? ` (${pd.occupancyType.replace(/_/g, ' ')})` : ''}
                  </div>
                  {pd.specialRequests && (
                    <div className="text-[11px] text-slate-600 bg-amber-50/70 border border-amber-200/70 p-2">
                      <strong>Requirements:</strong> {pd.specialRequests}
                    </div>
                  )}
                </div>

                {/* Price Breakdown */}
                <div className="pt-2 border-t border-[#E5E8ED] text-xs space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#153650]">
                    Price Breakdown ({pd.currency || 'INR'})
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-700">
                    <span>Price Per Person</span>
                    <span className="font-mono font-semibold">{formatInr(unitPrice)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-700">
                    <span>Adult Total ({pd.adultsCount} × {formatInr(unitPrice)})</span>
                    <span className="font-mono font-semibold">{formatInr(unitPrice * pd.adultsCount)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-700">
                    <span>Confirmed Additional Charges</span>
                    <span className="font-mono font-semibold">{formatInr(additionalCharges)}</span>
                  </div>
                  <div className="flex justify-between text-xs font-bold text-[#0F766E] pt-1 border-t border-slate-100">
                    <span>Estimated Total</span>
                    <span className="font-mono">{formatInr(totalEst)}</span>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 10 & 11. Booking & Payment Summary */}
          <div className="bg-white border border-[#E5E8ED] p-4 space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#153650] border-b border-[#E5E8ED] pb-2 flex items-center gap-1.5">
              <CreditCard size={14} /> Booking & Payments
            </h2>
            {dossier.booking ? (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Booking Ref</span>
                  <Link href={`/admin/bookings/${dossier.booking.id}`} className="font-mono font-bold text-[#153650] hover:underline">
                    {dossier.booking.bookingReference}
                  </Link>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Status</span>
                  <span className="font-semibold">{dossier.booking.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total / Paid / Balance</span>
                  <span className="font-mono">
                    {formatInr(dossier.booking.totalAmountInr)} / {formatInr(dossier.booking.paidAmountInr)} / {formatInr(dossier.booking.balanceAmountInr)}
                  </span>
                </div>
                {dossier.booking.payments?.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    {dossier.booking.payments.map((p: any) => (
                      <div key={p.id} className="flex justify-between text-[11px] text-slate-600">
                        <span>{p.paymentReference} ({p.paymentMethod})</span>
                        <span>{formatInr(p.amount)} · {p.paymentStatus}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No booking created yet. Use "Convert to Booking" or create a quotation first.</p>
            )}
          </div>
        </div>

        {/* Column 2: Quotations, Follow-ups, Notes & Logger */}
        <div className="space-y-4">
          {/* Touchpoint Logger */}
          <div className="bg-white border border-[#E5E8ED] p-4 space-y-3">
            <div className="flex border-b border-[#E5E8ED] gap-4 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveTab('NOTE')}
                className={`pb-2 border-b-2 ${activeTab === 'NOTE' ? 'border-[#153650] text-[#153650]' : 'border-transparent text-slate-400'}`}
              >
                Add Internal Note
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('FOLLOWUP')}
                className={`pb-2 border-b-2 ${activeTab === 'FOLLOWUP' ? 'border-[#153650] text-[#153650]' : 'border-transparent text-slate-400'}`}
              >
                Schedule Follow-up
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('CALL')}
                className={`pb-2 border-b-2 ${activeTab === 'CALL' ? 'border-[#153650] text-[#153650]' : 'border-transparent text-slate-400'}`}
              >
                Log Call
              </button>
            </div>

            {activeTab === 'NOTE' && (
              <form onSubmit={submitNote} className="space-y-2">
                <textarea
                  rows={3}
                  value={generalNote}
                  onChange={(e) => setGeneralNote(e.target.value)}
                  placeholder="Write an internal staff note..."
                  className="w-full p-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={actionLoading || !generalNote.trim()}
                  className="px-3 py-1.5 bg-[#153650] text-white text-xs font-semibold disabled:opacity-50"
                >
                  Save Note
                </button>
              </form>
            )}

            {activeTab === 'FOLLOWUP' && (
              <form onSubmit={submitFollowUp} className="space-y-2">
                <input
                  type="datetime-local"
                  required
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full p-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED]"
                />
                <input
                  type="text"
                  value={followUpNote}
                  onChange={(e) => setFollowUpNote(e.target.value)}
                  placeholder="Follow-up checkpoint summary..."
                  className="w-full p-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED]"
                />
                <button
                  type="submit"
                  disabled={actionLoading || !followUpDate}
                  className="px-3 py-1.5 bg-[#153650] text-white text-xs font-semibold disabled:opacity-50"
                >
                  Schedule Follow-up
                </button>
              </form>
            )}

            {activeTab === 'CALL' && (
              <form onSubmit={submitCall} className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={callOutcome}
                    onChange={(e) => setCallOutcome(e.target.value as any)}
                    className="p-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED]"
                  >
                    <option value="CONNECTED">Connected</option>
                    <option value="CALLBACK_REQUESTED">Callback Requested</option>
                    <option value="BUSY">Busy</option>
                    <option value="UNANSWERED">Unanswered</option>
                  </select>
                  <input
                    type="number"
                    value={callDuration}
                    onChange={(e) => setCallDuration(e.target.value)}
                    placeholder="Duration (sec)"
                    className="p-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED]"
                  />
                </div>
                <input
                  type="text"
                  value={callNotes}
                  onChange={(e) => setCallNotes(e.target.value)}
                  placeholder="Call summary..."
                  className="w-full p-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED]"
                />
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-3 py-1.5 bg-[#153650] text-white text-xs font-semibold disabled:opacity-50"
                >
                  Log Call
                </button>
              </form>
            )}
          </div>

          {/* 9. Quotations */}
          <div className="bg-white border border-[#E5E8ED] p-4 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#153650] border-b border-[#E5E8ED] pb-2 flex items-center gap-1.5">
              <FileText size={14} /> Quotations ({dossier.quotations?.length || 0})
            </h2>
            {dossier.quotations?.length ? (
              <div className="space-y-2">
                {dossier.quotations.map((q: any) => (
                  <Link
                    key={q.id}
                    href={`/admin/quotations/${q.id}`}
                    className="block p-2.5 border border-[#E5E8ED] hover:bg-[#F8FAFC] text-xs"
                  >
                    <div className="flex justify-between font-bold text-[#153650]">
                      <span className="font-mono">{q.quotationReference}</span>
                      <span>{formatInr(q.totalAmountInr)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                      <span>{q.title}</span>
                      <span>{q.status}</span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No quotations generated for this inquiry yet.</p>
            )}
          </div>

          {/* 8. Follow-ups */}
          <div className="bg-white border border-[#E5E8ED] p-4 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#153650] border-b border-[#E5E8ED] pb-2 flex items-center gap-1.5">
              <Calendar size={14} /> Follow-ups & Reminders ({dossier.followUps?.length || 0})
            </h2>
            {dossier.followUps?.length ? (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {dossier.followUps.map((f: any) => (
                  <div key={f.id} className="p-2 border border-[#E5E8ED] text-xs">
                    <div className="flex justify-between font-semibold text-slate-800">
                      <span>{f.title}</span>
                      <span className="text-[10px] px-1.5 py-0.5 bg-slate-100">{f.status}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Due: {new Date(f.dueDate).toLocaleString('en-IN')} · {f.user?.fullName || 'Unassigned'}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No follow-ups scheduled.</p>
            )}
          </div>
        </div>

        {/* Column 3: WhatsApp History, Internal Notes, Comms & Timeline */}
        <div className="space-y-4">
          {/* 5. WhatsApp Conversation History */}
          <div className="bg-white border border-[#E5E8ED] p-4 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#168653] border-b border-[#E5E8ED] pb-2 flex items-center gap-1.5">
              <MessageSquare size={14} /> WhatsApp History ({whatsappMessages.length})
            </h2>
            {whatsappMessages.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {whatsappMessages.map((m: any) => (
                  <div
                    key={m.id}
                    className={`p-2 text-xs border ${
                      m.direction === 'INBOUND' ? 'bg-slate-50 border-slate-200' : 'bg-emerald-50 border-emerald-200'
                    }`}
                  >
                    <div className="flex justify-between text-[10px] text-slate-500 mb-0.5">
                      <span className="font-bold">{m.senderName || m.senderType} ({m.direction})</span>
                      <span>{new Date(m.createdAt).toLocaleString('en-IN')}</span>
                    </div>
                    <p className="text-slate-800 whitespace-pre-wrap">{m.content}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No WhatsApp messages linked to this inquiry.</p>
            )}
          </div>

          {/* 6. Internal Notes */}
          <div className="bg-white border border-[#E5E8ED] p-4 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#153650] border-b border-[#E5E8ED] pb-2">
              Internal Staff Notes ({internalNotes.length})
            </h2>
            {internalNotes.length > 0 ? (
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {internalNotes.map((n: any) => (
                  <div key={n.id} className="p-2 bg-amber-50/50 border border-amber-200 text-xs">
                    <p className="text-slate-800">{n.description}</p>
                    <p className="text-[10px] text-slate-500 mt-1">
                      {n.user?.fullName || 'Staff'} · {new Date(n.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No internal notes yet.</p>
            )}
          </div>

          {/* 4 & 12. Communication Logs & Timeline */}
          <div className="bg-white border border-[#E5E8ED] p-4 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#153650] border-b border-[#E5E8ED] pb-2 flex items-center gap-1.5">
              <Clock size={14} /> Inquiry Timeline ({(dossier.activities?.length || 0) + (dossier.customerUpdates?.length || 0)})
            </h2>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {(dossier.activities || []).map((a: any) => (
                <div key={a.id} className="p-2 border-l-2 border-[#153650] bg-[#F8FAFC] text-xs">
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span className="font-bold text-[#153650]">{String(a.activityType || '').replace(/_/g, ' ')}</span>
                    <span>{new Date(a.createdAt).toLocaleString('en-IN')}</span>
                  </div>
                  <p className="text-slate-700 mt-0.5">{a.details || a.description || a.summary}</p>
                </div>
              ))}
              {(dossier.customerUpdates || []).map((u: any) => (
                <div key={u.id} className="p-2 border-l-2 border-blue-500 bg-blue-50/40 text-xs">
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span className="font-bold text-blue-800">{u.channel} · {u.status}</span>
                    <span>{new Date(u.createdAt).toLocaleString('en-IN')}</span>
                  </div>
                  <p className="text-slate-700 mt-0.5">{u.subject || u.messageContent}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Confirm WON & Convert to Booking Modal */}
      {wonModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#002037]/70 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !actionLoading) setWonModalOpen(false);
          }}
        >
          <div className="bg-white border border-[#E5E8ED] shadow-2xl w-full max-w-md p-6">
            <h3 className="text-base font-bold text-[#002037] mb-1">Confirm Won Deal & Convert to Booking</h3>
            <p className="text-xs text-[#718096] mb-4">
              Client: <b className="text-[#153650]">{dossier.contactName || customer?.fullName}</b>. Verify the agreed INR amount and travel details before creating a confirmed booking.
            </p>
            <form onSubmit={confirmConvertToBooking} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[#153650] uppercase mb-1">Travel Destination *</label>
                <input
                  type="text"
                  required
                  value={wonDestination}
                  onChange={(e) => setWonDestination(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-[#E5E8ED] bg-[#F8FAFC]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#153650] uppercase mb-1">Agreed Amount (INR ₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="1"
                    placeholder="e.g. 85000"
                    value={wonAmountInr}
                    onChange={(e) => setWonAmountInr(e.target.value)}
                    className="w-full h-9 px-3 text-xs font-mono border border-[#E5E8ED] bg-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#153650] uppercase mb-1">Departure Date *</label>
                  <input
                    type="date"
                    required
                    value={wonTravelDate}
                    onChange={(e) => setWonTravelDate(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-[#E5E8ED] bg-[#F8FAFC]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => setWonModalOpen(false)}
                  className="h-9 px-4 text-xs font-semibold border border-[#E5E8ED] text-[#718096] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="h-9 px-4 text-xs font-bold bg-[#168653] hover:bg-[#126D43] text-white disabled:opacity-50"
                >
                  {actionLoading ? 'Creating Booking...' : 'Confirm & Create Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mandatory Loss Reason Modal */}
      {lossModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#002037]/70 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !actionLoading) setLossModalOpen(false);
          }}
        >
          <div className="bg-white border border-[#E5E8ED] shadow-2xl w-full max-w-md p-6">
            <h3 className="text-base font-bold text-[#002037] mb-1">Mark Inquiry as Lost</h3>
            <p className="text-xs text-[#718096] mb-4">
              Select why this enquiry did not convert so the analytics desk can track conversion bottlenecks.
            </p>
            <form onSubmit={confirmLossStage} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[#153650] uppercase mb-1">Loss Reason *</label>
                <select
                  value={lossReason}
                  onChange={(e) => setLossReason(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-[#E5E8ED] bg-[#F8FAFC] text-[#153650]"
                >
                  {LOSS_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#153650] uppercase mb-1">Additional Context (Optional)</label>
                <textarea
                  rows={2}
                  value={lossDetail}
                  onChange={(e) => setLossDetail(e.target.value)}
                  placeholder="Optional counselor remarks..."
                  className="w-full p-2.5 text-xs border border-[#E5E8ED] bg-[#F8FAFC]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => setLossModalOpen(false)}
                  className="h-9 px-4 text-xs font-semibold border border-[#E5E8ED] text-[#718096] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="h-9 px-4 text-xs font-bold bg-[#D54747] hover:bg-[#B83838] text-white disabled:opacity-50"
                >
                  {actionLoading ? 'Updating...' : 'Confirm Lost'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
