'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import CrmHeader from '@/components/crm/CrmHeader';
import { getStaffTasksAction, updateStaffTaskStatusAction } from '@/app/actions/crm-unified';
import { useCrm } from '@/components/crm/CrmContext';
import { CheckCircle2, Clock, RefreshCw, ArrowRight, AlertTriangle } from 'lucide-react';

export default function EmployeeTasksPage() {
  const { currentUser } = useCrm();
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'>('ALL');

  const loadTasks = async () => {
    if (!currentUser?.id) return;
    setLoading(true);
    try {
      const res = await getStaffTasksAction({
        assignedToId: currentUser.id,
        status: statusFilter,
      });
      if (res.success && Array.isArray(res.data)) {
        setTasks(res.data);
      }
    } catch (err) {
      console.error('Failed to load employee staff tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser?.id) loadTasks();
  }, [currentUser?.id, statusFilter]);

  const handleStatusUpdate = async (taskId: string, status: 'IN_PROGRESS' | 'COMPLETED') => {
    await updateStaffTaskStatusAction(taskId, status);
    await loadTasks();
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#101113] text-[#F4F4F2]">
      <CrmHeader
        title="My Assigned Staff Tasks"
        subtitle="Internal operational tasks assigned to you across leads, bookings, and customers."
        actions={
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="py-1.5 px-2.5 rounded-md border border-[#2A2E34] bg-[#17191D] text-xs text-[#F4F4F2]"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
            </select>
            <button
              onClick={loadTasks}
              className="p-1.5 rounded-md bg-[#17191D] border border-[#2A2E34] text-[#969CA5] hover:text-[#F4F4F2]"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-[#E9B95E]' : ''} />
            </button>
          </div>
        }
      />

      <main className="p-6 flex-1 space-y-4">
        <div className="bg-[#17191D] border border-[#2A2E34] rounded-lg divide-y divide-[#2A2E34]">
          {loading ? (
            <div className="py-12 text-center text-xs text-[#969CA5]">Loading assigned tasks...</div>
          ) : tasks.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#969CA5] flex flex-col items-center gap-2">
              <CheckCircle2 size={22} className="text-[#55B98A]" />
              <span>No staff tasks found in this view.</span>
            </div>
          ) : (
            tasks.map((t) => {
              const isOverdue =
                t.dueDate &&
                new Date(t.dueDate).getTime() < Date.now() &&
                t.status !== 'COMPLETED' &&
                t.status !== 'CANCELLED';
              return (
                <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#101113] border border-[#2A2E34] text-[#E9B95E]">
                        {t.status}
                      </span>
                      <span className="text-xs font-semibold text-[#F4F4F2]">{t.title}</span>
                      {isOverdue && (
                        <span className="text-[10px] text-[#DF7373] inline-flex items-center gap-1">
                          <AlertTriangle size={11} /> Overdue
                        </span>
                      )}
                    </div>
                    {t.description && <p className="text-xs text-[#969CA5]">{t.description}</p>}
                    <div className="text-[11px] text-[#666E79] flex items-center gap-3">
                      {t.dueDate && (
                        <span className="inline-flex items-center gap-1">
                          <Clock size={11} /> Due: {new Date(t.dueDate).toLocaleString('en-IN')}
                        </span>
                      )}
                      {t.customer?.fullName && <span>Client: {t.customer.fullName}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {t.status === 'PENDING' && (
                      <button
                        onClick={() => handleStatusUpdate(t.id, 'IN_PROGRESS')}
                        className="px-2.5 py-1.5 rounded bg-[#E9B95E]/15 text-[#E9B95E] border border-[#E9B95E]/30 text-xs font-medium"
                      >
                        Start
                      </button>
                    )}
                    {(t.status === 'PENDING' || t.status === 'IN_PROGRESS') && (
                      <button
                        onClick={() => handleStatusUpdate(t.id, 'COMPLETED')}
                        className="px-2.5 py-1.5 rounded bg-[#55B98A]/15 text-[#55B98A] border border-[#55B98A]/30 text-xs font-medium"
                      >
                        Complete
                      </button>
                    )}
                    {t.leadId && (
                      <Link
                        href={`/employee/leads/${t.leadId}`}
                        className="px-2.5 py-1.5 rounded bg-[#101113] border border-[#2A2E34] text-xs text-[#969CA5] hover:text-[#F4F4F2] inline-flex items-center gap-1"
                      >
                        Lead <ArrowRight size={12} />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
}
