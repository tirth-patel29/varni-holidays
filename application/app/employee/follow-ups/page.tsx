'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import CrmHeader from '@/components/crm/CrmHeader';
import {
  getFollowUpsDashboardAction,
  completeFollowUpAction,
  rescheduleFollowUpAction,
  cancelFollowUpAction,
  createFollowUpAction,
} from '@/app/actions/crm-unified';
import { useCrm } from '@/components/crm/CrmContext';
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  User,
  Filter,
  Check,
  Plus,
  XCircle,
} from 'lucide-react';

export default function FollowUpsPage() {
  const { currentUser } = useCrm();
  const [followUps, setFollowUps] = useState<any[]>([]);
  const [overdueCount, setOverdueCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'ALL'>('PENDING');
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const loadData = async () => {
    if (!currentUser?.id) return;
    setLoading(true);
    try {
      const res = await getFollowUpsDashboardAction({ userId: currentUser.id });
      if (res.success && res.data) {
        setOverdueCount(res.data.overdue.length);
        const combined = [
          ...res.data.overdue,
          ...res.data.today,
          ...res.data.upcoming,
          ...res.data.completed,
          ...(res.data.cancelled || []),
        ].map((f: any) => ({
          ...f,
          scheduledAt: f.dueDate,
          note: f.notes || f.title,
          leadRef: f.lead?.referenceId || '',
          userName: f.assignedTo?.fullName || currentUser.fullName,
          customerName: f.customer?.fullName || f.lead?.customer?.fullName || 'Client',
          customerPhone: f.customer?.phoneNumber || f.lead?.customer?.phoneNumber || '',
          leadReference: f.lead?.referenceId || '',
        }));

        const filtered = statusFilter === 'PENDING'
          ? combined.filter((f) => f.status === 'PENDING' || f.status === 'MISSED')
          : combined;

        setFollowUps(filtered);
      }
    } catch (err) {
      console.error('Failed to load employee follow-ups:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser?.id) {
      loadData();
    }
  }, [statusFilter, currentUser?.id]);

  const handleComplete = async (id: string) => {
    await completeFollowUpAction(id);
    await loadData();
  };

  const handleReschedule = async (id: string) => {
    const nextDate = window.prompt('Enter new follow-up date (YYYY-MM-DD):', new Date(Date.now() + 86400000).toISOString().split('T')[0]);
    if (!nextDate) return;
    await rescheduleFollowUpAction(id, nextDate, 'Rescheduled by employee');
    await loadData();
  };

  const handleCancel = async (id: string) => {
    const reason = window.prompt('Reason for cancelling this follow-up:');
    if (!reason) return;
    await cancelFollowUpAction(id, reason);
    await loadData();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDueDate) return;
    await createFollowUpAction({
      dueDate: newDueDate,
      title: newTitle.trim(),
      notes: newNotes.trim() || undefined,
      assignedUserId: currentUser.id,
    });
    setNewTitle('');
    setNewDueDate('');
    setNewNotes('');
    setShowCreate(false);
    await loadData();
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#101113] text-[#F4F4F2]">
      <CrmHeader
        title="Follow-Up Schedule & Reminders"
        subtitle="Ensure zero lead leakage with scheduled phone consultations and customer check-ins."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCreate((v) => !v)}
              className="px-3 py-1.5 rounded-md bg-[#E9B95E] text-[#0B0D0F] text-xs font-semibold flex items-center gap-1"
            >
              <Plus size={13} />
              <span>New Follow-up</span>
            </button>
            <button
              onClick={() => setStatusFilter(statusFilter === 'PENDING' ? 'ALL' : 'PENDING')}
              className={`px-3 py-1.5 rounded-md border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                statusFilter === 'PENDING'
                  ? 'bg-[#E9B95E] text-[#0B0D0F] border-[#E9B95E]'
                  : 'bg-[#17191D] text-[#969CA5] border-[#2A2E34] hover:text-[#F4F4F2]'
              }`}
            >
              <Filter size={13} />
              <span>{statusFilter === 'PENDING' ? 'Pending Only' : 'All Follow-ups'}</span>
            </button>
            <button
              onClick={loadData}
              disabled={loading}
              className="p-1.5 rounded-md bg-[#17191D] hover:bg-[#1D2025] text-[#969CA5] hover:text-[#F4F4F2] border border-[#2A2E34] text-xs transition-colors"
              title="Refresh"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-[#E9B95E]' : ''} />
            </button>
          </div>
        }
      />

      <main className="p-4 sm:p-6 flex-1 flex flex-col min-w-0 space-y-4">
        {showCreate && (
          <form onSubmit={handleCreate} className="bg-[#17191D] rounded-lg p-4 border border-[#2A2E34] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-[10px] uppercase text-[#969CA5] mb-1">Follow-up Title *</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Call client for passport copy"
                className="w-full h-9 px-2.5 rounded bg-[#101113] border border-[#2A2E34] text-xs text-[#F4F4F2]"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-[#969CA5] mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="w-full h-9 px-2.5 rounded bg-[#101113] border border-[#2A2E34] text-xs text-[#F4F4F2]"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-[#969CA5] mb-1">Notes</label>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Optional notes"
                className="w-full h-9 px-2.5 rounded bg-[#101113] border border-[#2A2E34] text-xs text-[#F4F4F2]"
              />
            </div>
            <button type="submit" className="h-9 px-4 rounded bg-[#E9B95E] text-[#0B0D0F] text-xs font-semibold">
              Save Follow-up
            </button>
          </form>
        )}
        {/* Status Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-[#17191D] rounded-lg p-3.5 border border-[#2A2E34] flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#666E79] font-medium block">
                Total Listed
              </span>
              <span className="text-xl font-mono font-bold text-[#F4F4F2]">{followUps.length}</span>
            </div>
            <Calendar size={18} className="text-[#969CA5]" />
          </div>

          <div className="bg-[#17191D] rounded-lg p-3.5 border border-[#2A2E34] flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#666E79] font-medium block">
                Pending Actions
              </span>
              <span className="text-xl font-mono font-bold text-[#E9B95E]">
                {followUps.filter((f) => f.status === 'PENDING').length}
              </span>
            </div>
            <Clock size={18} className="text-[#E9B95E]" />
          </div>

          <div
            className={`rounded-lg p-3.5 border flex items-center justify-between ${
              overdueCount > 0
                ? 'bg-[#DF7373]/10 border-[#DF7373]/30 text-[#DF7373]'
                : 'bg-[#17191D] border-[#2A2E34] text-[#55B98A]'
            }`}
          >
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#666E79] font-medium block">
                Overdue Reminders
              </span>
              <span className="text-xl font-mono font-bold">{overdueCount}</span>
            </div>
            <AlertTriangle size={18} />
          </div>
        </div>

        {/* Reminders List */}
        <div className="bg-[#17191D] rounded-lg border border-[#2A2E34] overflow-hidden flex-1 flex flex-col">
          <div className="p-3.5 border-b border-[#2A2E34] bg-[#1D2025] flex items-center justify-between">
            <h3 className="font-medium text-xs text-[#F4F4F2] flex items-center gap-2">
              <Calendar size={14} className="text-[#E9B95E]" />
              Scheduled Consultations & Reminders
            </h3>
            <span className="text-[10px] font-mono text-[#969CA5] px-2 py-0.5 rounded bg-[#101113] border border-[#2A2E34]">
              {followUps.length} records
            </span>
          </div>

          <div className="p-3 sm:p-4 overflow-y-auto crm-scrollbar flex-1 space-y-2.5">
            {loading ? (
              <div className="py-16 text-center text-[#666E79] flex flex-col items-center gap-2">
                <RefreshCw size={20} className="animate-spin text-[#E9B95E]" />
                <span className="text-xs">Loading follow-up schedule...</span>
              </div>
            ) : followUps.length === 0 ? (
              <div className="py-16 text-center text-[#666E79] flex flex-col items-center gap-2">
                <CheckCircle2 size={24} className="text-[#55B98A]" />
                <span className="text-xs font-medium text-[#F4F4F2]">All follow-ups completed</span>
                <span className="text-[11px] text-[#666E79]">Zero lead leakage. Good work!</span>
              </div>
            ) : (
              followUps.map((f) => {
                const isOverdue =
                  new Date(f.scheduledAt).getTime() < Date.now() && f.status === 'PENDING';

                return (
                  <div
                    key={f.id}
                    className={`p-3.5 rounded-lg border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isOverdue
                        ? 'bg-[#DF7373]/5 border-[#DF7373]/30'
                        : f.status === 'COMPLETED'
                        ? 'bg-[#101113]/60 border-[#2A2E34]/50 opacity-60'
                        : 'bg-[#1D2025] border-[#2A2E34] hover:border-[#383E47]'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[9px] font-medium px-1.5 py-0.5 rounded uppercase tracking-wide ${
                            isOverdue
                              ? 'bg-[#DF7373]/15 text-[#DF7373] border border-[#DF7373]/30'
                              : f.status === 'COMPLETED'
                              ? 'bg-[#2A2E34] text-[#969CA5]'
                              : 'bg-[#E9B95E]/15 text-[#E9B95E] border border-[#E9B95E]/30'
                          }`}
                        >
                          {isOverdue ? 'Overdue' : f.status}
                        </span>

                        <span className="font-mono text-xs text-[#E9B95E] font-medium">
                          {f.leadRef}
                        </span>
                        <span className="text-[#666E79]">•</span>
                        <span className="text-xs font-medium text-[#F4F4F2] truncate">
                          {f.customerName}
                        </span>
                      </div>

                      <p className="text-xs text-[#969CA5] leading-relaxed">
                        {f.note}
                      </p>

                      <div className="flex items-center gap-3 text-[11px] text-[#666E79] flex-wrap">
                        <span className="flex items-center gap-1.5">
                          <Clock size={12} className={isOverdue ? 'text-[#DF7373]' : 'text-[#E9B95E]'} />
                          <span className={isOverdue ? 'text-[#DF7373] font-medium' : 'text-[#969CA5]'}>
                            {new Date(f.scheduledAt).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </span>
                        <span className="flex items-center gap-1 text-[#666E79]">
                          <User size={12} />
                          Assigned: {f.userName || 'Unassigned'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {(f.status === 'PENDING' || f.status === 'MISSED') && (
                        <>
                          <button
                            onClick={() => handleComplete(f.id)}
                            className="px-2.5 py-1.5 rounded-md bg-[#55B98A]/15 text-[#55B98A] hover:bg-[#55B98A] hover:text-[#0B0D0F] border border-[#55B98A]/30 text-xs font-medium transition-colors inline-flex items-center gap-1"
                          >
                            <Check size={13} />
                            <span>Mark Done</span>
                          </button>
                          <button
                            onClick={() => handleReschedule(f.id)}
                            className="px-2.5 py-1.5 rounded-md bg-[#101113] hover:bg-[#1D2025] text-[#E9B95E] border border-[#2A2E34] text-xs font-medium transition-colors inline-flex items-center gap-1"
                          >
                            <Calendar size={12} />
                            <span>Reschedule</span>
                          </button>
                          <button
                            onClick={() => handleCancel(f.id)}
                            className="px-2.5 py-1.5 rounded-md bg-[#101113] hover:bg-[#DF7373]/10 text-[#DF7373] border border-[#2A2E34] text-xs font-medium transition-colors inline-flex items-center gap-1"
                          >
                            <XCircle size={12} />
                            <span>Cancel</span>
                          </button>
                        </>
                      )}

                      {f.leadId && (
                        <Link
                          href={`/employee/leads/${f.leadId}`}
                          className="px-2.5 py-1.5 rounded-md bg-[#101113] hover:bg-[#1D2025] text-[#969CA5] hover:text-[#F4F4F2] border border-[#2A2E34] text-xs font-medium transition-colors inline-flex items-center gap-1"
                        >
                          <span>Open Lead</span>
                          <ArrowRight size={13} />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
