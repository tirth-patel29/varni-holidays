'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import StatusBadge from '@/components/admin/StatusBadge';
import { useCrm } from '@/components/crm/CrmContext';
import { COMPANY_CONTACT } from '@/lib/config/contact';
import {
  getQuotationDetailsAction,
  updateQuotationStatusAction,
  createQuotationRevisionAction,
  duplicateQuotationAction,
  sendQuotationEmailAction,
  sendQuotationWhatsAppPdfAction,
  getQuotationWhatsAppLogsAction,
  grantCustomerWhatsAppConsentAction,
} from '@/app/actions/quotations';
import {
  FileText,
  Printer,
  Download,
  Send,
  Copy,
  GitBranch,
  Edit,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  Building2,
  Compass,
  AlertCircle,
  History,
  Mail,
  ShieldCheck,
  CreditCard,
  User,
  Phone,
  Calendar,
  X,
  RotateCw,
  Plane,
  Star,
  Upload,
  Trash2,
  Eye,
  MessageSquare,
} from 'lucide-react';
import { computeFlightDateDayDiff } from '@/lib/quotations/pricing';

export default function QuotationDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const quotationId = params?.id as string;
  const { currentUser, isSuperAdmin } = useCrm();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // Email Modal State
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailRecipient, setEmailRecipient] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [emailSending, setEmailSending] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedAttachmentIds, setSelectedAttachmentIds] = useState<string[]>([]);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [attachmentNotice, setAttachmentNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [whatsappNotice, setWhatsappNotice] = useState<{
    type: 'success' | 'error';
    text: string;
    blockedReason?: string;
  } | null>(null);
  const [whatsappSending, setWhatsappSending] = useState(false);
  const [whatsappLogs, setWhatsappLogs] = useState<any[]>([]);
  const [grantingConsent, setGrantingConsent] = useState(false);

  // PDF Preview Modal State
  const [showPdfModal, setShowPdfModal] = useState(false);

  const loadData = async () => {
    if (!quotationId) return;
    setLoading(true);
    try {
      const res = await getQuotationDetailsAction(quotationId);
      if (res.success && res.quotation) {
        setData(res);
        getQuotationWhatsAppLogsAction(quotationId)
          .then((waRes) => {
            if (waRes.success) setWhatsappLogs(waRes.logs || []);
          })
          .catch(() => {});
        const q = res.quotation;
        const c = res.customer;
        const atts = res.attachments || q.attachments || [];
        setSelectedAttachmentIds(atts.map((a: any) => a.id));
        setEmailRecipient(c?.email || q.customerEmail || '');
        setEmailSubject(
          q.quotationType === 'FLIGHT'
            ? `Flight Quotation (${q.quotationNumber}) – ${q.title} | Varni Holidays`
            : `Official Travel Proposal (${q.quotationNumber}) – ${q.title} | Varni Holidays`
        );
        setEmailMessage(
          q.quotationType === 'FLIGHT'
            ? `Namaste ${c?.fullName || 'Valued Guest'} Ji,\n\nPlease find attached your official Flight Quotation (${q.quotationNumber}) for "${q.title}". Kindly review the flight options, baggage details, and fare breakdown. Let us know which option you would like us to proceed with!`
            : `Namaste ${c?.fullName || 'Valued Guest'} Ji,\n\nPlease find attached your official quotation for "${q.title}". Kindly review the day-by-day itinerary, inclusions, and payment schedule. Feel free to reply here to confirm your reservation or request any adjustments!`
        );
      } else {
        setError(res.error || 'Failed to load quotation');
      }
    } catch (err: any) {
      setError(err.message || 'Server error loading quotation');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [quotationId]);

  const handleStatusChange = async (newStatus: any) => {
    await updateQuotationStatusAction(quotationId, newStatus, currentUser.id);
    await loadData();
  };

  const handleCreateRevision = async () => {
    if (!confirm('Create a new revision from this quotation? This will preserve the current version intact.')) return;
    const res = await createQuotationRevisionAction(quotationId, currentUser.id);
    if (res.success && res.quotation) {
      router.push(`/admin/quotations/${res.quotation.id}`);
    }
  };

  const handleDuplicate = async () => {
    if (!confirm('Duplicate this proposal as a brand new draft?')) return;
    const res = await duplicateQuotationAction(quotationId, currentUser.id);
    if (res.success && res.quotation) {
      router.push(`/admin/quotations/${res.quotation.id}`);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailSending) return;
    if (!emailRecipient.trim()) {
      setEmailFeedback({ type: 'error', text: 'Recipient email address is required.' });
      return;
    }

    const targetQuotationId = data?.quotation?.id || quotationId;
    if (!targetQuotationId) {
      setEmailFeedback({ type: 'error', text: 'Quotation record is not loaded yet.' });
      return;
    }

    setEmailSending(true);
    setEmailFeedback(null);
    try {
      const res = await sendQuotationEmailAction({
        quotationId: targetQuotationId,
        recipientEmail: emailRecipient.trim(),
        subject: emailSubject.trim(),
        customMessage: emailMessage.trim(),
        selectedAttachmentIds,
        actorId: currentUser.id,
      });

      if (res.success) {
        setEmailFeedback({
          type: 'success',
          text: `Quotation email successfully dispatched [${res.providerStatus}] with official PDF attached.`,
        });
        await loadData();
        setTimeout(() => {
          setShowEmailModal(false);
          setEmailFeedback(null);
        }, 1800);
      } else {
        setEmailFeedback({ type: 'error', text: res.error || 'Failed to dispatch email' });
      }
    } catch (err: any) {
      setEmailFeedback({ type: 'error', text: err.message || 'Error sending email' });
    } finally {
      setEmailSending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[60vh] bg-[#F7F8FA]">
        <div className="flex items-center gap-2.5 text-xs text-[#718096]">
          <div className="w-4 h-4 border-2 border-[#153650] border-t-transparent rounded-full animate-spin" />
          <span>Loading quotation dossier...</span>
        </div>
      </div>
    );
  }

  if (error || !data?.quotation) {
    return (
      <div className="flex-1 p-8 bg-[#F7F8FA]">
        <div className="max-w-md mx-auto bg-white border border-[#E5E8ED] p-6 text-center space-y-3">
          <XCircle size={32} className="text-[#D54747] mx-auto" />
          <h2 className="text-sm font-bold text-[#153650]">Quotation Not Found</h2>
          <p className="text-xs text-[#718096]">{error || 'Requested quotation record could not be retrieved.'}</p>
          <Link
            href="/admin/quotations"
            className="inline-block px-3.5 py-1.5 bg-[#002037] text-white text-xs font-bold"
          >
            Back to Quotations
          </Link>
        </div>
      </div>
    );
  }

  const q = data.quotation;
  const c = data.customer;
  const lead = data.lead;
  const snapshots = data.snapshots || [];
  const emailLogs = data.emailLogs || [];
  const attachments = data.attachments || q.attachments || [];
  const isHotel = q.quotationType === 'HOTEL';
  const isFlight = q.quotationType === 'FLIGHT' && Boolean(q.flightDetails);
  const flightDetails = q.flightDetails;
  const flightCurrency = flightDetails?.currency || q.currency || 'INR';
  const revText = q.revisionNumber && q.revisionNumber > 0 ? ` (Revision ${q.revisionNumber})` : '';

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploadingPdf(true);
    setAttachmentNotice(null);
    try {
      const fd = new FormData();
      for (const f of files) fd.append('files', f);
      const resp = await fetch(`/api/quotations/${q.id}/attachments`, {
        method: 'POST',
        body: fd,
      });
      const json = await resp.json();
      if (!resp.ok || !json.success) {
        setAttachmentNotice({ type: 'error', text: json.error || 'Failed to upload PDF.' });
      } else {
        setAttachmentNotice({
          type: 'success',
          text: `Uploaded ${json.uploaded?.length || files.length} PDF attachment(s).`,
        });
        await loadData();
      }
    } catch (err: any) {
      setAttachmentNotice({ type: 'error', text: err.message || 'Upload error' });
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleDeleteAttachment = async (attId: string, fileName: string) => {
    if (!window.confirm(`Remove attached PDF "${fileName}"?`)) return;
    setAttachmentNotice(null);
    try {
      const resp = await fetch(
        `/api/quotations/${q.id}/attachments?attachmentId=${encodeURIComponent(attId)}`,
        { method: 'DELETE' }
      );
      const json = await resp.json();
      if (!resp.ok || !json.success) {
        setAttachmentNotice({ type: 'error', text: json.error || 'Failed to delete attachment.' });
      } else {
        setAttachmentNotice({ type: 'success', text: `Removed "${fileName}".` });
        await loadData();
      }
    } catch (err: any) {
      setAttachmentNotice({ type: 'error', text: err.message || 'Delete error' });
    }
  };

  const handleShareWhatsApp = async () => {
    setWhatsappNotice(null);
    const rawPhone = (c?.phoneNumber || q.customerPhone || '').replace(/\D/g, '');
    if (!rawPhone || rawPhone.length < 8) {
      setWhatsappNotice({
        type: 'error',
        text: 'WhatsApp PDF send failed: Valid customer phone number is missing.',
      });
      return;
    }

    setWhatsappSending(true);
    try {
      const res: any = await sendQuotationWhatsAppPdfAction(q.id);
      if (res.success) {
        setWhatsappNotice({
          type: 'success',
          text: `Quotation PDF (${res.filename}) accepted by Meta via ${res.method || 'WHATSAPP'}${res.templateName ? ` (${res.templateName})` : ''} for +${res.recipientPhone} (Msg ID: ${res.messageId}).`,
        });
        await loadData();
      } else {
        setWhatsappNotice({
          type: 'error',
          blockedReason: res.blockedReason,
          text: res.error || 'Failed to send quotation PDF via WhatsApp. Please retry.',
        });
      }
    } catch (err: any) {
      setWhatsappNotice({
        type: 'error',
        text: err?.message || 'Unexpected error sending quotation PDF via WhatsApp.',
      });
    } finally {
      setWhatsappSending(false);
    }
  };

  const handleGrantConsent = async () => {
    if (!c?.id || grantingConsent) return;
    setGrantingConsent(true);
    try {
      const res = await grantCustomerWhatsAppConsentAction(c.id, q.leadId);
      if (res.success) {
        setWhatsappNotice({
          type: 'success',
          text: 'Customer WhatsApp opt-in consent recorded. You can now click "Send PDF via WhatsApp".',
        });
        await loadData();
      } else {
        setWhatsappNotice({ type: 'error', text: res.error || 'Failed to record consent.' });
      }
    } finally {
      setGrantingConsent(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#F7F8FA] text-[#172B45]">
      {/* Top Breadcrumb & PageHeader */}
      <PageHeader
        title={`${q.quotationNumber}${revText}`}
        subtitle={`Official proposal for ${c.fullName || 'Valued Guest'} • Created on ${new Date(q.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} by ${q.createdByName || 'Neel Patel'}`}
        breadcrumbs={[
          { label: 'Sales & Finance', href: '/admin/quotations' },
          { label: 'Quotations', href: '/admin/quotations' },
          { label: q.quotationNumber },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowPdfModal(true)}
              className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#F4F6F9] border border-[#E5E8ED] text-xs font-bold text-[#153650] inline-flex items-center gap-1.5 shadow-xs"
            >
              <Printer size={13} className="text-[#24689B]" />
              <span>Preview PDF</span>
            </button>

            <a
              href={`/api/quotations/${q.id}/pdf?download=1`}
              className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#F4F6F9] border border-[#E5E8ED] text-xs font-bold text-[#168653] inline-flex items-center gap-1.5 shadow-xs"
            >
              <Download size={13} />
              <span>Download PDF</span>
            </a>

            {q.status === 'DRAFT' && (
              <Link
                href={`/admin/quotations/create?editId=${q.id}`}
                className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#F4F6F9] border border-[#CBD5E1] text-xs font-bold text-[#153650] inline-flex items-center gap-1.5 shadow-xs"
              >
                <Edit size={13} className="text-[#24689B]" />
                <span>Edit Draft</span>
              </Link>
            )}

            <button
              onClick={handleShareWhatsApp}
              disabled={whatsappSending}
              className="px-3 py-1.5 bg-[#25D366] hover:bg-[#20ba59] disabled:opacity-60 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
            >
              <MessageSquare size={13} />
              <span>{whatsappSending ? 'Sending PDF...' : 'Send PDF via WhatsApp'}</span>
            </button>

            <button
              onClick={() => setShowEmailModal(true)}
              className="px-3.5 py-1.5 bg-[#002037] hover:bg-[#153650] text-[#FFFFFF] text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
            >
              <Send size={13} className="text-[#E9B95E]" />
              <span>Send via Email</span>
            </button>

            {q.status !== 'DRAFT' && (
              <button
                onClick={handleCreateRevision}
                className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#F4F6F9] border border-[#CBD5E1] text-xs font-bold text-[#24689B] inline-flex items-center gap-1.5 shadow-xs"
                title="Create a new revision version"
              >
                <GitBranch size={13} />
                <span>Create Revision</span>
              </button>
            )}

            <button
              onClick={handleDuplicate}
              className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#F4F6F9] border border-[#CBD5E1] text-xs font-bold text-[#718096] inline-flex items-center gap-1.5 shadow-xs"
              title="Duplicate as new draft"
            >
              <Copy size={13} />
              <span>Duplicate</span>
            </button>
          </div>
        }
      />

      <main className="p-4 sm:p-6 lg:p-8 flex-1 flex flex-col min-w-0 space-y-6 max-w-7xl mx-auto w-full">
        {whatsappNotice && (
          <div
            className={`p-3 border text-xs flex flex-wrap items-center justify-between gap-2 ${
              whatsappNotice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            <span className="flex-1 min-w-[220px]">{whatsappNotice.text}</span>
            <div className="flex flex-wrap items-center gap-2">
              {whatsappNotice.type === 'error' && (c?.phoneNumber || q.customerPhone) && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(c?.phoneNumber || q.customerPhone || '');
                  }}
                  className="px-2 py-1 bg-white border border-red-200 text-red-800 font-semibold hover:bg-red-100"
                >
                  Copy Phone
                </button>
              )}
              {whatsappNotice.type === 'error' && (
                <button
                  type="button"
                  onClick={() => setShowEmailModal(true)}
                  className="px-2 py-1 bg-white border border-red-200 text-red-800 font-semibold hover:bg-red-100"
                >
                  Send via Email
                </button>
              )}
              {whatsappNotice.blockedReason === 'NO_CONSENT' && c?.id && (
                <button
                  type="button"
                  disabled={grantingConsent}
                  onClick={handleGrantConsent}
                  className="px-2 py-1 bg-[#153650] text-white font-semibold hover:bg-[#0E273B] disabled:opacity-50"
                >
                  {grantingConsent ? 'Recording...' : 'Record Verified Consent'}
                </button>
              )}
              <button onClick={() => setWhatsappNotice(null)} className="font-bold px-1">
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* WHATSAPP OPT-IN & DELIVERY TRACKING BAR */}
        <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-3.5 shadow-xs flex flex-col gap-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare size={14} className="text-[#168653]" />
              <span className="font-bold text-[#153650] uppercase tracking-wider text-[11px]">
                WhatsApp Consent &amp; PDF Delivery Status
              </span>
              {c?.whatsappConsent || data?.lead?.whatsappConsent ? (
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                  OPTED-IN
                </span>
              ) : (
                <span className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                  NO WHATSAPP CONSENT
                </span>
              )}
            </div>
            {!(c?.whatsappConsent || data?.lead?.whatsappConsent) && c?.id && (
              <button
                type="button"
                disabled={grantingConsent}
                onClick={handleGrantConsent}
                className="px-2.5 py-1 bg-[#F8FAFC] hover:bg-[#EEF4FB] border border-[#CBD5E1] text-[11px] font-semibold text-[#153650]"
              >
                {grantingConsent ? 'Saving...' : 'Mark Verified Opt-In'}
              </button>
            )}
          </div>

          {whatsappLogs.length > 0 && (
            <div className="overflow-x-auto border-t border-[#E5E8ED] pt-2">
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="text-[#718096] uppercase text-[10px]">
                    <th className="py-1 pr-3">Sent At</th>
                    <th className="py-1 pr-3">Recipient</th>
                    <th className="py-1 pr-3">Method / Template</th>
                    <th className="py-1 pr-3">Status</th>
                    <th className="py-1">Message ID / Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {whatsappLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-1.5 pr-3 font-mono text-[#4A5568]">
                        {new Date(log.sentAt).toLocaleString('en-IN')}
                      </td>
                      <td className="py-1.5 pr-3 font-mono">+{log.recipientPhone}</td>
                      <td className="py-1.5 pr-3">
                        <span className="font-semibold text-[#153650]">{log.method}</span>
                        {log.templateName ? ` (${log.templateName})` : ''}
                      </td>
                      <td className="py-1.5 pr-3">
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-bold ${
                            log.status === 'READ' || log.status === 'DELIVERED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : log.status === 'FAILED'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="py-1.5 text-[#4A5568]">
                        {log.failureReason ? (
                          <span className="text-red-700">{log.failureReason}</span>
                        ) : (
                          <span className="font-mono text-[10px]">{log.messageId}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {/* BANNER STATUS CARD */}
        <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-[#718096]">STATUS:</span>
              <select
                value={q.status}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="h-8 px-2.5 text-xs font-mono font-bold uppercase bg-[#F8FAFC] border border-[#CBD5E1] rounded-none focus:outline-none"
              >
                <option value="DRAFT">DRAFT</option>
                <option value="SENT">SENT TO CUSTOMER</option>
                <option value="ACCEPTED">ACCEPTED / WON</option>
                <option value="REJECTED">DECLINED / LOST</option>
                <option value="EXPIRED">EXPIRED</option>
              </select>
            </div>

            <span className="text-xs text-[#718096] font-mono">
              Valid until: {new Date(q.validUntil).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-[#718096]">Total Investment:</span>
            <span className="font-mono text-xl font-extrabold text-[#168653]">
              ₹{Number(q.totalAmountInr || 0).toLocaleString('en-IN')}
            </span>
            <span className="text-[10px] text-[#718096] font-mono">(Incl. {q.taxPercent || 5}% GST)</span>
          </div>
        </div>

        {/* 2-COLUMN DOSSIER GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* LEFT 2 COLS: PROPOSAL DETAILS */}
          <div className="lg:col-span-2 space-y-6">
            {/* Title & Overview */}
            <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-[#E5E8ED] pb-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096]">
                  {isFlight ? 'MANUAL FLIGHT QUOTATION' : isHotel ? 'HOTEL STAY PROPOSAL' : 'TOUR PACKAGE PROPOSAL'}
                </span>
                <span className="text-xs font-mono text-[#24689B] font-semibold">
                  {q.destination || 'Kerala / India'}
                </span>
              </div>
              <h2 className="text-lg font-bold text-[#153650]">{q.title}</h2>

              {isFlight && flightDetails ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
                  <div>
                    <span className="text-[10px] text-[#718096] uppercase block">Trip Type</span>
                    <span className="font-semibold text-[#153650]">
                      {flightDetails.tripType.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] uppercase block">Passengers</span>
                    <span className="font-semibold text-[#153650]">
                      {flightDetails.adultsCount} Adult(s)
                      {flightDetails.childrenCount > 0 ? `, ${flightDetails.childrenCount} Child` : ''}
                      {flightDetails.infantsCount > 0 ? `, ${flightDetails.infantsCount} Infant` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] uppercase block">Flight Options</span>
                    <span className="font-semibold text-[#153650]">{flightDetails.options.length} Option(s)</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] uppercase block">Currency</span>
                    <span className="font-mono font-semibold text-[#153650]">{flightCurrency}</span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
                  <div>
                    <span className="text-[10px] text-[#718096] uppercase block">Travelers</span>
                    <span className="font-semibold text-[#153650]">
                      {q.adultsCount} Adults{q.childrenCount > 0 ? `, ${q.childrenCount} Children` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] uppercase block">Rooms</span>
                    <span className="font-semibold text-[#153650]">{q.roomsCount} Room(s)</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] uppercase block">Duration</span>
                    <span className="font-semibold text-[#153650]">
                      {q.durationNights ? `${q.durationNights}N / ${(q.durationNights || 0) + 1}D` : 'Complete Tour'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] uppercase block">Travel Dates</span>
                    <span className="font-semibold text-[#153650]">
                      {q.travelStartDate ? new Date(q.travelStartDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : 'Flexible'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {isFlight && flightDetails ? (
              <>
                {/* FLIGHT OPTIONS BREAKDOWN */}
                <div className="space-y-4">
                  {flightDetails.options.map((opt: any, optIdx: number) => {
                    const isRec = Boolean(opt.isRecommended || flightDetails.recommendedOptionId === opt.id);
                    const adults = Math.max(1, opt.pricing.adultsCount || 1);
                    const children = Math.max(0, opt.pricing.childrenCount || 0);
                    const infants = Math.max(0, opt.pricing.infantsCount || 0);
                    const hasPerPax = opt.pricing.adultFarePerPax !== undefined || opt.pricing.childFarePerPax !== undefined || opt.pricing.infantFarePerPax !== undefined;
                    const adultUnit = hasPerPax ? (opt.pricing.adultFarePerPax || 0) : (opt.pricing.baseFarePerPax || 0);
                    const childUnit = hasPerPax ? (opt.pricing.childFarePerPax || 0) : (opt.pricing.baseFarePerPax || 0);
                    const infantUnit = hasPerPax ? (opt.pricing.infantFarePerPax || 0) : (opt.pricing.baseFarePerPax || 0);
                    return (
                      <div
                        key={opt.id || optIdx}
                        className={`bg-[#FFFFFF] border p-5 shadow-xs space-y-4 ${
                          isRec ? 'border-[#D49A32] ring-1 ring-[#D49A32]/40' : 'border-[#E5E8ED]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-2.5">
                          <div className="flex items-center gap-2">
                            <Plane size={15} className="text-[#24689B]" />
                            <h3 className="text-sm font-bold text-[#153650]">
                              {opt.optionLabel || `Option ${optIdx + 1}`}
                            </h3>
                            {opt.airlineSummary && (
                              <span className="text-xs text-[#718096]">• {opt.airlineSummary}</span>
                            )}
                            {isRec && (
                              <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B] inline-flex items-center gap-1">
                                <Star size={10} /> Recommended
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-base font-extrabold text-[#168653]">
                            {flightCurrency} {Number(opt.pricing.totalAmountInr || 0).toLocaleString('en-IN')}
                          </span>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left">
                            <thead>
                              <tr className="bg-[#F8FAFC] border-b border-[#E5E8ED] text-[10px] uppercase text-[#718096]">
                                <th className="px-2.5 py-2">Airline & Flight</th>
                                <th className="px-2.5 py-2">Route</th>
                                <th className="px-2.5 py-2">Departure</th>
                                <th className="px-2.5 py-2">Arrival</th>
                                <th className="px-2.5 py-2">Cabin & Stops</th>
                                <th className="px-2.5 py-2">Baggage</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E5E8ED]">
                              {opt.segments.map((seg: any, sIdx: number) => {
                                const dayDiff = computeFlightDateDayDiff(seg.departureDate, seg.arrivalDate);
                                return (
                                  <tr key={seg.id || sIdx}>
                                    <td className="px-2.5 py-2">
                                      <div className="font-semibold text-[#153650]">{seg.airlineName}</div>
                                      <div className="font-mono text-[11px] text-[#718096]">{seg.flightNumber}</div>
                                    </td>
                                    <td className="px-2.5 py-2">
                                      <div className="font-medium text-[#153650]">
                                        {seg.origin} → {seg.destination}
                                      </div>
                                      {(seg.transitInfo || seg.remarks) && (
                                        <div className="text-[11px] text-[#718096]">
                                          {[seg.transitInfo, seg.remarks].filter(Boolean).join(' • ')}
                                        </div>
                                      )}
                                    </td>
                                    <td className="px-2.5 py-2 font-mono">
                                      <div>{seg.departureDate}</div>
                                      <div className="text-[11px] text-[#718096]">{seg.departureTime || '--:--'}</div>
                                    </td>
                                    <td className="px-2.5 py-2 font-mono">
                                      <div>
                                        {seg.arrivalDate}
                                        {dayDiff > 0 && (
                                          <span className="ml-1 px-1 py-0.5 text-[9px] bg-amber-100 text-amber-800 font-bold">
                                            +{dayDiff}d
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-[#718096]">{seg.arrivalTime || '--:--'}</div>
                                    </td>
                                    <td className="px-2.5 py-2">
                                      <div className="font-medium">{String(seg.cabinClass || 'ECONOMY').replace(/_/g, ' ')}</div>
                                      <div className="text-[11px] text-[#718096]">
                                        {Number(seg.stops || 0) === 0 ? 'Non-stop' : `${seg.stops} Stop(s)`}
                                      </div>
                                    </td>
                                    <td className="px-2.5 py-2 text-[11px]">
                                      <div>Chk: {seg.checkInBaggage || 'N/A'}</div>
                                      <div className="text-[#718096]">Cab: {seg.cabinBaggage || 'N/A'}</div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        <div className="bg-[#F8FAFC] border border-[#E5E8ED] p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                          <div className="space-x-3 text-[#4A5568]">
                            <span>
                              Adults ({adults} × {flightCurrency} {Number(adultUnit).toLocaleString('en-IN')}):{' '}
                              <strong className="font-mono">{flightCurrency} {(adults * adultUnit).toLocaleString('en-IN')}</strong>
                            </span>
                            {children > 0 && (
                              <span>
                                Children ({children} × {flightCurrency} {Number(childUnit).toLocaleString('en-IN')}):{' '}
                                <strong className="font-mono">{flightCurrency} {(children * childUnit).toLocaleString('en-IN')}</strong>
                              </span>
                            )}
                            {infants > 0 && (
                              <span>
                                Infants ({infants} × {flightCurrency} {Number(infantUnit).toLocaleString('en-IN')}):{' '}
                                <strong className="font-mono">{flightCurrency} {(infants * infantUnit).toLocaleString('en-IN')}</strong>
                              </span>
                            )}
                            <span>
                              Taxes: <strong className="font-mono">{flightCurrency} {Number(opt.pricing.taxesAndFees || 0).toLocaleString('en-IN')}</strong>
                            </span>
                            {opt.pricing.additionalCharges > 0 && (
                              <span>
                                Addl: <strong className="font-mono">{flightCurrency} {Number(opt.pricing.additionalCharges).toLocaleString('en-IN')}</strong>
                              </span>
                            )}
                            {opt.pricing.discountInr > 0 && (
                              <span className="text-emerald-700">
                                Discount: <strong className="font-mono">-{flightCurrency} {Number(opt.pricing.discountInr).toLocaleString('en-IN')}</strong>
                              </span>
                            )}
                          </div>
                          {opt.pricing.fareRemarks && (
                            <span className="text-[11px] italic text-[#718096]">{opt.pricing.fareRemarks}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* SUPPLIER PDF ATTACHMENTS MANAGER */}
                <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-2">
                    <div>
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block">
                        SUPPLIER / AIRLINE PDF ATTACHMENTS
                      </span>
                      <h3 className="text-xs font-bold text-[#153650]">
                        Attached Supplier Documents ({attachments.length})
                      </h3>
                    </div>
                    <label className="px-3 py-1.5 bg-[#002037] text-white text-xs font-semibold cursor-pointer hover:bg-[#153650] inline-flex items-center gap-1.5">
                      <Upload size={13} />
                      <span>{uploadingPdf ? 'Uploading...' : 'Upload PDF'}</span>
                      <input
                        type="file"
                        multiple
                        accept=".pdf,application/pdf"
                        disabled={uploadingPdf}
                        onChange={handleUploadAttachment}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {attachmentNotice && (
                    <div
                      className={`p-2.5 text-xs border ${
                        attachmentNotice.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      {attachmentNotice.text}
                    </div>
                  )}

                  {attachments.length === 0 ? (
                    <p className="text-xs text-[#718096] italic">
                      No supplier PDFs uploaded yet. Upload airline itinerary or fare-sheet PDFs to preview or attach to client emails.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {attachments.map((att: any) => (
                        <div
                          key={att.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-2.5 border border-[#E5E8ED] bg-[#F8FAFC] text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText size={14} className="text-[#24689B] shrink-0" />
                            <span className="font-medium text-[#153650] truncate">{att.fileName}</span>
                            <span className="text-[11px] font-mono text-[#718096]">
                              ({(att.fileSize / 1024).toFixed(1)} KB)
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <a
                              href={`/api/quotations/attachments/${att.downloadToken}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 bg-white border border-[#CBD5E1] text-[#153650] hover:bg-[#F0F5FA] inline-flex items-center gap-1"
                            >
                              <Eye size={12} /> Preview
                            </a>
                            <a
                              href={`/api/quotations/attachments/${att.downloadToken}?download=1`}
                              className="px-2 py-1 bg-white border border-[#CBD5E1] text-[#168653] hover:bg-[#F0FDF4] inline-flex items-center gap-1"
                            >
                              <Download size={12} /> Download
                            </a>
                            <button
                              type="button"
                              onClick={() => handleDeleteAttachment(att.id, att.fileName)}
                              className="px-2 py-1 bg-white border border-red-200 text-red-700 hover:bg-red-50 inline-flex items-center gap-1"
                            >
                              <Trash2 size={12} /> Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
            {/* Itemized Pricing Breakdown Table */}
            <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 sm:p-5 shadow-xs space-y-3 min-w-0">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block border-b border-[#E5E8ED] pb-2">
                ITEMIZED FINANCIAL BREAKDOWN ({(q.currency || 'INR').toUpperCase()})
              </span>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left min-w-[540px]">
                <thead>
                  <tr className="border-b border-[#E5E8ED] text-[10px] uppercase text-[#718096] bg-[#F8FAFC]">
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Item / Service Description</th>
                    <th className="px-3 py-2 text-center">Qty</th>
                    <th className="px-3 py-2 text-right">Rate</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E8ED]">
                  {q.lineItems && q.lineItems.length > 0 ? (
                    q.lineItems.map((item: any, idx: number) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 text-[#718096] font-mono">{item.itemOrder || idx + 1}</td>
                        <td className="px-3 py-2 font-medium text-[#153650]">{item.description}</td>
                        <td className="px-3 py-2 text-center font-mono">{item.quantity}</td>
                        <td className="px-3 py-2 text-right font-mono">{q.currency?.toUpperCase() === 'USD' ? '$' : '₹'}{Number(item.unitPriceInr).toLocaleString(q.currency?.toUpperCase() === 'USD' ? 'en-US' : 'en-IN')}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold">{q.currency?.toUpperCase() === 'USD' ? '$' : '₹'}{Number(item.totalAmountInr).toLocaleString(q.currency?.toUpperCase() === 'USD' ? 'en-US' : 'en-IN')}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="px-3 py-2 text-[#718096] font-mono">1</td>
                      <td className="px-3 py-2 font-medium text-[#153650]">Base Accommodation & Tour Plan</td>
                      <td className="px-3 py-2 text-center font-mono">1</td>
                      <td className="px-3 py-2 text-right font-mono">{q.currency?.toUpperCase() === 'USD' ? '$' : '₹'}{Number(q.basePriceInr || q.subtotalInr).toLocaleString(q.currency?.toUpperCase() === 'USD' ? 'en-US' : 'en-IN')}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold">{q.currency?.toUpperCase() === 'USD' ? '$' : '₹'}{Number(q.basePriceInr || q.subtotalInr).toLocaleString(q.currency?.toUpperCase() === 'USD' ? 'en-US' : 'en-IN')}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>

              {/* Financial Totals */}
              <div className="pt-3 border-t border-[#E5E8ED] space-y-1.5 text-xs">
                <div className="flex justify-between text-[#718096]">
                  <span>Gross Subtotal:</span>
                  <span className="font-mono">{q.currency?.toUpperCase() === 'USD' ? '$' : '₹'}{Number(q.subtotalInr || 0).toLocaleString(q.currency?.toUpperCase() === 'USD' ? 'en-US' : 'en-IN')}</span>
                </div>
                {q.discountInr > 0 && (
                  <div className="flex justify-between text-[#D54747]">
                    <span>Discount Applied:</span>
                    <span className="font-mono">- {q.currency?.toUpperCase() === 'USD' ? '$' : '₹'}{Number(q.discountInr).toLocaleString(q.currency?.toUpperCase() === 'USD' ? 'en-US' : 'en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#718096]">
                  <span>Goods & Services Tax (GST @ {q.taxPercent || 5}%):</span>
                  <span className="font-mono">+ {q.currency?.toUpperCase() === 'USD' ? '$' : '₹'}{Number(q.taxesInr || 0).toLocaleString(q.currency?.toUpperCase() === 'USD' ? 'en-US' : 'en-IN')}</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-[#153650] pt-2 border-t border-[#E5E8ED]">
                  <span>Total Amount Payable:</span>
                  <span className="font-mono text-base text-[#168653]">{q.currency?.toUpperCase() === 'USD' ? '$' : '₹'}{Number(q.totalAmountInr || 0).toLocaleString(q.currency?.toUpperCase() === 'USD' ? 'en-US' : 'en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Day-by-Day Itinerary (for Package) or Hotel Details */}
            {isHotel ? (
              <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-3">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block border-b border-[#E5E8ED] pb-2">
                  HOTEL STAY & ROOM SPECIFICATIONS
                </span>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[#718096] block">Resort / Property:</span>
                    <span className="font-bold text-[#153650]">{q.hotelDetails?.hotelName || q.title}</span>
                  </div>
                  <div>
                    <span className="text-[#718096] block">Location:</span>
                    <span className="font-semibold text-[#153650]">{q.hotelDetails?.location || q.destination}</span>
                  </div>
                  <div>
                    <span className="text-[#718096] block">Room Category:</span>
                    <span className="font-semibold text-[#153650]">{q.hotelDetails?.roomType || 'Standard Deluxe'}</span>
                  </div>
                  <div>
                    <span className="text-[#718096] block">Meal Plan:</span>
                    <span className="font-semibold text-[#153650]">{q.hotelDetails?.mealPlan || q.mealPlan || 'CPAI'}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-3">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block border-b border-[#E5E8ED] pb-2">
                  TOUR ITINERARY ({q.itineraryDays?.length || 0} DAYS)
                </span>
                <div className="space-y-3">
                  {q.itineraryDays && q.itineraryDays.length > 0 ? (
                    q.itineraryDays.map((day: any) => (
                      <div key={day.dayNumber} className="p-3 bg-[#F8FAFC] border border-[#E5E8ED]">
                        <span className="font-mono font-bold text-xs text-[#002037] block mb-0.5">
                          Day {day.dayNumber}: {day.title}
                        </span>
                        <p className="text-xs text-[#4A5568] leading-relaxed">{day.description}</p>
                        {day.meals && (
                          <span className="text-[10px] text-[#718096] mt-1 block">Meals: {day.meals}</span>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-[#718096]">Standard flexible tour itinerary configured.</p>
                  )}
                </div>
              </div>
            )}

            {/* Inclusions & Exclusions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 shadow-xs space-y-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#168653] block border-b border-[#E5E8ED] pb-1.5">
                  WHAT IS INCLUDED
                </span>
                <ul className="text-xs space-y-1.5 text-[#334155]">
                  {(q.inclusions || []).map((inc: string, i: number) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="text-[#168653] font-bold">✓</span>
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 shadow-xs space-y-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#D54747] block border-b border-[#E5E8ED] pb-1.5">
                  WHAT IS EXCLUDED
                </span>
                <ul className="text-xs space-y-1.5 text-[#64748B]">
                  {(q.exclusions || []).map((exc: string, i: number) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="text-[#D54747] font-bold">✕</span>
                      <span>{exc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
              </>
            )}

            {/* Revision Snapshots History */}
            {snapshots.length > 0 && (
              <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-3">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block border-b border-[#E5E8ED] pb-2">
                  IMMUTABLE SENT SNAPSHOTS ({snapshots.length})
                </span>
                <div className="space-y-2">
                  {snapshots.map((snap: any) => (
                    <div key={snap.id} className="p-3 bg-[#F8FAFC] border border-[#E5E8ED] flex items-center justify-between text-xs">
                      <div>
                        <span className="font-mono font-bold text-[#153650]">Version {snap.version}</span>
                        <span className="text-[#718096] ml-2">Sent to {snap.sentToEmail}</span>
                        <span className="text-[10px] text-[#718096] block">
                          Dispatched: {new Date(snap.sentAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-[#168653]">
                        ₹{Number(snap.totalAmountInr).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT 1 COL: CLIENT & ACTIONS */}
          <div className="space-y-6">
            {/* Customer Dossier Card */}
            <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-3">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block border-b border-[#E5E8ED] pb-2">
                CLIENT DOSSIER
              </span>

              <div>
                <span className="text-sm font-bold text-[#153650] block">{c.fullName || 'Valued Guest'}</span>
                <span className="text-xs text-[#718096] block font-mono">{c.phoneNumber || 'N/A'}</span>
                {c.email && <span className="text-xs text-[#24689B] block">{c.email}</span>}
                <span className="text-xs text-[#718096] block mt-1">{c.city || 'Gujarat, India'}</span>
              </div>

              {lead && (
                <div className="pt-3 border-t border-[#E5E8ED]">
                  <span className="text-[10px] font-mono text-[#718096] block">LINKED CRM ENQUIRY</span>
                  <Link
                    href={`/admin/leads/${lead.id}`}
                    className="text-xs font-bold text-[#24689B] hover:underline inline-flex items-center gap-1 mt-0.5"
                  >
                    <span>{lead.referenceId}</span>
                    <ExternalLink size={11} />
                  </Link>
                </div>
              )}
            </div>

            {/* Resend Email Logs Card */}
            <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-3">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block border-b border-[#E5E8ED] pb-2">
                RESEND EMAIL DISPATCH LOGS
              </span>

              {emailLogs.length === 0 ? (
                <p className="text-xs text-[#718096]">No emails dispatched yet for this quotation.</p>
              ) : (
                <div className="space-y-2.5">
                  {emailLogs.map((log: any) => (
                    <div key={log.id} className="p-2.5 bg-[#F8FAFC] border border-[#E5E8ED] text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className={`text-[10px] font-bold font-mono px-1.5 py-0.2 ${
                          log.status === 'SENT' || log.status === 'PROVIDER_ACCEPTED'
                            ? 'bg-[#DEF7EC] text-[#03543F]'
                            : log.status === 'SIMULATED'
                            ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                            : 'bg-[#FEE2E2] text-[#991B1B]'
                        }`}>
                          {log.status}
                        </span>
                        <span className="text-[10px] text-[#718096]">
                          {new Date(log.sentAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-[#153650] block truncate">To: {log.recipientEmail}</span>
                      {log.errorMessage && (
                        <span className="text-[10px] text-[#D54747] block">{log.errorMessage}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={() => setShowEmailModal(true)}
                className="w-full py-2 bg-[#002037] hover:bg-[#153650] text-white text-xs font-bold rounded-none inline-flex items-center justify-center gap-1.5"
              >
                <Send size={13} className="text-[#E9B95E]" />
                <span>Send Quotation Email</span>
              </button>
            </div>

            {/* Payment & Bank Remittance Instructions */}
            <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-2 text-xs">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block border-b border-[#E5E8ED] pb-2">
                OFFICIAL BANK DETAILS
              </span>
              <div className="space-y-1 text-[#334155] font-mono text-[11px]">
                <p><strong>Bank:</strong> {COMPANY_CONTACT.bank.bankName} ({COMPANY_CONTACT.bank.branch})</p>
                <p><strong>A/C Name:</strong> {COMPANY_CONTACT.bank.accountName}</p>
                <p><strong>A/C No:</strong> {COMPANY_CONTACT.bank.accountNumber}</p>
                <p><strong>IFSC:</strong> {COMPANY_CONTACT.bank.ifsc}</p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ========================================= */}
      {/* SEND EMAIL MODAL */}
      {/* ========================================= */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#CBD5E1] shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E8ED] pb-3">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096]">
                  DISPATCH OFFICIAL PROPOSAL
                </span>
                <h3 className="text-sm font-bold text-[#153650]">Send Quotation via Resend</h3>
              </div>
              <button onClick={() => setShowEmailModal(false)} className="text-[#718096] hover:text-[#153650]">
                <X size={16} />
              </button>
            </div>

            {emailFeedback && (
              <div className={`p-3 text-xs font-semibold rounded-none ${
                emailFeedback.type === 'success'
                  ? 'bg-[#DEF7EC] text-[#03543F] border border-[#BCF0DA]'
                  : 'bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA]'
              }`}>
                {emailFeedback.text}
              </div>
            )}

            <form onSubmit={handleSendEmail} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Recipient Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={emailRecipient}
                  onChange={(e) => setEmailRecipient(e.target.value)}
                  className="w-full h-9 px-3 bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Subject Line *
                </label>
                <input
                  type="text"
                  required
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full h-9 px-3 bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-semibold rounded-none focus:outline-none focus:border-[#24689B]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Personalized Message to Client
                </label>
                <textarea
                  rows={4}
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                  className="w-full p-2.5 bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                />
              </div>

              <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] flex items-center gap-2 text-[11px] text-[#15803D]">
                <CheckCircle2 size={15} />
                <span>Verified PDF attachment (<strong>{q.quotationNumber}.pdf</strong>) will be generated and attached automatically.</span>
              </div>

              {attachments.length > 0 && (
                <div className="p-3 bg-[#F8FAFC] border border-[#CBD5E1] space-y-2">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#153650]">
                    Also Attach Uploaded Supplier / Airline PDFs:
                  </span>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {attachments.map((att: any) => {
                      const checked = selectedAttachmentIds.includes(att.id);
                      return (
                        <label key={att.id} className="flex items-center gap-2 text-xs text-[#172B45] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedAttachmentIds((prev) => Array.from(new Set([...prev, att.id])));
                              } else {
                                setSelectedAttachmentIds((prev) => prev.filter((id) => id !== att.id));
                              }
                            }}
                          />
                          <FileText size={13} className="text-[#24689B]" />
                          <span className="truncate">{att.fileName}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={() => setShowEmailModal(false)}
                  className="px-4 py-2 border border-[#CBD5E1] text-xs font-semibold text-[#718096] hover:text-[#153650]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={emailSending}
                  className="px-5 py-2 bg-[#002037] hover:bg-[#153650] text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {emailSending ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Dispatching Email...</span>
                    </>
                  ) : (
                    <>
                      <Send size={13} className="text-[#E9B95E]" />
                      <span>Confirm & Send Email</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* PDF PREVIEW MODAL */}
      {/* ========================================= */}
      {showPdfModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex flex-col p-4 sm:p-6">
          <div className="bg-white border border-[#CBD5E1] shadow-2xl flex-1 flex flex-col max-w-5xl mx-auto w-full overflow-hidden">
            <div className="p-3 bg-[#002037] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Printer size={15} className="text-[#E9B95E]" />
                <span className="font-mono font-bold text-xs">PDF Preview: {q.quotationNumber}</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/quotations/${q.id}/pdf?download=1`}
                  className="px-3 py-1 bg-[#FFFFFF] hover:bg-[#F4F6F9] text-[#153650] text-xs font-bold inline-flex items-center gap-1"
                >
                  <Download size={12} />
                  <span>Download</span>
                </a>
                <button
                  onClick={() => setShowPdfModal(false)}
                  className="p-1 hover:bg-white/10 text-white"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-[#525659] p-2">
              <iframe
                src={`/api/quotations/${q.id}/pdf`}
                className="w-full h-full border-0 bg-white"
                title="Quotation PDF Preview"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

