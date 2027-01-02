'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import StatusBadge from '@/components/admin/StatusBadge';
import {
  getCustomer360Action,
  updateCustomerPreferencesAction,
  addCustomerInternalNoteAction,
  createFollowUpAction,
  completeFollowUpAction,
  rescheduleFollowUpAction,
  cancelFollowUpAction,
} from '@/app/actions/crm-unified';
import { sendCustomerUpdateAction } from '@/app/actions/phase3';
import { useCrm } from '@/components/crm/CrmContext';
import { resolveLeadDisplayDetails } from '@/lib/crm/lead-display';
import TravelWalletPanel from '@/components/crm/TravelWalletPanel';
import {
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  Calendar,
  AlertTriangle,
  MessageSquare,
  FileText,
  BookmarkCheck,
  Send,
  X,
  CreditCard,
  CheckCircle2,
  Clock,
  Compass,
  ChevronDown,
  MoreHorizontal,
  Plane,
  Stamp,
  Shield,
  ExternalLink,
  User,
  Plus,
  StickyNote,
  Download,
  Edit2,
  Save,
  RotateCw,
  Sliders,
  DollarSign,
  Briefcase,
} from 'lucide-react';

export default function AdminCustomerProfilePage() {
  const params = useParams();
  const router = useRouter();
  const { currentUser } = useCrm();
  const customerId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [profileData, setProfileData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);

  // Active tab (6 consolidated groups)
  const [activeTab, setActiveTab] = useState<
    'OVERVIEW' | 'ENQUIRIES' | 'BOOKINGS' | 'TASKS' | 'WHATSAPP' | 'TIMELINE'
  >('OVERVIEW');

  // Follow-up modal state
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [followUpDueDate, setFollowUpDueDate] = useState(
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16)
  );
  const [followUpTitle, setFollowUpTitle] = useState('Call client to discuss package options');
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [followUpSaving, setFollowUpSaving] = useState(false);

  // Edit Preferences State
  const [editingPreferences, setEditingPreferences] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [prefFormData, setPrefFormData] = useState({
    preferredChannel: 'WHATSAPP',
    preferredAirlines: '',
    preferredDestinations: '',
    preferredCabinClass: 'Economy',
    preferredSeat: 'Window',
    mealPreference: 'Vegetarian',
    budgetRange: '₹50,000 - ₹1,50,000',
    specialAssistance: '',
    internalRemarks: '',
  });

  // Notes state
  const [notes, setNotes] = useState<any[]>([]);
  const [newNote, setNewNote] = useState('');

  // Basic Info Edit state
  const [editingBasicInfo, setEditingBasicInfo] = useState(false);
  const [savingBasicInfo, setSavingBasicInfo] = useState(false);
  const [basicForm, setBasicForm] = useState({
    fullName: '',
    phoneNumber: '',
    email: '',
    city: '',
  });

  // Quick message modal
  const [showMsgModal, setShowMsgModal] = useState(false);
  const [msgChannel, setMsgChannel] = useState<'EMAIL' | 'WHATSAPP'>('WHATSAPP');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgContent, setMsgContent] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // In-dossier Inspect Detail modal
  const [inspectedLead, setInspectedLead] = useState<any | null>(null);
  const [msgStatus, setMsgStatus] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getCustomer360Action(customerId);
      if (!res.success || !res.data) {
        setError(res.error || 'Customer dossier not found');
        return;
      }
      setProfileData(res.data);
      const cust = res.data.customer;
      setBasicForm({
        fullName: cust.fullName || '',
        phoneNumber: cust.phoneNumber || '',
        email: cust.email || '',
        city: cust.city || '',
      });
      if (cust.internalRemarks) {
        try {
          const parsedNotes = JSON.parse(cust.internalRemarks);
          if (Array.isArray(parsedNotes)) setNotes(parsedNotes);
        } catch {
          setNotes([
            {
              id: 'note-legacy',
              text: cust.internalRemarks,
              author: 'Staff',
              createdAt: cust.updatedAt || cust.createdAt,
            },
          ]);
        }
      } else {
        setNotes([]);
      }
      setPrefFormData({
        preferredChannel: cust.preferredChannel || 'WHATSAPP',
        preferredAirlines: Array.isArray(cust.preferredAirlines)
          ? cust.preferredAirlines.join(', ')
          : cust.preferredAirlines || '',
        preferredDestinations: Array.isArray(cust.preferredDestinations)
          ? cust.preferredDestinations.join(', ')
          : cust.preferredDestinations || '',
        preferredCabinClass: cust.preferredCabinClass || 'Economy',
        preferredSeat: cust.preferredSeat || 'Window',
        mealPreference: cust.mealPreference || 'Vegetarian',
        budgetRange: cust.budgetRange || '₹50,000 - ₹1,50,000',
        specialAssistance: cust.specialAssistance || '',
        internalRemarks: cust.internalRemarks || '',
      });
    } catch (err: any) {
      console.error('Failed to load customer profile:', err);
      setError(err.message || 'Error connecting to database');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (customerId) loadData();
  }, [customerId]);

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPreferences(true);
    try {
      const res = await updateCustomerPreferencesAction(customerId, {
        preferredChannel: prefFormData.preferredChannel,
        preferredAirlines: prefFormData.preferredAirlines.split(',').map((s) => s.trim()).filter(Boolean),
        preferredDestinations: prefFormData.preferredDestinations.split(',').map((s) => s.trim()).filter(Boolean),
        preferredCabinClass: prefFormData.preferredCabinClass,
        preferredSeat: prefFormData.preferredSeat,
        mealPreference: prefFormData.mealPreference,
        budgetRange: prefFormData.budgetRange,
        specialAssistance: prefFormData.specialAssistance,
        internalRemarks: prefFormData.internalRemarks,
      });

      if (res.success) {
        setEditingPreferences(false);
        setActionFeedback({ type: 'ok', text: 'Travel preferences saved.' });
        await loadData();
      } else {
        setActionFeedback({ type: 'err', text: res.error || 'Failed to save preferences.' });
      }
    } catch (err: any) {
      setActionFeedback({ type: 'err', text: `Error saving preferences: ${err.message}` });
    } finally {
      setSavingPreferences(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim()) return;
    const res = await addCustomerInternalNoteAction(customerId, newNote.trim());
    if (res.success && res.notes) {
      setNotes(res.notes);
      setNewNote('');
      setActionFeedback({ type: 'ok', text: 'Internal note added.' });
    } else {
      setActionFeedback({ type: 'err', text: res.error || 'Failed to save note.' });
    }
  };

  const handleSaveBasicInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBasicInfo(true);
    try {
      const res = await updateCustomerPreferencesAction(customerId, {
        fullName: basicForm.fullName.trim(),
        phoneNumber: basicForm.phoneNumber.trim(),
        email: basicForm.email.trim() || undefined,
        city: basicForm.city.trim() || undefined,
      });
      if (res.success) {
        setEditingBasicInfo(false);
        setActionFeedback({ type: 'ok', text: 'Customer profile updated.' });
        await loadData();
      } else {
        setActionFeedback({ type: 'err', text: res.error || 'Failed to update customer info.' });
      }
    } finally {
      setSavingBasicInfo(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileData?.customer || !msgContent.trim()) return;
    const customer = profileData.customer;
    setSendingMsg(true);
    try {
      const recipient =
        msgChannel === 'EMAIL'
          ? customer.email
          : `${customer.phoneCountryCode || '+91'}${customer.phoneNumber}`;
      await sendCustomerUpdateAction({
        customerId: customer.id,
        recipientContact: recipient,
        channel: msgChannel as any,
        category: 'CUSTOM_UPDATE' as any,
        templateTitle: 'Custom Travel Message',
        subject: msgSubject || 'Travel update from Varni Holidays',
        content: msgContent,
        senderUserId: currentUser.id,
        senderUserName: currentUser.fullName,
      });
      setMsgStatus('Message dispatched successfully!');
      setTimeout(() => {
        setShowMsgModal(false);
        setMsgContent('');
        setMsgStatus(null);
        loadData();
      }, 1200);
    } catch (err: any) {
      setMsgStatus(`Error: ${err.message}`);
    } finally {
      setSendingMsg(false);
    }
  };

  const handleScheduleFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileData?.customer) return;
    setFollowUpSaving(true);
    try {
      const res = await createFollowUpAction({
        customerId: profileData.customer.id,
        dueDate: followUpDueDate,
        title: followUpTitle.trim(),
        notes: followUpNotes.trim(),
        assignedUserId: currentUser.id,
      });
      if (res.success) {
        setShowFollowUpModal(false);
        setFollowUpNotes('');
        setActionFeedback({ type: 'ok', text: 'Follow-up scheduled.' });
        await loadData();
      } else {
        setActionFeedback({ type: 'err', text: res.error || 'Failed to schedule follow-up.' });
      }
    } catch (err: any) {
      setActionFeedback({ type: 'err', text: `Error scheduling follow-up: ${err.message}` });
    } finally {
      setFollowUpSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] bg-[#F7F8FA]">
        <div className="w-6 h-6 border-2 border-[#153650] border-t-transparent rounded-none animate-spin mb-3" />
        <p className="text-xs font-semibold text-[#718096] uppercase font-mono">
          Loading 360° customer dossier...
        </p>
      </div>
    );
  }

  if (error || !profileData) {
    return (
      <div className="p-8 max-w-xl mx-auto text-center space-y-4">
        <AlertTriangle size={32} className="text-[#C58A27] mx-auto" />
        <h2 className="text-base font-bold text-[#153650]">Customer Dossier Unavailable</h2>
        <p className="text-xs text-[#718096]">{error || 'Unable to locate customer profile in Anand HQ database.'}</p>
        <Link
          href="/admin/customers"
          className="inline-block px-4 py-2 bg-[#153650] text-[#FFFFFF] text-xs font-bold rounded-none"
        >
          Return to Customer Directory
        </Link>
      </div>
    );
  }

  const {
    customer,
    stats,
    flightHolds = [],
    leads = [],
    bookings = [],
    quotations = [],
    followUps = [],
    staffTasks = [],
    inboxConversations = [],
    timeline = [],
  } = profileData;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#F7F8FA] text-[#172B45]">
      <PageHeader
        title={customer.fullName}
        subtitle={`Client Dossier: ${customer.id} • Registered ${new Date(customer.createdAt).toLocaleDateString('en-IN')} • Single Customer View`}
        breadcrumbs={[
          { label: 'Customers & CRM', href: '/admin/customers' },
          { label: 'Directory', href: '/admin/customers' },
          { label: customer.fullName },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2 relative">
            <Link
              href={`/admin/quotations/create?customerId=${customer.id}&customerName=${encodeURIComponent(customer.fullName)}&customerPhone=${encodeURIComponent(customer.phoneNumber)}`}
              className="px-3.5 py-2 bg-[#168653] hover:bg-[#126b42] text-[#FFFFFF] text-xs font-bold rounded-none flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Plus size={13} className="text-[#FFFFFF]" />
              <span>Create Quotation</span>
            </Link>
            <button
              type="button"
              onClick={() => setShowMsgModal(true)}
              className="px-3.5 py-2 bg-[#002037] hover:bg-[#24689B] text-[#FFFFFF] text-xs font-bold rounded-none flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Send size={13} className="text-[#E9B95E]" />
              <span>Contact Client</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreActionsOpen((v) => !v)}
                aria-expanded={moreActionsOpen}
                aria-label="More customer actions"
                className="px-3 py-2 bg-[#FFFFFF] border border-[#E5E8ED] text-xs font-semibold text-[#153650] hover:bg-[#F9FAFB] rounded-none inline-flex items-center gap-1.5"
              >
                <MoreHorizontal size={14} />
                <span>Actions</span>
                <ChevronDown size={12} />
              </button>

              {moreActionsOpen && (
                <div className="absolute right-0 mt-1 w-48 bg-white border border-[#E5E8ED] shadow-lg z-30 py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreActionsOpen(false);
                      setShowFollowUpModal(true);
                    }}
                    className="w-full text-left px-3 py-2 text-[#153650] hover:bg-[#F8FAFC] flex items-center gap-2"
                  >
                    <Clock size={13} className="text-[#24689B]" /> New Follow-up
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreActionsOpen(false);
                      setEditingBasicInfo((v) => !v);
                    }}
                    className="w-full text-left px-3 py-2 text-[#153650] hover:bg-[#F8FAFC] flex items-center gap-2"
                  >
                    <FileText size={13} className="text-[#24689B]" /> Edit Customer Info
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreActionsOpen(false);
                      loadData();
                    }}
                    className="w-full text-left px-3 py-2 text-[#153650] hover:bg-[#F8FAFC] flex items-center gap-2"
                  >
                    <RotateCw size={13} className="text-[#24689B]" /> Refresh Dossier
                  </button>
                  <Link
                    href="/admin/customers"
                    onClick={() => setMoreActionsOpen(false)}
                    className="block px-3 py-2 text-[#667085] hover:bg-[#F8FAFC] border-t border-[#E5E8ED]"
                  >
                    ← Back to Directory
                  </Link>
                </div>
              )}
            </div>
          </div>
        }
      />

      <main className="p-4 sm:p-6 lg:p-8 flex-1 flex flex-col min-w-0 space-y-6 max-w-7xl mx-auto w-full">
        {actionFeedback && (
          <div
            className={`px-4 py-2.5 border text-xs flex items-center justify-between ${
              actionFeedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            <span>{actionFeedback.text}</span>
            <button type="button" onClick={() => setActionFeedback(null)} className="font-bold px-2">
              ✕
            </button>
          </div>
        )}
        {editingBasicInfo && (
          <form onSubmit={handleSaveBasicInfo} className="bg-white border border-[#24689B] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={basicForm.fullName}
                onChange={(e) => setBasicForm({ ...basicForm, fullName: e.target.value })}
                className="w-full h-9 px-2.5 text-xs border border-[#CBD5E1]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">Phone</label>
              <input
                type="text"
                required
                value={basicForm.phoneNumber}
                onChange={(e) => setBasicForm({ ...basicForm, phoneNumber: e.target.value })}
                className="w-full h-9 px-2.5 text-xs border border-[#CBD5E1]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">Email</label>
              <input
                type="email"
                value={basicForm.email}
                onChange={(e) => setBasicForm({ ...basicForm, email: e.target.value })}
                className="w-full h-9 px-2.5 text-xs border border-[#CBD5E1]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">City</label>
              <input
                type="text"
                value={basicForm.city}
                onChange={(e) => setBasicForm({ ...basicForm, city: e.target.value })}
                className="w-full h-9 px-2.5 text-xs border border-[#CBD5E1]"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingBasicInfo}
                className="h-9 px-4 bg-[#002037] text-white text-xs font-bold"
              >
                {savingBasicInfo ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setEditingBasicInfo(false)}
                className="h-9 px-3 border border-[#CBD5E1] text-xs"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
        {/* SUMMARY STATS BANNER */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 rounded-none shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#718096]">
              Total Enquiries / Leads
            </span>
            <div className="text-xl font-bold text-[#153650] mt-1 font-headline">
              {stats?.totalEnquiries || leads.length}
            </div>
            <p className="text-[11px] text-[#718096] mt-0.5">Travel briefs recorded</p>
          </div>

          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 rounded-none shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#718096]">
              Confirmed Bookings & Holds
            </span>
            <div className="text-xl font-bold text-[#168653] mt-1 font-headline">
              {stats?.totalBookings ?? bookings.length} <span className="text-xs text-[#718096]">({flightHolds.length} holds)</span>
            </div>
            <p className="text-[11px] text-[#168653] mt-0.5">Tickets & files</p>
          </div>

          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 rounded-none shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#718096]">
              Lifetime Spend (₹)
            </span>
            <div className="text-xl font-bold text-[#153650] mt-1 font-headline">
              ₹{(stats?.totalSpendInr || 0).toLocaleString()}
            </div>
            <p className="text-[11px] text-[#718096] mt-0.5">Realized revenue</p>
          </div>

          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 rounded-none shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#718096]">
              Outstanding Due (₹)
            </span>
            <div className="text-xl font-bold text-[#D54747] mt-1 font-headline">
              ₹{(stats?.outstandingDueInr || 0).toLocaleString()}
            </div>
            <p className="text-[11px] text-[#D54747] mt-0.5">Pending collection</p>
          </div>
        </div>

        {/* 360° TAB NAVIGATOR (6 Consolidated Views) */}
        <div className="bg-[#FFFFFF] border border-[#E5E8ED] shadow-xs">
          <div className="flex items-center border-b border-[#E5E8ED] px-3 overflow-x-auto crm-scrollbar">
            <button
              onClick={() => setActiveTab('OVERVIEW')}
              className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 whitespace-nowrap transition-colors ${
                activeTab === 'OVERVIEW'
                  ? 'border-[#24689B] text-[#24689B] bg-[#F7F8FA]'
                  : 'border-transparent text-[#667085] hover:text-[#153650]'
              }`}
            >
              Profile &amp; Preferences
            </button>
            <button
              onClick={() => setActiveTab('ENQUIRIES')}
              className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 whitespace-nowrap transition-colors ${
                activeTab === 'ENQUIRIES'
                  ? 'border-[#24689B] text-[#24689B] bg-[#F7F8FA]'
                  : 'border-transparent text-[#667085] hover:text-[#153650]'
              }`}
            >
              Enquiries &amp; Quotes ({leads.length + quotations.length})
            </button>
            <button
              onClick={() => setActiveTab('BOOKINGS')}
              className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 whitespace-nowrap transition-colors ${
                activeTab === 'BOOKINGS'
                  ? 'border-[#24689B] text-[#24689B] bg-[#F7F8FA]'
                  : 'border-transparent text-[#667085] hover:text-[#153650]'
              }`}
            >
              Bookings &amp; Holds ({bookings.length + flightHolds.length})
            </button>
            <button
              onClick={() => setActiveTab('TASKS')}
              className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 whitespace-nowrap transition-colors ${
                activeTab === 'TASKS'
                  ? 'border-[#24689B] text-[#24689B] bg-[#F7F8FA]'
                  : 'border-transparent text-[#667085] hover:text-[#153650]'
              }`}
            >
              Follow-ups &amp; Tasks ({followUps.length + staffTasks.length})
            </button>
            <button
              onClick={() => setActiveTab('WHATSAPP')}
              className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 whitespace-nowrap transition-colors ${
                activeTab === 'WHATSAPP'
                  ? 'border-[#24689B] text-[#24689B] bg-[#F7F8FA]'
                  : 'border-transparent text-[#667085] hover:text-[#153650]'
              }`}
            >
              WhatsApp &amp; Inbox ({inboxConversations.length})
            </button>
            <button
              onClick={() => setActiveTab('TIMELINE')}
              className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 whitespace-nowrap transition-colors ${
                activeTab === 'TIMELINE'
                  ? 'border-[#24689B] text-[#24689B] bg-[#F7F8FA]'
                  : 'border-transparent text-[#667085] hover:text-[#153650]'
              }`}
            >
              Timeline &amp; Notes ({timeline.length})
            </button>
          </div>

          <div className="p-5 sm:p-6">
            {/* TAB 1: OVERVIEW */}
            {activeTab === 'OVERVIEW' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono border-b border-[#E5E8ED] pb-2">
                      Verified Contact Channels
                    </h3>
                    <div className="space-y-3 text-xs">
                      <div className="flex items-center gap-3">
                        <Phone size={14} className="text-[#24689B]" />
                        <span className="font-semibold text-[#153650] w-32">Mobile Number:</span>
                        <span className="font-mono font-bold text-[#153650]">
                          {customer.phoneCountryCode || '+91'} {customer.phoneNumber}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Mail size={14} className="text-[#24689B]" />
                        <span className="font-semibold text-[#153650] w-32">Email Address:</span>
                        <span className="font-mono">{customer.email || 'None on record'}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <MapPin size={14} className="text-[#24689B]" />
                        <span className="font-semibold text-[#153650] w-32">Location:</span>
                        <span>{customer.city || 'Anand'}, Gujarat, India</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <MessageSquare size={14} className="text-[#168653]" />
                        <span className="font-semibold text-[#153650] w-32">Preferred Channel:</span>
                        <span className="font-bold text-[#168653] uppercase">{customer.preferredChannel || 'WHATSAPP'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono border-b border-[#E5E8ED] pb-2">
                      Account Dossier & Staff Assignment
                    </h3>
                    <div className="space-y-3 text-xs">
                      <div className="flex items-center gap-3">
                        <User size={14} className="text-[#24689B]" />
                        <span className="font-semibold text-[#153650] w-36">Assigned Manager:</span>
                        <span className="font-medium text-[#153650]">{customer.assignedStaff?.fullName || 'Neel Patel (Super Admin)'}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Calendar size={14} className="text-[#24689B]" />
                        <span className="font-semibold text-[#153650] w-36">Client Since:</span>
                        <span className="font-mono">{new Date(customer.createdAt).toLocaleDateString()}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Clock size={14} className="text-[#24689B]" />
                        <span className="font-semibold text-[#153650] w-36">Last Activity:</span>
                        <span className="font-mono">{new Date(customer.updatedAt || customer.createdAt).toLocaleString()}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Shield size={14} className="text-[#24689B]" />
                        <span className="font-semibold text-[#153650] w-36">Record Integrity:</span>
                        <span className="text-[#168653] font-semibold">Verified Unique Profile (Deduplicated)</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Recent Enquiry Travel Briefs (Routes, Dates, Pax, Remarks) */}
                {leads.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-[#E5E8ED]">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
                        Latest Travel Enquiries & Flight Routings
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('ENQUIRIES')}
                        className="text-xs font-bold text-[#24689B] hover:underline"
                      >
                        View All Enquiries ({leads.length}) →
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {leads.slice(0, 4).map((l: any) => {
                        const details = resolveLeadDisplayDetails(l);
                        return (
                          <div key={l.id} className="p-3.5 bg-[#F8FAFC] border border-[#E5E8ED] space-y-1.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setInspectedLead(l)}
                                className="font-mono font-bold text-[#24689B] hover:underline text-left"
                              >
                                {l.referenceId}
                              </button>
                              <div className="flex items-center gap-1.5">
                                <StatusBadge status={l.serviceType} type="service" size="sm" />
                                <StatusBadge status={l.stage} type="lead" size="sm" />
                              </div>
                            </div>
                            <div className="font-bold text-[#153650] text-sm">
                              {details.routeOrDestination}
                            </div>
                            <div className="text-[11px] text-[#4B5563] font-mono flex flex-wrap gap-x-3 gap-y-0.5">
                              <span>Dates: <strong>{details.formattedDateRange}</strong></span>
                              <span>Pax: <strong>{details.paxBreakdown}</strong></span>
                              {l.flightDetail?.cabinClass && <span>Class: <strong>{l.flightDetail.cabinClass}</strong></span>}
                            </div>
                            {(details.mealPreference || details.wheelchairAssistance) && (
                              <div className="flex flex-wrap gap-1.5 text-[10px]">
                                {details.mealPreference && (
                                  <span className="px-1.5 py-0.5 bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] font-semibold">
                                    Meal: {details.mealPreference}
                                  </span>
                                )}
                                {details.wheelchairAssistance && (
                                  <span className="px-1.5 py-0.5 bg-[#FEF2F2] text-[#DC2626] border border-[#FCDAD7] font-semibold">
                                    Assistance: {details.wheelchairAssistance}
                                  </span>
                                )}
                              </div>
                            )}
                            {details.specialRemarks && (
                              <p className="text-[11px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-2 py-1 mt-1">
                                <strong>Remark:</strong> {details.specialRemarks}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TRAVEL WALLET & ENCRYPTED DOCUMENTS (UNIFIED IN PROFILE) */}
            {activeTab === 'OVERVIEW' && (
              <div className="mt-8 pt-6 border-t border-[#E5E8ED]">
                <TravelWalletPanel customerId={customer.id} customerName={customer.fullName} />
              </div>
            )}

            {/* TAB 2 (MERGED INTO OVERVIEW): TRAVEL PREFERENCES & CRM */}
            {activeTab === 'OVERVIEW' && (
              <div className="space-y-6 mt-8 pt-6 border-t border-[#E5E8ED]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
                      Client Travel Preferences & Staff Intelligence
                    </h3>
                    <p className="text-xs text-[#718096] mt-0.5">
                      Tailor personalized holiday recommendations, seat assignments, and meal choices
                    </p>
                  </div>
                  {!editingPreferences ? (
                    <button
                      onClick={() => setEditingPreferences(true)}
                      className="px-3 py-1.5 bg-[#153650] text-[#FFFFFF] text-xs font-bold rounded-none flex items-center gap-1.5 hover:bg-[#24689B]"
                    >
                      <Edit2 size={13} />
                      <span>Edit Preferences</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => setEditingPreferences(false)}
                      className="px-3 py-1.5 bg-[#FFFFFF] border border-[#E5E8ED] text-xs font-semibold text-[#718096] rounded-none hover:bg-[#F9FAFB]"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {editingPreferences ? (
                  <form onSubmit={handleSavePreferences} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#153650] mb-1">
                          Preferred Communication Channel
                        </label>
                        <select
                          value={prefFormData.preferredChannel}
                          onChange={(e) => setPrefFormData({ ...prefFormData, preferredChannel: e.target.value })}
                          className="w-full h-8 px-2 bg-[#FFFFFF] border border-[#E5E8ED] rounded-none text-xs"
                        >
                          <option value="WHATSAPP">WhatsApp</option>
                          <option value="EMAIL">Email</option>
                          <option value="PHONE_CALL">Phone Call</option>
                          <option value="WEBSITE">Website Portal</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#153650] mb-1">
                          Preferred Cabin Class
                        </label>
                        <select
                          value={prefFormData.preferredCabinClass}
                          onChange={(e) => setPrefFormData({ ...prefFormData, preferredCabinClass: e.target.value })}
                          className="w-full h-8 px-2 bg-[#FFFFFF] border border-[#E5E8ED] rounded-none text-xs"
                        >
                          <option value="Economy">Economy</option>
                          <option value="Premium Economy">Premium Economy</option>
                          <option value="Business">Business</option>
                          <option value="First">First Class</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#153650] mb-1">
                          Preferred Seat
                        </label>
                        <select
                          value={prefFormData.preferredSeat}
                          onChange={(e) => setPrefFormData({ ...prefFormData, preferredSeat: e.target.value })}
                          className="w-full h-8 px-2 bg-[#FFFFFF] border border-[#E5E8ED] rounded-none text-xs"
                        >
                          <option value="Window">Window</option>
                          <option value="Aisle">Aisle</option>
                          <option value="Extra Legroom">Extra Legroom</option>
                          <option value="Front Row">Front Row</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#153650] mb-1">
                          Meal Preference
                        </label>
                        <select
                          value={prefFormData.mealPreference}
                          onChange={(e) => setPrefFormData({ ...prefFormData, mealPreference: e.target.value })}
                          className="w-full h-8 px-2 bg-[#FFFFFF] border border-[#E5E8ED] rounded-none text-xs"
                        >
                          <option value="Vegetarian">Vegetarian (AVML)</option>
                          <option value="Jain Meal">Jain Meal (VJML)</option>
                          <option value="Hindu Meal">Hindu Meal (HNML)</option>
                          <option value="Halal">Halal Meal (MOML)</option>
                          <option value="Non-Vegetarian">Non-Vegetarian (Standard)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#153650] mb-1">
                          Typical Budget Range
                        </label>
                        <input
                          type="text"
                          value={prefFormData.budgetRange}
                          onChange={(e) => setPrefFormData({ ...prefFormData, budgetRange: e.target.value })}
                          placeholder="e.g. ₹1,00,000 - ₹2,50,000"
                          className="w-full h-8 px-2.5 bg-[#FFFFFF] border border-[#E5E8ED] rounded-none text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#153650] mb-1">
                          Special Assistance Requirements
                        </label>
                        <input
                          type="text"
                          value={prefFormData.specialAssistance}
                          onChange={(e) => setPrefFormData({ ...prefFormData, specialAssistance: e.target.value })}
                          placeholder="e.g. Wheelchair assistance, bassinet"
                          className="w-full h-8 px-2.5 bg-[#FFFFFF] border border-[#E5E8ED] rounded-none text-xs"
                        />
                      </div>

                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block text-[11px] font-semibold text-[#153650] mb-1">
                          Preferred Airlines (Comma separated)
                        </label>
                        <input
                          type="text"
                          value={prefFormData.preferredAirlines}
                          onChange={(e) => setPrefFormData({ ...prefFormData, preferredAirlines: e.target.value })}
                          placeholder="e.g. Emirates, Singapore Airlines, Air India, Qatar Airways"
                          className="w-full h-8 px-2.5 bg-[#FFFFFF] border border-[#E5E8ED] rounded-none text-xs"
                        />
                      </div>

                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block text-[11px] font-semibold text-[#153650] mb-1">
                          Favorite / Dream Destinations (Comma separated)
                        </label>
                        <input
                          type="text"
                          value={prefFormData.preferredDestinations}
                          onChange={(e) => setPrefFormData({ ...prefFormData, preferredDestinations: e.target.value })}
                          placeholder="e.g. Dubai, Switzerland, Bali, London, Paris"
                          className="w-full h-8 px-2.5 bg-[#FFFFFF] border border-[#E5E8ED] rounded-none text-xs"
                        />
                      </div>

                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block text-[11px] font-semibold text-[#153650] mb-1">
                          Internal Staff Remarks & Intelligence
                        </label>
                        <textarea
                          rows={3}
                          value={prefFormData.internalRemarks}
                          onChange={(e) => setPrefFormData({ ...prefFormData, internalRemarks: e.target.value })}
                          placeholder="Confidential remarks regarding traveler demeanor, payment promptness, negotiation habits..."
                          className="w-full p-2.5 bg-[#FFFFFF] border border-[#E5E8ED] rounded-none text-xs resize-none"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E8ED]">
                      <button
                        type="button"
                        onClick={() => setEditingPreferences(false)}
                        className="px-4 py-1.5 border border-[#E5E8ED] text-xs font-semibold text-[#667085] rounded-none hover:bg-[#F9FAFB]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingPreferences}
                        className="px-5 py-1.5 bg-[#153650] hover:bg-[#24689B] text-[#FFFFFF] text-xs font-bold rounded-none flex items-center gap-1.5"
                      >
                        <Save size={13} />
                        <span>{savingPreferences ? 'Saving...' : 'Save Preferences'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-xs">
                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E5E8ED]">
                      <span className="text-[10px] font-bold uppercase text-[#718096]">Preferred Cabin Class</span>
                      <div className="text-sm font-bold text-[#153650] mt-1">{customer.preferredCabinClass || 'Economy'}</div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E5E8ED]">
                      <span className="text-[10px] font-bold uppercase text-[#718096]">Seat & Meal</span>
                      <div className="text-sm font-bold text-[#153650] mt-1">
                        {customer.preferredSeat || 'Window'} • {customer.mealPreference || 'Vegetarian'}
                      </div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E5E8ED]">
                      <span className="text-[10px] font-bold uppercase text-[#718096]">Budget Range</span>
                      <div className="text-sm font-bold text-[#153650] mt-1 font-mono">
                        {customer.budgetRange || '₹50,000 - ₹1,50,000'}
                      </div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E5E8ED] sm:col-span-2 lg:col-span-3">
                      <span className="text-[10px] font-bold uppercase text-[#718096]">Preferred Airlines</span>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {Array.isArray(customer.preferredAirlines) && customer.preferredAirlines.length > 0 ? (
                          customer.preferredAirlines.map((air: string, idx: number) => (
                            <span key={idx} className="px-2 py-0.5 bg-[#FFFFFF] border border-[#E5E8ED] font-semibold text-[#153650]">
                              {air}
                            </span>
                          ))
                        ) : (
                          <span className="text-[#718096]">No preferred carriers specified.</span>
                        )}
                      </div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E5E8ED] sm:col-span-2 lg:col-span-3">
                      <span className="text-[10px] font-bold uppercase text-[#718096]">Preferred Destinations</span>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {Array.isArray(customer.preferredDestinations) && customer.preferredDestinations.length > 0 ? (
                          customer.preferredDestinations.map((dest: string, idx: number) => (
                            <span key={idx} className="px-2 py-0.5 bg-[#FFFFFF] border border-[#E5E8ED] font-semibold text-[#24689B]">
                              {dest}
                            </span>
                          ))
                        ) : (
                          <span className="text-[#718096]">No preferred destinations specified.</span>
                        )}
                      </div>
                    </div>

                    {customer.specialAssistance && (
                      <div className="p-3.5 bg-[#FEF3C7] border border-[#FDE68A] sm:col-span-2 lg:col-span-3">
                        <span className="text-[10px] font-bold uppercase text-[#92400E]">Special Assistance Note</span>
                        <p className="text-xs text-[#92400E] font-medium mt-1">{customer.specialAssistance}</p>
                      </div>
                    )}

                    {customer.internalRemarks && (
                      <div className="p-3.5 bg-[#F8FAFC] border border-[#E5E8ED] sm:col-span-2 lg:col-span-3">
                        <span className="text-[10px] font-bold uppercase text-[#718096]">Internal Consultant Remarks</span>
                        <p className="text-xs text-[#172B45] mt-1 whitespace-pre-wrap">{customer.internalRemarks}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* FLIGHT HOLDS & PNRS (GROUPED WITH BOOKINGS) */}
            {activeTab === 'BOOKINGS' && (
              <div className="space-y-4 mt-8 pt-6 border-t border-[#E5E8ED]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
                      Flight Hold & Ticket Issuance Records
                    </h3>
                    <p className="text-xs text-[#718096] mt-0.5">
                      Direct integration with FlightHoldPNR records and issued e-tickets
                    </p>
                  </div>
                  <Link
                    href="/admin/flight-holds"
                    className="px-3 py-1.5 bg-[#153650] hover:bg-[#24689B] text-[#FFFFFF] text-xs font-bold rounded-none"
                  >
                    + New Flight Hold
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#E5E8ED] text-[10px] uppercase text-[#718096] bg-[#F8FAFC]">
                        <th className="py-2.5 px-3">PNR</th>
                        <th className="py-2.5 px-3">Airline & Flight</th>
                        <th className="py-2.5 px-3">Sector</th>
                        <th className="py-2.5 px-3">Departure</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Issuance Amount</th>
                        <th className="py-2.5 px-3 text-right">E-Ticket</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E8ED]">
                      {flightHolds.map((h: any) => {
                        const depDate = h.departureDate ? new Date(h.departureDate) : null;
                        const depLabel = depDate && !Number.isNaN(depDate.getTime()) ? depDate.toLocaleDateString('en-IN') : 'Flexible';
                        const holdStatus = (h.status || 'HELD').toString();
                        return (
                        <tr key={h.id} className="hover:bg-[#F8FAFC]">
                          <td className="py-3 px-3 font-mono font-bold text-[#153650]">
                            {h.pnr || 'Pending PNR'}
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-semibold">{h.airlineName || h.airlineCode || 'Airline'}</span>
                            <span className="text-[11px] text-[#718096] ml-1.5 font-mono">({h.flightNumber || '—'})</span>
                          </td>
                          <td className="py-3 px-3 font-mono">
                            {h.originCity || '—'} → {h.destinationCity || '—'}
                          </td>
                          <td className="py-3 px-3 font-mono text-[#667085]">
                            {depLabel} {h.departureTime || ''}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-none ${
                                holdStatus === 'ISSUED'
                                  ? 'bg-[#DEF7EC] text-[#03543F] border border-[#BCF0DA]'
                                  : holdStatus === 'HELD'
                                  ? 'bg-[#FEF08A] text-[#854D0E] border border-[#FDE047]'
                                  : 'bg-[#F3F4F6] text-[#6B7280]'
                              }`}
                            >
                              {holdStatus.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono font-semibold">
                            {h.issuanceAmountInr ? `₹${Number(h.issuanceAmountInr).toLocaleString('en-IN')}` : '—'}
                          </td>
                          <td className="py-3 px-3 text-right">
                            {h.ticketPdfUrl ? (
                              <a
                                href={h.ticketPdfUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 bg-[#168653] hover:bg-[#136C43] text-[#FFFFFF] text-[11px] font-bold rounded-none inline-flex items-center gap-1"
                              >
                                <Download size={11} />
                                <span>Download PDF</span>
                              </a>
                            ) : (
                              <span className="text-[11px] text-[#9CA3AF] italic">No PDF uploaded</span>
                            )}
                          </td>
                        </tr>
                        );
                      })}
                      {flightHolds.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-[#718096]">
                            No flight holds or ticket issuance records on file for this traveler.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 4: ENQUIRIES & LEADS */}
            {activeTab === 'ENQUIRIES' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
                    All Enquiries & Pipeline Deals ({leads.length})
                  </h3>
                  <Link
                    href="/admin/leads"
                    className="px-3 py-1.5 bg-[#153650] hover:bg-[#24689B] text-[#FFFFFF] text-xs font-bold rounded-none"
                  >
                    Open Kanban Board →
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#E5E8ED] text-[10px] uppercase text-[#718096] bg-[#F8FAFC]">
                        <th className="py-2.5 px-3">Reference</th>
                        <th className="py-2.5 px-3">Route / Travel Scope</th>
                        <th className="py-2.5 px-3">Dates & Travellers</th>
                        <th className="py-2.5 px-3">Remarks & Preferences</th>
                        <th className="py-2.5 px-3">Stage</th>
                        <th className="py-2.5 px-3">Expected Value</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E8ED]">
                      {leads.map((l: any) => {
                        const details = resolveLeadDisplayDetails(l);
                        return (
                        <tr key={l.id} className="hover:bg-[#F8FAFC]">
                          <td className="py-3 px-3 font-mono font-bold text-[#153650]">
                            <div>{l.referenceId}</div>
                            <span className="text-[10px] font-normal text-[#718096]">{l.serviceType}</span>
                            <div className="text-[11px] font-sans font-semibold text-slate-700 mt-0.5">
                              {l.contactName || customer.fullName}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-semibold text-[#153650] block">{details.routeOrDestination}</span>
                            {l.flightDetail && (
                              <span className="text-[10px] text-[#718096]">
                                {(l.flightDetail.tripType || 'ONE_WAY').replace(/_/g, ' ')} • {l.flightDetail.cabinClass || 'ECONOMY'}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-[#153650]">
                            <div className="font-semibold">{details.formattedDateRange}</div>
                            <span className="text-[10px] text-[#718096]">{details.paxBreakdown}</span>
                          </td>
                          <td className="py-3 px-3 max-w-[240px]">
                            {(details.mealPreference || details.wheelchairAssistance) && (
                              <div className="flex flex-wrap gap-1 mb-1">
                                {details.mealPreference && (
                                  <span className="px-1.5 py-0.5 bg-[#FEF3C7] text-[#92400E] text-[10px] font-semibold">
                                    {details.mealPreference}
                                  </span>
                                )}
                                {details.wheelchairAssistance && (
                                  <span className="px-1.5 py-0.5 bg-[#FEF2F2] text-[#DC2626] text-[10px] font-semibold">
                                    {details.wheelchairAssistance}
                                  </span>
                                )}
                              </div>
                            )}
                            <span className="text-[11px] text-[#4B5563] block">
                              {details.specialRemarks || 'No special remarks'}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <StatusBadge status={l.stage} type="lead" size="sm" />
                            {l.lossReason && (
                              <span className="text-[10px] text-[#DC2626] block mt-0.5">
                                Reason: {l.lossReason}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono font-semibold">
                            {l.expectedValueInr ? `₹${Number(l.expectedValueInr).toLocaleString()}` : '—'}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-2.5">
                              <Link
                                href={`/admin/quotations/create?customerId=${customer.id}&leadId=${l.id}&customerName=${encodeURIComponent(l.contactName || customer.fullName)}&customerPhone=${encodeURIComponent(l.contactPhone || customer.phoneNumber)}`}
                                className="text-[#168653] font-bold hover:underline inline-flex items-center gap-1"
                              >
                                <Plus size={11} />
                                <span>Draft Quote</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() => setInspectedLead(l)}
                                className="text-[#24689B] font-bold hover:underline"
                              >
                                Inspect Detail
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                      {leads.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-[#718096]">
                            No enquiries or deals on record.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* QUOTATIONS (GROUPED WITH ENQUIRIES) */}
            {activeTab === 'ENQUIRIES' && (
              <div className="space-y-4 mt-8 pt-6 border-t border-[#E5E8ED]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
                      Client Quotations & Travel Proposals ({quotations.length})
                    </h3>
                    <p className="text-xs text-[#718096] mt-0.5">
                      Itemized proposals, official PDF quotes, pricing breakdowns, and client validity
                    </p>
                  </div>
                  <Link
                    href={`/admin/quotations/create?customerId=${customer.id}&customerName=${encodeURIComponent(customer.fullName)}&customerPhone=${encodeURIComponent(customer.phoneNumber)}`}
                    className="px-3 py-1.5 bg-[#168653] hover:bg-[#126b42] text-[#FFFFFF] text-xs font-bold rounded-none flex items-center gap-1.5 transition-colors shadow-xs"
                  >
                    <Plus size={13} />
                    <span>Create Quotation</span>
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#E5E8ED] text-[10px] uppercase text-[#718096] bg-[#F8FAFC]">
                        <th className="py-2.5 px-3">Quotation Ref</th>
                        <th className="py-2.5 px-3">Proposal Title</th>
                        <th className="py-2.5 px-3">Destination</th>
                        <th className="py-2.5 px-3">Total Amount</th>
                        <th className="py-2.5 px-3">Valid Until</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E8ED]">
                      {quotations.map((q: any) => {
                        const qRef = q.quotationReference || q.quotationNumber || q.id;
                        return (
                          <tr key={q.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3 px-3 font-mono font-bold text-[#153650]">{qRef}</td>
                            <td className="py-3 px-3">
                              <span className="font-semibold text-[#153650] block">{q.title || 'Travel Proposal'}</span>
                              <span className="text-[10px] text-[#718096]">{q.quotationType || 'PACKAGE'}</span>
                            </td>
                            <td className="py-3 px-3 text-[#667085]">{q.destination || '—'}</td>
                            <td className="py-3 px-3 font-mono font-bold text-[#168653]">
                              ₹{Number(q.totalAmountInr || 0).toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-3 text-[#667085] font-mono text-[11px]">
                              {q.validUntil ? new Date(q.validUntil).toLocaleDateString('en-IN') : '—'}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-none inline-block ${
                                  q.status === 'ACCEPTED'
                                    ? 'bg-[#EAF7EE] text-[#168653] border border-[#B9E6C9]'
                                    : q.status === 'SENT'
                                    ? 'bg-[#EBF5FB] text-[#24689B] border border-[#BDE0F5]'
                                    : q.status === 'REJECTED'
                                    ? 'bg-[#FEF2F2] text-[#DC2626] border border-[#FCDAD7]'
                                    : q.status === 'EXPIRED'
                                    ? 'bg-[#F3F4F6] text-[#6B7280] border border-[#E5E7EB]'
                                    : 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]'
                                }`}
                              >
                                {q.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Link
                                  href={`/admin/quotations/${q.id}`}
                                  className="text-[#24689B] font-bold hover:underline"
                                >
                                  View Proposal →
                                </Link>
                                <Link
                                  href={`/quotation/${qRef}`}
                                  target="_blank"
                                  className="p-1 text-[#718096] hover:text-[#153650]"
                                  title="Client Proposal Page / Print"
                                >
                                  <ExternalLink size={13} />
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {quotations.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-[#718096]">
                            <p className="text-xs mb-2">No quotations or proposals created for this client yet.</p>
                            <Link
                              href={`/admin/quotations/create?customerId=${customer.id}&customerName=${encodeURIComponent(customer.fullName)}&customerPhone=${encodeURIComponent(customer.phoneNumber)}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#168653] hover:bg-[#126b42] text-[#FFFFFF] text-xs font-bold rounded-none"
                            >
                              <Plus size={13} />
                              <span>Generate First Quotation</span>
                            </Link>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 6: FOLLOW-UPS & TASKS */}
            {activeTab === 'TASKS' && (
              <div className="space-y-6">
                {/* FOLLOW-UPS SECTION */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-3">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
                        Client Follow-ups ({followUps.length})
                      </h3>
                      <p className="text-xs text-[#718096] mt-0.5">
                        Scheduled consultant callbacks, enquiry follow-ups, and itinerary reviews
                      </p>
                    </div>
                    <button
                      onClick={() => setShowFollowUpModal(true)}
                      className="px-3 py-1.5 bg-[#24689B] hover:bg-[#153650] text-[#FFFFFF] text-xs font-bold rounded-none flex items-center gap-1.5 transition-colors shadow-xs"
                    >
                      <Clock size={13} className="text-[#E9B95E]" />
                      <span>Schedule Follow-up</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-[#E5E8ED] text-[10px] uppercase text-[#718096] bg-[#F8FAFC]">
                          <th className="py-2.5 px-3">Follow-up Title</th>
                          <th className="py-2.5 px-3">Due Date & Time</th>
                          <th className="py-2.5 px-3">Assigned Staff</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">Notes</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E8ED]">
                        {followUps.map((f: any) => (
                          <tr key={f.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3 px-3 font-semibold text-[#153650]">
                              {f.title || 'Client Follow-up'}
                            </td>
                            <td className="py-3 px-3 font-mono text-[11px] text-[#667085]">
                              {new Date(f.dueDate).toLocaleString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="py-3 px-3 text-[#153650]">
                              {f.user?.fullName || f.assignedStaff?.fullName || 'Assigned Staff'}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-none inline-block ${
                                  f.status === 'COMPLETED'
                                    ? 'bg-[#EAF7EE] text-[#168653] border border-[#B9E6C9]'
                                    : f.status === 'CANCELLED'
                                    ? 'bg-[#FEF2F2] text-[#DC2626] border border-[#FCDAD7]'
                                    : f.status === 'RESCHEDULED'
                                    ? 'bg-[#EBF5FB] text-[#24689B] border border-[#BDE0F5]'
                                    : new Date(f.dueDate) < new Date()
                                    ? 'bg-[#FEF2F2] text-[#DC2626] border border-[#FCDAD7] font-bold'
                                    : 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]'
                                }`}
                              >
                                {f.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-[#718096] max-w-xs truncate">{f.notes || '—'}</td>
                            <td className="py-3 px-3 text-right">
                              {f.status === 'SCHEDULED' && (
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={async () => {
                                      await completeFollowUpAction(f.id, 'Completed from Customer Dossier');
                                      await loadData();
                                    }}
                                    className="px-2 py-1 bg-[#168653] text-[#FFFFFF] text-[10px] font-bold hover:bg-[#126b42]"
                                  >
                                    Complete
                                  </button>
                                  <button
                                    onClick={async () => {
                                      const newDate = prompt('Enter new due date (YYYY-MM-DDTHH:MM):', new Date().toISOString().slice(0, 16));
                                      if (newDate) {
                                        await rescheduleFollowUpAction(f.id, newDate, 'Rescheduled from Dossier');
                                        await loadData();
                                      }
                                    }}
                                    className="px-2 py-1 bg-[#24689B] text-[#FFFFFF] text-[10px] font-bold hover:bg-[#153650]"
                                  >
                                    Reschedule
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                        {followUps.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-[#718096]">
                              No active follow-ups for this customer.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* STAFF TASKS SECTION */}
                <div className="space-y-3 pt-4 border-t border-[#E5E8ED]">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
                        Assigned Staff Tasks ({staffTasks.length})
                      </h3>
                      <p className="text-xs text-[#718096] mt-0.5">
                        Internal operations and sales delegation tasks linked to this client
                      </p>
                    </div>
                    <Link
                      href="/admin/tasks"
                      className="text-xs font-bold text-[#24689B] hover:underline"
                    >
                      Open Tasks Hub →
                    </Link>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-[#E5E8ED] text-[10px] uppercase text-[#718096] bg-[#F8FAFC]">
                          <th className="py-2.5 px-3">Task Title</th>
                          <th className="py-2.5 px-3">Priority</th>
                          <th className="py-2.5 px-3">Assigned To</th>
                          <th className="py-2.5 px-3">Due Date</th>
                          <th className="py-2.5 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E8ED]">
                        {staffTasks.map((t: any) => (
                          <tr key={t.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3 px-3">
                              <span className="font-semibold text-[#153650] block">{t.title}</span>
                              {t.description && <span className="text-[10px] text-[#718096]">{t.description}</span>}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-none inline-block ${
                                  t.priority === 'URGENT'
                                    ? 'bg-[#FEF2F2] text-[#DC2626] border border-[#FCDAD7]'
                                    : t.priority === 'HIGH'
                                    ? 'bg-[#FFF7ED] text-[#EA580C] border border-[#FFEDD5]'
                                    : 'bg-[#F3F4F6] text-[#6B7280]'
                                }`}
                              >
                                {t.priority}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-[#153650]">
                              {t.assignedTo?.fullName || 'Unassigned'}
                            </td>
                            <td className="py-3 px-3 font-mono text-[11px] text-[#667085]">
                              {t.dueDate ? new Date(t.dueDate).toLocaleDateString('en-IN') : '—'}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-none inline-block ${
                                  t.status === 'COMPLETED'
                                    ? 'bg-[#EAF7EE] text-[#168653] border border-[#B9E6C9]'
                                    : t.status === 'IN_PROGRESS'
                                    ? 'bg-[#EBF5FB] text-[#24689B] border border-[#BDE0F5]'
                                    : 'bg-[#F3F4F6] text-[#6B7280]'
                                }`}
                              >
                                {t.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                        {staffTasks.length === 0 && (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-[#718096]">
                              No internal staff tasks logged for this client profile.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 7: WHATSAPP ENQUIRIES */}
            {activeTab === 'WHATSAPP' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
                      WhatsApp Direct Inquiries ({inboxConversations.length})
                    </h3>
                    <p className="text-xs text-[#718096] mt-0.5">
                      Live WhatsApp incoming leads, message histories, and direct click-to-chat communication
                    </p>
                  </div>
                  <Link
                    href="/admin/wp-leads"
                    className="px-3 py-1.5 bg-[#168653] hover:bg-[#126b42] text-[#FFFFFF] text-xs font-bold rounded-none flex items-center gap-1.5 transition-colors shadow-xs"
                  >
                    <MessageSquare size={13} className="text-[#FFFFFF]" />
                    <span>Open WhatsApp Leads Hub</span>
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#E5E8ED] text-[10px] uppercase text-[#718096] bg-[#F8FAFC]">
                        <th className="py-2.5 px-3">Sender Contact</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Last Active</th>
                        <th className="py-2.5 px-3">Recent Messages</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E8ED]">
                      {inboxConversations.map((conv: any) => {
                        const cleanPhone = (conv.senderPhone || customer.phoneNumber || '').replace(/[^0-9]/g, '');
                        const waLink = `https://wa.me/${cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone}`;
                        const lastMsg = conv.messages && conv.messages.length > 0 ? conv.messages[0] : null;

                        return (
                          <tr key={conv.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3 px-3">
                              <span className="font-mono font-bold text-[#153650] block">{conv.senderPhone}</span>
                              <span className="text-[10px] text-[#718096]">{conv.senderName || customer.fullName}</span>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-none inline-block ${
                                  conv.status === 'CONVERTED'
                                    ? 'bg-[#EAF7EE] text-[#168653] border border-[#B9E6C9]'
                                    : conv.status === 'OPEN'
                                    ? 'bg-[#EBF5FB] text-[#24689B] border border-[#BDE0F5]'
                                    : conv.status === 'SPAM'
                                    ? 'bg-[#FEF2F2] text-[#DC2626] border border-[#FCDAD7]'
                                    : 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]'
                                }`}
                              >
                                {conv.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-mono text-[11px] text-[#667085]">
                              {conv.updatedAt ? new Date(conv.updatedAt).toLocaleString('en-IN') : '—'}
                            </td>
                            <td className="py-3 px-3 text-[#718096] max-w-sm">
                              {lastMsg ? (
                                <p className="truncate">
                                  <span className="font-semibold text-[#153650]">{lastMsg.direction === 'OUTBOUND' ? 'You: ' : 'Guest: '}</span>
                                  {lastMsg.content}
                                </p>
                              ) : (
                                <span className="italic">No messages yet</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <a
                                  href={waLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-2.5 py-1 bg-[#168653] hover:bg-[#126b42] text-[#FFFFFF] text-[11px] font-bold rounded-none inline-flex items-center gap-1"
                                >
                                  <span>Chat on WA</span>
                                  <ExternalLink size={10} />
                                </a>
                                <Link
                                  href={`/admin/wp-leads?conversationId=${conv.id}`}
                                  className="text-[#24689B] font-bold hover:underline"
                                >
                                  Open in CRM →
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {inboxConversations.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-[#718096]">
                            <p className="text-xs mb-2">No WhatsApp chats recorded yet for this client.</p>
                            {customer.phoneNumber && (
                              <a
                                href={`https://wa.me/${(customer.phoneNumber || '').replace(/[^0-9]/g, '')}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#168653] hover:bg-[#126b42] text-[#FFFFFF] text-xs font-bold rounded-none"
                              >
                                <MessageSquare size={13} />
                                <span>Initiate Direct WhatsApp Chat</span>
                              </a>
                            )}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 8: BOOKINGS */}
            {activeTab === 'BOOKINGS' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
                    Confirmed Holiday & Flight Bookings ({bookings.length})
                  </h3>
                  <Link
                    href="/admin/bookings"
                    className="px-3 py-1.5 bg-[#153650] hover:bg-[#24689B] text-[#FFFFFF] text-xs font-bold rounded-none"
                  >
                    View All Bookings
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#E5E8ED] text-[10px] uppercase text-[#718096] bg-[#F8FAFC]">
                        <th className="py-2.5 px-3">Booking Ref</th>
                        <th className="py-2.5 px-3">Service</th>
                        <th className="py-2.5 px-3">Travel Dates</th>
                        <th className="py-2.5 px-3">Total Amount</th>
                        <th className="py-2.5 px-3">Paid Amount</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E8ED]">
                      {bookings.map((b: any) => {
                        const resolvedSvc = b.serviceType || b.lead?.serviceType || b.quotation?.quotationType || 'GENERAL';
                        const resolvedStatus = b.status || 'DRAFT';
                        const resolvedTotal = Number(b.totalAmount ?? b.totalAmountInr ?? 0);
                        const resolvedPaid = Number(b.paidAmount ?? b.paidAmountInr ?? 0);
                        const resolvedDates =
                          b.travelDates ||
                          (b.travelStartDate ? new Date(b.travelStartDate).toLocaleDateString('en-IN') : 'Upcoming');
                        return (
                        <tr key={b.id} className="hover:bg-[#F8FAFC]">
                          <td className="py-3 px-3 font-mono font-bold text-[#153650]">
                            {b.bookingReference || b.id}
                          </td>
                          <td className="py-3 px-3">
                            <StatusBadge status={resolvedSvc} type="service" size="sm" />
                          </td>
                          <td className="py-3 px-3 text-[#667085]">{resolvedDates}</td>
                          <td className="py-3 px-3 font-mono font-semibold">
                            ₹{resolvedTotal.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-3 font-mono font-semibold text-[#168653]">
                            ₹{resolvedPaid.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-3">
                            <StatusBadge status={resolvedStatus} type="booking" size="sm" />
                          </td>
                          <td className="py-3 px-3 text-right">
                            <Link href={`/admin/bookings/${b.id}`} className="text-[#24689B] font-bold hover:underline">
                              Voucher File →
                            </Link>
                          </td>
                        </tr>
                        );
                      })}
                      {bookings.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-[#718096]">
                            No confirmed holiday files yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 6: UNIFIED TIMELINE */}
            {activeTab === 'TIMELINE' && (
              <div className="space-y-4">
                <div className="border-b border-[#E5E8ED] pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
                    Chronological Multi-Source Activity Timeline
                  </h3>
                  <p className="text-xs text-[#718096] mt-0.5">
                    Unified audit trail across website enquiries, leads, flight holds, bookings, follow-ups, and notifications
                  </p>
                </div>

                <div className="relative border-l-2 border-[#E5E8ED] ml-3 pl-5 space-y-5">
                  {timeline.map((item: any) => (
                    <div key={item.id} className="relative">
                      <div
                        className={`absolute -left-[27px] top-1 w-3.5 h-3.5 border-2 border-[#FFFFFF] ${
                          item.type === 'FLIGHT_HOLD'
                            ? 'bg-[#24689B]'
                            : item.type === 'BOOKING'
                            ? 'bg-[#168653]'
                            : item.type === 'FOLLOW_UP'
                            ? 'bg-[#D97706]'
                            : item.type === 'INBOX'
                            ? 'bg-[#0284C7]'
                            : 'bg-[#153650]'
                        }`}
                      />
                      <div className="text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-[#718096]">
                            {new Date(item.timestamp).toLocaleString()}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider ${
                              item.type === 'FLIGHT_HOLD'
                                ? 'bg-[#EBF5FB] text-[#24689B]'
                                : item.type === 'BOOKING'
                                ? 'bg-[#EAF7EE] text-[#168653]'
                                : item.type === 'FOLLOW_UP'
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : item.type === 'INBOX'
                                ? 'bg-[#E0F2FE] text-[#0369A1]'
                                : 'bg-[#F3F4F6] text-[#374151]'
                            }`}
                          >
                            {item.type}
                          </span>
                        </div>
                        <p className="font-bold text-[#153650] mt-1">{item.title}</p>
                        <p className="text-[#4B5563] mt-0.5">{item.description}</p>
                      </div>
                    </div>
                  ))}
                  {timeline.length === 0 && (
                    <p className="py-6 text-center text-[#718096] text-xs">No chronological events logged yet.</p>
                  )}
                </div>
              </div>
            )}

            {/* INTERNAL NOTES (GROUPED WITH TIMELINE) */}
            {activeTab === 'TIMELINE' && (
              <div className="space-y-4 mt-8 pt-6 border-t border-[#E5E8ED]">
                <form onSubmit={handleAddNote} className="space-y-2">
                  <textarea
                    rows={3}
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Enter confidential internal consultant note..."
                    className="w-full p-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-[#153650] text-[#FFFFFF] text-xs font-bold rounded-none"
                    >
                      Post Note
                    </button>
                  </div>
                </form>

                <div className="divide-y divide-[#E5E8ED]">
                  {notes.map((n) => (
                    <div key={n.id} className="py-2.5 text-xs flex items-start gap-2">
                      <StickyNote size={14} className="text-[#C05621] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[#172B45] font-medium">{n.text}</p>
                        <span className="text-[10px] font-mono text-[#718096]">
                          Posted by {n.author} • {new Date(n.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>
                  ))}
                  {notes.length === 0 && (
                    <p className="py-6 text-center text-[#718096] text-xs">No internal notes posted yet.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* QUICK MESSAGE MODAL */}
      {showMsgModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#153650]/50 backdrop-blur-xs">
          <div className="bg-[#FFFFFF] border border-[#E5E8ED] w-full max-w-lg shadow-2xl rounded-none flex flex-col overflow-hidden">
            <div className="min-h-12 px-4 py-2 border-b border-[#E5E8ED] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
              <span className="text-xs font-bold uppercase text-[#153650] font-mono">
                Message {customer.fullName}
              </span>
              <button onClick={() => setShowMsgModal(false)} className="text-[#718096] hover:text-[#153650]">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSendMessage} className="p-4 space-y-3">
              {msgStatus && (
                <div className="p-2.5 text-xs bg-[#DEF7EC] border border-[#BCF0DA] text-[#03543F]">
                  {msgStatus}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMsgChannel('WHATSAPP')}
                  className={`py-2 text-xs font-semibold border ${
                    msgChannel === 'WHATSAPP' ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]' : 'border-[#E5E8ED]'
                  }`}
                >
                  WhatsApp ({customer.phoneCountryCode || '+91'} {customer.phoneNumber})
                </button>
                <button
                  type="button"
                  onClick={() => setMsgChannel('EMAIL')}
                  className={`py-2 text-xs font-semibold border ${
                    msgChannel === 'EMAIL' ? 'border-[#24689B] bg-[#EFF6FF] text-[#1D4ED8]' : 'border-[#E5E8ED]'
                  }`}
                >
                  Resend Email ({customer.email || 'No email'})
                </button>
              </div>

              {msgChannel === 'EMAIL' && (
                <input
                  type="text"
                  value={msgSubject}
                  onChange={(e) => setMsgSubject(e.target.value)}
                  placeholder="Subject line..."
                  className="w-full h-8 px-2.5 text-xs border border-[#E5E8ED]"
                />
              )}

              <textarea
                rows={4}
                required
                value={msgContent}
                onChange={(e) => setMsgContent(e.target.value)}
                placeholder="Type your message to the customer..."
                className="w-full p-2.5 text-xs border border-[#E5E8ED] resize-none"
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={() => setShowMsgModal(false)}
                  className="px-3 py-1.5 text-xs border border-[#E5E8ED] text-[#667085]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingMsg}
                  className="px-4 py-1.5 bg-[#153650] text-[#FFFFFF] text-xs font-bold"
                >
                  {sendingMsg ? 'Dispatching...' : 'Send Message'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUICK FOLLOW-UP MODAL */}
      {showFollowUpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#153650]/50 backdrop-blur-xs">
          <div className="bg-[#FFFFFF] border border-[#E5E8ED] w-full max-w-md shadow-2xl rounded-none flex flex-col overflow-hidden">
            <div className="min-h-12 px-4 py-2 border-b border-[#E5E8ED] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
              <span className="text-xs font-bold uppercase text-[#153650] font-mono">
                Schedule Follow-up with {customer.fullName}
              </span>
              <button onClick={() => setShowFollowUpModal(false)} className="text-[#718096] hover:text-[#153650]">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleScheduleFollowUp} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#153650] uppercase mb-1">
                  Follow-up Title / Reason
                </label>
                <input
                  type="text"
                  required
                  value={followUpTitle}
                  onChange={(e) => setFollowUpTitle(e.target.value)}
                  className="w-full p-2 bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#153650] uppercase mb-1">
                  Due Date & Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={followUpDueDate}
                  onChange={(e) => setFollowUpDueDate(e.target.value)}
                  className="w-full p-2 bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#153650] uppercase mb-1">
                  Consultant Notes
                </label>
                <textarea
                  rows={3}
                  value={followUpNotes}
                  onChange={(e) => setFollowUpNotes(e.target.value)}
                  placeholder="Key discussion points, customer preferences, or itinerary highlights to mention..."
                  className="w-full p-2 bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={() => setShowFollowUpModal(false)}
                  className="px-3 py-1.5 bg-[#FFFFFF] border border-[#E5E8ED] text-[#718096] font-semibold text-xs rounded-none"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={followUpSaving}
                  className="px-4 py-1.5 bg-[#24689B] hover:bg-[#153650] text-[#FFFFFF] font-bold text-xs rounded-none disabled:opacity-50"
                >
                  {followUpSaving ? 'Scheduling...' : 'Save Follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IN-DOSSIER ENQUIRY & CUSTOMER INSPECT DETAIL MODAL */}
      {inspectedLead && (() => {
        const d = resolveLeadDisplayDetails(inspectedLead);
        const relatedQuotes = quotations.filter((q: any) => q.leadId === inspectedLead.id);
        const relatedBookings = bookings.filter((b: any) => b.leadId === inspectedLead.id);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#153650]/50 backdrop-blur-xs">
            <div className="bg-[#FFFFFF] border border-[#E5E8ED] w-full max-w-2xl shadow-2xl rounded-none flex flex-col overflow-hidden max-h-[90vh]">
              <div className="min-h-12 px-4 py-2 border-b border-[#E5E8ED] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase text-[#153650] font-mono">
                    Enquiry Detail • {inspectedLead.referenceId}
                  </span>
                  <StatusBadge status={inspectedLead.serviceType} type="service" size="sm" />
                  <StatusBadge status={inspectedLead.stage} type="lead" size="sm" />
                </div>
                <button type="button" onClick={() => setInspectedLead(null)} className="text-[#718096] hover:text-[#153650]">
                  <X size={16} />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
                {/* Customer & Contact Snapshot */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F8FAFC] border border-[#E5E8ED] p-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#718096] block">Canonical Customer</span>
                    <span className="font-bold text-[#153650] text-sm block">{customer.fullName}</span>
                    <span className="text-[11px] font-mono text-[#4B5563] block">{customer.phoneCountryCode || '+91'} {customer.phoneNumber}</span>
                    <span className="text-[11px] text-[#718096] block">{customer.email || 'No email on profile'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#718096] block">Enquiry Contact Snapshot</span>
                    <span className="font-bold text-[#153650] text-sm block">{inspectedLead.contactName || customer.fullName}</span>
                    <span className="text-[11px] font-mono text-[#4B5563] block">{inspectedLead.contactPhone || customer.phoneNumber}</span>
                    <span className="text-[11px] text-[#718096] block">{inspectedLead.contactEmail || customer.email || 'No email on enquiry'}</span>
                  </div>
                </div>

                {/* Route, Dates & Assignment */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border border-[#E5E8ED] p-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#718096] block">Route / Package / Service</span>
                    <span className="font-bold text-[#153650]">{d.routeOrDestination}</span>
                    {(d.origin || d.destination) && (
                      <span className="text-[10px] text-[#718096] block mt-0.5">
                        {[d.origin, d.destination].filter(Boolean).join(' → ')}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#718096] block">Travel Dates</span>
                    <span className="font-mono font-semibold text-[#153650]">{d.formattedDateRange}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#718096] block">Assigned Employee</span>
                    <span className="font-semibold text-[#153650]">{inspectedLead.assignedTo?.fullName || 'Unassigned'}</span>
                  </div>
                </div>

                {/* Structured Passenger Breakdown */}
                <div className="border border-[#E5E8ED] p-3 bg-[#FAFBFD]">
                  <span className="text-[10px] font-bold uppercase text-[#718096] block mb-2">
                    Passenger Breakdown
                  </span>
                  {d.hasPassengerBreakdown ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="bg-white border border-[#E5E8ED] p-2">
                        <span className="text-[10px] text-[#718096] block">Adults</span>
                        <span className="text-sm font-bold text-[#153650] font-mono">{d.adultsCount ?? 0}</span>
                      </div>
                      <div className="bg-white border border-[#E5E8ED] p-2">
                        <span className="text-[10px] text-[#718096] block">Children</span>
                        <span className="text-sm font-bold text-[#153650] font-mono">{d.childrenCount ?? 0}</span>
                      </div>
                      <div className="bg-white border border-[#E5E8ED] p-2">
                        <span className="text-[10px] text-[#718096] block">Infants</span>
                        <span className="text-sm font-bold text-[#153650] font-mono">{d.infantsCount ?? 0}</span>
                      </div>
                      <div className="bg-[#153650] text-white p-2">
                        <span className="text-[10px] text-slate-300 block">Total Travellers</span>
                        <span className="text-sm font-bold font-mono">{d.totalPassengers}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between bg-white border border-[#E5E8ED] p-2.5">
                      <span className="text-[#4B5563]">Total Travellers (category breakdown not collected for this service)</span>
                      <span className="font-bold font-mono text-[#153650]">{d.totalPassengers}</span>
                    </div>
                  )}
                </div>

                {/* Requirements & Preferences */}
                {(d.specialRemarks || d.mealPreference || d.wheelchairAssistance || inspectedLead.description) && (
                  <div className="border border-[#E5E8ED] p-3 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase text-[#718096] block">
                      Requirements &amp; Remarks
                    </span>
                    {(d.mealPreference || d.wheelchairAssistance) && (
                      <div className="flex flex-wrap gap-1.5">
                        {d.mealPreference && (
                          <span className="px-2 py-0.5 bg-[#FEF3C7] text-[#92400E] text-[10px] font-semibold">
                            Meal: {d.mealPreference}
                          </span>
                        )}
                        {d.wheelchairAssistance && (
                          <span className="px-2 py-0.5 bg-[#FEF2F2] text-[#DC2626] text-[10px] font-semibold">
                            Assistance: {d.wheelchairAssistance}
                          </span>
                        )}
                      </div>
                    )}
                    <p className="text-xs text-[#172B45] whitespace-pre-line">
                      {d.specialRemarks || inspectedLead.description}
                    </p>
                  </div>
                )}

                {/* Linked Quotations & Bookings */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="border border-[#E5E8ED] p-3">
                    <span className="text-[10px] font-bold uppercase text-[#718096] block mb-1.5">
                      Related Quotations ({relatedQuotes.length})
                    </span>
                    {relatedQuotes.length > 0 ? (
                      <ul className="space-y-1">
                        {relatedQuotes.map((q: any) => (
                          <li key={q.id} className="flex items-center justify-between text-[11px]">
                            <Link href={`/admin/quotations/${q.id}`} className="font-mono font-bold text-[#24689B] hover:underline">
                              {q.quotationNumber}
                            </Link>
                            <span className="font-mono text-[#153650]">₹{Number(q.totalAmountInr || 0).toLocaleString('en-IN')}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-[11px] text-[#718096]">No quotations linked yet.</span>
                    )}
                  </div>
                  <div className="border border-[#E5E8ED] p-3">
                    <span className="text-[10px] font-bold uppercase text-[#718096] block mb-1.5">
                      Related Bookings ({relatedBookings.length})
                    </span>
                    {relatedBookings.length > 0 ? (
                      <ul className="space-y-1">
                        {relatedBookings.map((b: any) => (
                          <li key={b.id} className="flex items-center justify-between text-[11px]">
                            <Link href={`/admin/bookings/${b.id}`} className="font-mono font-bold text-[#24689B] hover:underline">
                              {b.bookingReference || b.id}
                            </Link>
                            <span className="font-mono text-[#153650]">₹{Number(b.totalAmountInr || b.totalAmount || 0).toLocaleString('en-IN')}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-[11px] text-[#718096]">No bookings linked yet.</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 border-t border-[#E5E8ED] bg-[#F8FAFC] flex items-center justify-between">
                <Link
                  href={`/admin/leads/${inspectedLead.id}`}
                  className="text-xs font-bold text-[#24689B] hover:underline inline-flex items-center gap-1"
                >
                  Open Pipeline View <ExternalLink size={12} />
                </Link>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/admin/quotations/create?customerId=${customer.id}&leadId=${inspectedLead.id}&customerName=${encodeURIComponent(inspectedLead.contactName || customer.fullName)}&customerPhone=${encodeURIComponent(inspectedLead.contactPhone || customer.phoneNumber)}`}
                    className="px-3 py-1.5 bg-[#168653] text-white text-xs font-bold"
                  >
                    + Draft Quote
                  </Link>
                  <button
                    type="button"
                    onClick={() => setInspectedLead(null)}
                    className="px-3 py-1.5 bg-white border border-[#E5E8ED] text-[#153650] text-xs font-bold"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
