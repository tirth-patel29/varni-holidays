'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import {
  getWhatsAppLeadsAction,
  updateWhatsAppLeadStatusAction,
  assignWhatsAppLeadAction,
  convertWhatsAppLeadToCrmLeadAction,
  linkWhatsAppLeadToCustomerAction,
  sendInboxReplyAction,
  addInboxInternalNoteAction,
} from '@/app/actions/crm-unified';
import { searchCrmCustomersAndLeadsAction } from '@/app/actions/quotations';
import { useCrm } from '@/components/crm/CrmContext';
import {
  MessageSquare,
  Search,
  Filter,
  User,
  Phone,
  Mail,
  ExternalLink,
  Plus,
  Send,
  RotateCw,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  UserCheck,
  Check,
  X,
  Shield,
  Layers,
  ChevronRight,
} from 'lucide-react';

export default function WhatsAppLeadsPage() {
  const { currentUser, allUsers, isSuperAdmin, isAdmin } = useCrm();

  const [conversations, setConversations] = useState<any[]>([]);
  const [counts, setCounts] = useState({
    all: 0,
    new: 0,
    open: 0,
    pending: 0,
    converted: 0,
    resolved: 0,
    spam: 0,
    unassigned: 0,
  });
  const [loading, setLoading] = useState(true);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [search, setSearch] = useState('');

  // Conversation interaction
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  // Customer link modal
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [custSearch, setCustSearch] = useState('');
  const [custResults, setCustResults] = useState<any[]>([]);
  const [linking, setLinking] = useState(false);

  // Conversion loading
  const [converting, setConverting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await getWhatsAppLeadsAction({
        status: statusFilter,
        assignedToId: assigneeFilter,
        unassignedOnly,
        search,
      });

      if (res.success && res.data) {
        setConversations(res.data.conversations || []);
        setCounts(res.data.counts || { all: 0, new: 0, open: 0, pending: 0, converted: 0, resolved: 0, spam: 0, unassigned: 0 });

        if (!selectedConvId && res.data.conversations?.length > 0) {
          setSelectedConvId(res.data.conversations[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load WhatsApp leads:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter, assigneeFilter, unassignedOnly]);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Debounce customer search for linking
  useEffect(() => {
    if (!custSearch.trim()) {
      setCustResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await searchCrmCustomersAndLeadsAction(custSearch);
        if (res.success && res.customers) {
          setCustResults(res.customers || []);
        }
      } catch {}
    }, 250);
    return () => clearTimeout(timer);
  }, [custSearch]);

  const activeConv = conversations.find((c) => c.id === selectedConvId) || conversations[0];

  const handleStatusChange = async (convId: string, newStatus: string) => {
    try {
      await updateWhatsAppLeadStatusAction(convId, newStatus as any);
      await loadData();
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const handleAssigneeChange = async (convId: string, targetUserId: string) => {
    try {
      await assignWhatsAppLeadAction(convId, targetUserId === 'UNASSIGNED' ? null : targetUserId);
      await loadData();
    } catch (err) {
      console.error('Failed to assign lead:', err);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !replyText.trim()) return;
    setSendingReply(true);
    try {
      await sendInboxReplyAction(activeConv.id, replyText.trim());
      setReplyText('');
      await loadData();
    } catch (err) {
      console.error('Failed to send reply:', err);
    } finally {
      setSendingReply(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !noteText.trim()) return;
    setAddingNote(true);
    try {
      await addInboxInternalNoteAction(activeConv.id, noteText.trim());
      setNoteText('');
      await loadData();
    } catch (err) {
      console.error('Failed to add note:', err);
    } finally {
      setAddingNote(false);
    }
  };

  const handleConvertToLead = async () => {
    if (!activeConv) return;
    setConverting(true);
    try {
      await convertWhatsAppLeadToCrmLeadAction(activeConv.id);
      await loadData();
    } catch (err) {
      console.error('Failed to convert to lead:', err);
    } finally {
      setConverting(false);
    }
  };

  const handleLinkCustomer = async (customerId: string) => {
    if (!activeConv) return;
    setLinking(true);
    try {
      await linkWhatsAppLeadToCustomerAction(activeConv.id, customerId);
      setShowLinkModal(false);
      setCustSearch('');
      await loadData();
    } catch (err) {
      console.error('Failed to link customer:', err);
    } finally {
      setLinking(false);
    }
  };

  const cleanPhoneForWhatsApp = (phoneStr: string) => {
    const raw = (phoneStr || '').replace(/\D/g, '');
    return raw.length === 10 ? `91${raw}` : raw;
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#F7F8FA] text-[#172B45]">
      <PageHeader
        title="WhatsApp Leads CRM Inbox"
        subtitle="Manage inbound WhatsApp conversations, assign to travel specialists, convert enquiries into CRM leads, and track customer dossiers"
        breadcrumbs={[
          { label: 'Customers & CRM', href: '/admin/customers' },
          { label: 'WP Leads' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={loadData}
              className="p-1.5 bg-white hover:bg-slate-50 border border-[#E5E8ED] text-slate-600 rounded-none transition-colors cursor-pointer"
              title="Refresh Leads"
            >
              <RotateCw size={14} className={loading ? 'animate-spin text-[#168653]' : ''} />
            </button>
          </div>
        }
      />

      <main className="p-4 sm:p-6 flex-1 flex flex-col min-w-0 space-y-4 max-w-7xl mx-auto w-full">
        {/* Metric Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {[
            { id: 'ALL', label: 'All Leads', count: counts.all, color: 'text-slate-800' },
            { id: 'NEW', label: 'New', count: counts.new, color: 'text-emerald-700 font-bold' },
            { id: 'OPEN', label: 'Open', count: counts.open, color: 'text-sky-700' },
            { id: 'PENDING', label: 'Pending', count: counts.pending, color: 'text-amber-700' },
            { id: 'CONVERTED', label: 'Converted', count: counts.converted, color: 'text-purple-700 font-bold' },
            { id: 'RESOLVED', label: 'Resolved', count: counts.resolved, color: 'text-slate-600' },
            { id: 'SPAM', label: 'Spam', count: counts.spam, color: 'text-rose-700' },
            { id: 'UNASSIGNED', label: 'Unassigned', count: counts.unassigned, color: 'text-rose-800 font-bold' },
          ].map((tab) => {
            const isTabActive = tab.id === 'UNASSIGNED' ? unassignedOnly : statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  if (tab.id === 'UNASSIGNED') {
                    setUnassignedOnly(!unassignedOnly);
                  } else {
                    setStatusFilter(tab.id);
                    setUnassignedOnly(false);
                  }
                }}
                className={`p-2.5 text-left border rounded-none transition-all cursor-pointer ${
                  isTabActive
                    ? 'bg-white border-[#168653] shadow-xs ring-1 ring-[#168653]'
                    : 'bg-white border-[#E5E8ED] hover:bg-slate-50'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  {tab.label}
                </span>
                <span className={`text-lg font-mono font-bold mt-0.5 block ${tab.color}`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filter Bar */}
        <div className="bg-white border border-[#E5E8ED] p-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
          <div className="relative flex-1 min-w-[240px]">
            <Search size={13} className="text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search by customer name, phone number, or message text..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none focus:border-[#168653]"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-semibold text-[11px]">Staff Assignee:</span>
            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="h-8 px-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-xs text-slate-700 focus:outline-none"
            >
              <option value="ALL">All Staff</option>
              <option value="UNASSIGNED">Unassigned Only</option>
              {allUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.role})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Main Split View: Conversations List (Left) + Detail & Messages (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-[560px]">
          {/* Left Column: Lead Conversations (5 Cols) */}
          <div className="lg:col-span-5 bg-white border border-[#E5E8ED] shadow-2xs flex flex-col min-h-0">
            <div className="p-3 border-b border-[#E5E8ED] bg-[#F8FAFC] flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#153650] flex items-center gap-1.5">
                <MessageSquare size={13} className="text-[#168653]" />
                <span>WhatsApp Enquiries ({conversations.length})</span>
              </span>
              <span className="text-[10px] text-slate-400">Live Intake</span>
            </div>

            <div className="divide-y divide-[#E5E8ED] overflow-y-auto crm-scrollbar flex-1 max-h-[640px]">
              {loading ? (
                <div className="p-8 text-center text-slate-400 text-xs">Loading WhatsApp leads...</div>
              ) : conversations.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <MessageSquare size={32} className="mx-auto text-slate-300 mb-2" />
                  <p className="font-bold text-slate-600 text-xs">No WhatsApp enquiries found</p>
                  <p className="text-[11px] mt-0.5">Incoming chats will appear here automatically.</p>
                </div>
              ) : (
                conversations.map((conv) => {
                  const isSelected = selectedConvId === conv.id;
                  const isConverted = conv.status === 'CONVERTED';

                  return (
                    <div
                      key={conv.id}
                      onClick={() => setSelectedConvId(conv.id)}
                      className={`p-3.5 transition-colors cursor-pointer border-l-3 ${
                        isSelected
                          ? 'bg-emerald-50/50 border-l-[#168653]'
                          : 'hover:bg-slate-50 border-l-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-bold text-xs text-[#153650] truncate">
                          {conv.senderName || 'WhatsApp Customer'}
                        </div>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded-xs uppercase tracking-wider shrink-0 ${
                            conv.status === 'NEW'
                              ? 'bg-emerald-100 text-emerald-800'
                              : isConverted
                              ? 'bg-purple-100 text-purple-800'
                              : conv.status === 'OPEN'
                              ? 'bg-sky-100 text-sky-800'
                              : conv.status === 'SPAM'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {conv.status}
                        </span>
                      </div>

                      <div className="text-[11px] font-mono text-slate-500 mt-0.5 flex items-center gap-2">
                        <span>{conv.senderIdentity}</span>
                        <span>•</span>
                        <span>
                          {new Date(conv.lastMessageAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2 mt-1.5 font-sans">
                        {conv.lastMessageSnippet || 'No messages'}
                      </p>

                      <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500 pt-1.5 border-t border-slate-100">
                        <span className="flex items-center gap-1">
                          <User size={11} className="text-slate-400" />
                          <span>{conv.assignedTo?.fullName || 'Unassigned'}</span>
                        </span>
                        {conv.lead && (
                          <span className="font-mono text-[#24689B] font-bold">
                            Lead: {conv.lead.referenceId}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Active Conversation & Actions (7 Cols) */}
          <div className="lg:col-span-7 bg-white border border-[#E5E8ED] shadow-2xs flex flex-col min-h-0">
            {activeConv ? (
              <div className="flex flex-col h-full">
                {/* Dossier & Controls Header */}
                <div className="p-4 border-b border-[#E5E8ED] bg-[#F8FAFC] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-bold text-sm text-[#153650]">
                          {activeConv.senderName || 'WhatsApp Customer'}
                        </h2>
                        <span className="text-xs font-mono text-slate-500">
                          ({activeConv.senderIdentity})
                        </span>
                        {activeConv.metadata?.bsuid && (
                          <span
                            className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200"
                            title={`Business-Scoped User ID: ${activeConv.metadata.bsuid}`}
                          >
                            BSUID
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Received on {new Date(activeConv.createdAt).toLocaleString()} • Channel: WhatsApp
                        {activeConv.metadata?.isUsernameUser ? ' (Username / BSUID Identity)' : ''}
                      </p>
                    </div>

                    {/* Quick Channels Action Buttons */}
                    <div className="flex items-center gap-1.5">
                      {!activeConv.metadata?.isUsernameUser && !/[a-zA-Z]/.test(activeConv.senderIdentity || '') && (
                        <>
                          <a
                            href={`https://wa.me/${cleanPhoneForWhatsApp(activeConv.senderIdentity)}?text=Namaste%20${encodeURIComponent(activeConv.senderName || 'Sir/Madam')}%2C%20greetings%20from%20Varni%20Holidays%20Anand%20HQ.`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 bg-[#168653] hover:bg-emerald-700 text-white text-[11px] font-bold rounded-none flex items-center gap-1"
                            title="Open Direct WhatsApp Click-to-Chat"
                          >
                            <MessageSquare size={12} />
                            <span>WhatsApp Web</span>
                          </a>
                          <a
                            href={`tel:${activeConv.senderIdentity}`}
                            className="p-1.5 bg-white border border-[#E5E8ED] text-slate-700 hover:text-[#153650] text-[11px] font-bold rounded-none"
                            title="Call Customer"
                          >
                            <Phone size={13} />
                          </a>
                        </>
                      )}
                      {activeConv.customer?.email && (
                        <a
                          href={`mailto:${activeConv.customer.email}`}
                          className="p-1.5 bg-white border border-[#E5E8ED] text-slate-700 hover:text-[#153650] text-[11px] font-bold rounded-none"
                          title="Email Customer"
                        >
                          <Mail size={13} />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Operational Controls: Status, Assignee, Convert to Lead, Link Customer */}
                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">Status:</span>
                      <select
                        value={activeConv.status}
                        onChange={(e) => handleStatusChange(activeConv.id, e.target.value)}
                        className="h-7 px-2 bg-white border border-[#E5E8ED] text-xs font-semibold rounded-none focus:outline-none"
                      >
                        <option value="NEW">NEW</option>
                        <option value="OPEN">OPEN</option>
                        <option value="PENDING">PENDING</option>
                        <option value="CONVERTED">CONVERTED</option>
                        <option value="RESOLVED">RESOLVED</option>
                        <option value="SPAM">SPAM</option>
                      </select>

                      <span className="text-[11px] text-slate-500 font-semibold ml-2">Assignee:</span>
                      <select
                        value={activeConv.assignedUserId || 'UNASSIGNED'}
                        onChange={(e) => handleAssigneeChange(activeConv.id, e.target.value)}
                        className="h-7 px-2 bg-white border border-[#E5E8ED] text-xs rounded-none focus:outline-none max-w-[150px]"
                      >
                        <option value="UNASSIGNED">Unassigned</option>
                        {allUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.fullName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!activeConv.leadId ? (
                        <button
                          onClick={handleConvertToLead}
                          disabled={converting}
                          className="px-2.5 py-1 bg-[#153650] hover:bg-[#24689B] text-white text-[11px] font-bold rounded-none flex items-center gap-1"
                        >
                          <Layers size={12} />
                          <span>{converting ? 'Converting...' : 'Convert to CRM Lead'}</span>
                        </button>
                      ) : (
                        <Link
                          href={`/admin/leads/${activeConv.leadId}`}
                          className="px-2.5 py-1 bg-purple-100 hover:bg-purple-200 text-purple-900 text-[11px] font-bold rounded-none flex items-center gap-1"
                        >
                          <span>View Lead: {activeConv.lead?.referenceId}</span>
                          <ExternalLink size={11} />
                        </Link>
                      )}

                      {activeConv.customerId ? (
                        <Link
                          href={`/admin/customers/${activeConv.customerId}`}
                          className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 text-[11px] font-bold rounded-none flex items-center gap-1"
                        >
                          <span>Customer Dossier</span>
                          <ExternalLink size={11} />
                        </Link>
                      ) : (
                        <button
                          onClick={() => setShowLinkModal(true)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold rounded-none"
                        >
                          Link Customer
                        </button>
                      )}

                      <Link
                        href={`/admin/quotations/create?${activeConv.customerId ? `customerId=${activeConv.customerId}` : `customerName=${encodeURIComponent(activeConv.senderName)}&customerPhone=${encodeURIComponent(activeConv.senderIdentity)}`}${activeConv.leadId ? `&leadId=${activeConv.leadId}` : ''}`}
                        className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-bold rounded-none flex items-center gap-1"
                      >
                        <FileText size={11} />
                        <span>Create Quote</span>
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Conversation Message Thread */}
                <div className="flex-1 p-4 overflow-y-auto crm-scrollbar space-y-3 bg-[#FAFBFD] max-h-[380px]">
                  <div className="text-center my-2">
                    <span className="text-[10px] text-slate-400 bg-white border border-slate-200 px-2.5 py-0.5 rounded-full uppercase tracking-wider font-mono">
                      End-to-End Logged WhatsApp Conversation
                    </span>
                  </div>

                  {activeConv.messages && activeConv.messages.length > 0 ? (
                    activeConv.messages.map((m: any) => {
                      const isInbound = m.direction === 'INBOUND';
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isInbound ? 'items-start' : 'items-end'}`}
                        >
                          <div
                            className={`max-w-[85%] sm:max-w-[70%] p-3 rounded-none text-xs ${
                              isInbound
                                ? 'bg-white border border-[#E5E8ED] text-slate-800 shadow-2xs'
                                : 'bg-[#153650] text-white shadow-2xs'
                            }`}
                          >
                            <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                            <div
                              className={`text-[9px] mt-1.5 flex items-center gap-1.5 font-mono ${
                                isInbound ? 'text-slate-400' : 'text-white/70'
                              }`}
                            >
                              <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                              {!isInbound && (
                                <span className="uppercase text-[8px] tracking-wider font-bold">
                                  ✓ {m.status || 'SENT'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-center py-10 text-slate-400 text-xs">
                      No message history recorded for this enquiry yet.
                    </div>
                  )}
                </div>

                {/* Reply Composer & Internal Notes Form */}
                <div className="p-3 border-t border-[#E5E8ED] bg-white space-y-2">
                  <form onSubmit={handleSendReply} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder={`Reply to ${activeConv.senderName} (logged to conversation)...`}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      className="flex-1 text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none focus:border-[#168653]"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="px-3.5 py-2 bg-[#168653] hover:bg-emerald-700 text-white text-xs font-bold rounded-none flex items-center gap-1.5"
                    >
                      <Send size={13} />
                      <span>{sendingReply ? 'Sending...' : 'Reply'}</span>
                    </button>
                  </form>

                  <div className="text-[10px] text-slate-400 flex items-center justify-between">
                    <span>Replies are stored in database. Meta WhatsApp Cloud API credentials required for live dispatch.</span>
                    <a
                      href={`https://wa.me/${cleanPhoneForWhatsApp(activeConv.senderIdentity)}?text=${encodeURIComponent(replyText || 'Greetings from Varni Holidays Anand.')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#168653] hover:underline font-bold"
                    >
                      Open in WhatsApp Web →
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-slate-400 text-center">
                <MessageSquare size={36} className="text-slate-300 mb-2" />
                <p className="font-bold text-slate-600 text-xs">No WhatsApp Enquiry Selected</p>
                <p className="text-[11px] mt-0.5">Select a conversation from the left to inspect and respond.</p>
              </div>
            )}
          </div>
        </div>

        {/* Modal: Link to Existing Customer */}
        {showLinkModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white border border-[#E5E8ED] w-full max-w-md shadow-xl">
              <div className="bg-[#153650] text-white p-3.5 flex items-center justify-between">
                <h3 className="font-bold text-xs uppercase tracking-wider">
                  Link WhatsApp Lead to Existing Customer
                </h3>
                <button onClick={() => setShowLinkModal(false)} className="text-white/70 hover:text-white">
                  <X size={15} />
                </button>
              </div>

              <div className="p-4 space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                    Search Customer Database
                  </label>
                  <input
                    type="text"
                    placeholder="Search by full name, phone number, or email..."
                    value={custSearch}
                    onChange={(e) => setCustSearch(e.target.value)}
                    className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none"
                  />
                </div>

                <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto border border-slate-100">
                  {custResults.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => handleLinkCustomer(c.id)}
                      className="p-2.5 hover:bg-slate-50 cursor-pointer flex items-center justify-between"
                    >
                      <div>
                        <div className="font-bold text-[#153650]">{c.fullName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{c.phoneNumber}</div>
                      </div>
                      <button
                        disabled={linking}
                        className="px-2 py-1 bg-[#153650] text-white text-[10px] font-bold rounded-none"
                      >
                        {linking ? 'Linking...' : 'Link'}
                      </button>
                    </div>
                  ))}
                  {custSearch && custResults.length === 0 && (
                    <div className="p-4 text-center text-slate-400 text-xs">No matching customer records found</div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowLinkModal(false)}
                    className="px-3 py-1.5 bg-slate-100 text-slate-700 text-xs font-semibold rounded-none"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
