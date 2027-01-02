'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import {
  getStaffTasksAction,
  createStaffTaskAction,
  updateStaffTaskStatusAction,
  reassignStaffTaskAction,
  getUnifiedLeadsAction,
} from '@/app/actions/crm-unified';
import { searchCrmCustomersAndLeadsAction } from '@/app/actions/quotations';
import { useCrm } from '@/components/crm/CrmContext';
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  RotateCw,
  Plus,
  Search,
  User,
  ArrowRight,
  Filter,
  Check,
  X,
  Phone,
  ExternalLink,
  Tag,
  AlertCircle,
  Briefcase,
  Users,
  ChevronRight,
  MoreVertical,
} from 'lucide-react';

export default function StaffTasksPage() {
  const { currentUser, allUsers, isSuperAdmin, isAdmin } = useCrm();

  const [tasks, setTasks] = useState<any[]>([]);
  const [counts, setCounts] = useState({
    total: 0,
    myTasks: 0,
    assignedByMe: 0,
    today: 0,
    overdue: 0,
    completed: 0,
  });
  const [loading, setLoading] = useState(true);
  const [viewTab, setViewTab] = useState<'MY_TASKS' | 'ASSIGNED_BY_ME' | 'TEAM_TASKS' | 'TODAY' | 'UPCOMING' | 'OVERDUE' | 'COMPLETED'>('MY_TASKS');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');

  // Leads & Customer Search for Create Task
  const [leadsList, setLeadsList] = useState<any[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: '',
    description: '',
    priority: 'MEDIUM',
    dueDate: '',
    assignedToId: '',
    customerId: '',
    customerName: '',
    leadId: '',
  });
  const [custSearch, setCustSearch] = useState('');
  const [custSearchResults, setCustSearchResults] = useState<any[]>([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Status Change Modal
  const [statusItem, setStatusItem] = useState<any | null>(null);
  const [newStatus, setNewStatus] = useState<string>('IN_PROGRESS');
  const [statusNotes, setStatusNotes] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Reassign Modal
  const [reassignItem, setReassignItem] = useState<any | null>(null);
  const [newAssigneeId, setNewAssigneeId] = useState('');
  const [reassignNotes, setReassignNotes] = useState('');
  const [reassigning, setReassigning] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const tRes = await getStaffTasksAction({
        viewTab,
        status: statusFilter,
        priority: priorityFilter,
        assignedToId: assigneeFilter,
      });

      if (tRes.success && tRes.data) {
        setTasks(tRes.data.tasks || []);
        setCounts(tRes.data.counts || { total: 0, myTasks: 0, assignedByMe: 0, today: 0, overdue: 0, completed: 0 });
      }
    } catch (err) {
      console.error('Failed to load tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (showCreateModal && leadsList.length === 0) {
      getUnifiedLeadsAction({ take: 50 } as any)
        .then((lRes) => {
          if (lRes.success && lRes.data) setLeadsList(lRes.data || []);
        })
        .catch(() => {});
    }
  }, [showCreateModal, leadsList.length]);

  useEffect(() => {
    loadData();
  }, [viewTab, statusFilter, priorityFilter, assigneeFilter]);

  // Customer search debounced
  useEffect(() => {
    if (!custSearch.trim()) {
      setCustSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await searchCrmCustomersAndLeadsAction(custSearch);
        if (res.success && res.customers) {
          setCustSearchResults(res.customers || []);
        }
      } catch {}
    }, 250);
    return () => clearTimeout(timer);
  }, [custSearch]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.title.trim()) {
      setCreateError('Please enter a task title');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const res = await createStaffTaskAction({
        title: createForm.title.trim(),
        description: createForm.description.trim() || undefined,
        priority: createForm.priority as any,
        dueDate: createForm.dueDate || undefined,
        assignedToId: createForm.assignedToId || currentUser.id,
        customerId: createForm.customerId || undefined,
        leadId: createForm.leadId || undefined,
      });

      if (res.success) {
        setShowCreateModal(false);
        setCreateForm({
          title: '',
          description: '',
          priority: 'MEDIUM',
          dueDate: '',
          assignedToId: '',
          customerId: '',
          customerName: '',
          leadId: '',
        });
        setCustSearch('');
        await loadData();
      } else {
        setCreateError(res.error || 'Failed to create task');
      }
    } catch (err: any) {
      setCreateError(err.message || 'Error creating task');
    } finally {
      setCreating(false);
    }
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusItem) return;
    setUpdatingStatus(true);
    try {
      await updateStaffTaskStatusAction(statusItem.id, newStatus as any, statusNotes);
      setStatusItem(null);
      setStatusNotes('');
      await loadData();
    } catch (err) {
      console.error('Failed to update task status:', err);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleReassignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignItem || !newAssigneeId) return;
    setReassigning(true);
    try {
      await reassignStaffTaskAction(reassignItem.id, newAssigneeId, reassignNotes);
      setReassignItem(null);
      setNewAssigneeId('');
      setReassignNotes('');
      await loadData();
    } catch (err) {
      console.error('Failed to reassign task:', err);
    } finally {
      setReassigning(false);
    }
  };

  const filteredTasks = tasks.filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const title = (t.title || '').toLowerCase();
    const desc = (t.description || '').toLowerCase();
    const num = (t.taskNumber || '').toLowerCase();
    const cust = (t.customer?.fullName || '').toLowerCase();
    const phone = (t.customer?.phoneNumber || '').toLowerCase();
    const assignee = (t.assignedTo?.fullName || '').toLowerCase();
    return title.includes(q) || desc.includes(q) || num.includes(q) || cust.includes(q) || phone.includes(q) || assignee.includes(q);
  });

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#F7F8FA] text-[#172B45]">
      <PageHeader
        title="Staff Tasks & Operational Assignments"
        subtitle="Operational workflow queue, client follow-up handoffs, enquiry delegations, and staff assignment tracking"
        breadcrumbs={[
          { label: 'Customers & CRM', href: '/admin/customers' },
          { label: 'Staff Tasks' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setCreateForm({
                  title: '',
                  description: '',
                  priority: 'MEDIUM',
                  dueDate: '',
                  assignedToId: currentUser.id,
                  customerId: '',
                  customerName: '',
                  leadId: '',
                });
                setShowCreateModal(true);
              }}
              className="px-3.5 py-1.5 bg-[#153650] hover:bg-[#24689B] text-white text-xs font-bold rounded-none inline-flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Plus size={14} />
              <span>Create Task</span>
            </button>
            <button
              onClick={loadData}
              className="p-1.5 bg-white hover:bg-slate-50 border border-[#E5E8ED] text-slate-600 rounded-none transition-colors cursor-pointer"
              title="Refresh Tasks"
            >
              <RotateCw size={14} className={loading ? 'animate-spin text-[#24689B]' : ''} />
            </button>
          </div>
        }
      />

      <main className="p-4 sm:p-6 lg:p-8 flex-1 flex flex-col min-w-0 space-y-4 max-w-7xl mx-auto w-full">
        {/* Metric / View Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          <button
            onClick={() => setViewTab('MY_TASKS')}
            className={`p-3 text-left border rounded-none transition-all cursor-pointer ${
              viewTab === 'MY_TASKS'
                ? 'bg-white border-[#24689B] shadow-sm ring-1 ring-[#24689B]'
                : 'bg-white border-[#E5E8ED] hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[10px] font-bold uppercase tracking-wider">My Tasks</span>
              <User size={13} className="text-[#24689B]" />
            </div>
            <div className="text-xl font-bold text-[#153650] mt-1 font-headline">{counts.myTasks}</div>
            <span className="text-[10px] text-slate-400">Assigned to you</span>
          </button>

          <button
            onClick={() => setViewTab('TODAY')}
            className={`p-3 text-left border rounded-none transition-all cursor-pointer ${
              viewTab === 'TODAY'
                ? 'bg-white border-[#24689B] shadow-sm ring-1 ring-[#24689B]'
                : 'bg-white border-[#E5E8ED] hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[10px] font-bold uppercase tracking-wider">Today</span>
              <Clock size={13} className="text-sky-600" />
            </div>
            <div className="text-xl font-bold text-sky-800 mt-1 font-headline">{counts.today}</div>
            <span className="text-[10px] text-slate-400">Due today</span>
          </button>

          <button
            onClick={() => setViewTab('OVERDUE')}
            className={`p-3 text-left border rounded-none transition-all cursor-pointer ${
              viewTab === 'OVERDUE'
                ? 'bg-rose-50/50 border-rose-500 shadow-sm ring-1 ring-rose-500'
                : 'bg-white border-[#E5E8ED] hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-rose-700">
              <span className="text-[10px] font-bold uppercase tracking-wider">Overdue</span>
              <AlertTriangle size={13} className="text-rose-600" />
            </div>
            <div className="text-xl font-bold text-rose-700 mt-1 font-headline">{counts.overdue}</div>
            <span className="text-[10px] text-rose-600 font-semibold">Needs attention</span>
          </button>

          <button
            onClick={() => setViewTab('UPCOMING')}
            className={`p-3 text-left border rounded-none transition-all cursor-pointer ${
              viewTab === 'UPCOMING'
                ? 'bg-white border-[#24689B] shadow-sm ring-1 ring-[#24689B]'
                : 'bg-white border-[#E5E8ED] hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[10px] font-bold uppercase tracking-wider">Upcoming</span>
              <Calendar size={13} className="text-slate-600" />
            </div>
            <div className="text-xl font-bold text-[#153650] mt-1 font-headline">{tasks.filter(t => t.dueDate && new Date(t.dueDate) > new Date()).length}</div>
            <span className="text-[10px] text-slate-400">Future scheduled</span>
          </button>

          <button
            onClick={() => setViewTab('ASSIGNED_BY_ME')}
            className={`p-3 text-left border rounded-none transition-all cursor-pointer ${
              viewTab === 'ASSIGNED_BY_ME'
                ? 'bg-white border-[#24689B] shadow-sm ring-1 ring-[#24689B]'
                : 'bg-white border-[#E5E8ED] hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[10px] font-bold uppercase tracking-wider">Delegated</span>
              <Briefcase size={13} className="text-purple-600" />
            </div>
            <div className="text-xl font-bold text-purple-800 mt-1 font-headline">{counts.assignedByMe}</div>
            <span className="text-[10px] text-slate-400">Assigned by me</span>
          </button>

          <button
            onClick={() => setViewTab('TEAM_TASKS')}
            className={`p-3 text-left border rounded-none transition-all cursor-pointer ${
              viewTab === 'TEAM_TASKS'
                ? 'bg-white border-[#24689B] shadow-sm ring-1 ring-[#24689B]'
                : 'bg-white border-[#E5E8ED] hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[10px] font-bold uppercase tracking-wider">All Team</span>
              <Users size={13} className="text-slate-600" />
            </div>
            <div className="text-xl font-bold text-[#153650] mt-1 font-headline">{counts.total}</div>
            <span className="text-[10px] text-slate-400">Team oversight</span>
          </button>

          <button
            onClick={() => setViewTab('COMPLETED')}
            className={`p-3 text-left border rounded-none transition-all cursor-pointer ${
              viewTab === 'COMPLETED'
                ? 'bg-white border-[#24689B] shadow-sm ring-1 ring-[#24689B]'
                : 'bg-white border-[#E5E8ED] hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[10px] font-bold uppercase tracking-wider">Completed</span>
              <CheckCircle2 size={13} className="text-emerald-600" />
            </div>
            <div className="text-xl font-bold text-emerald-700 mt-1 font-headline">{counts.completed}</div>
            <span className="text-[10px] text-slate-400">Finished tasks</span>
          </button>
        </div>

        {/* Filters Bar */}
        <div className="bg-white border border-[#E5E8ED] p-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
          <div className="relative flex-1 min-w-[240px]">
            <Search size={13} className="text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search by task number, title, customer, phone, or staff..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none focus:border-[#24689B]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500 font-semibold text-[11px]">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 px-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-xs text-slate-700 focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="NEW">New</option>
                <option value="ASSIGNED">Assigned</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500 font-semibold text-[11px]">Priority:</span>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="h-8 px-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-xs text-slate-700 focus:outline-none"
              >
                <option value="ALL">All Priorities</option>
                <option value="URGENT">Urgent</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500 font-semibold text-[11px]">Staff:</span>
              <select
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className="h-8 px-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-xs text-slate-700 focus:outline-none max-w-[160px]"
              >
                <option value="ALL">All Staff</option>
                {allUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Tasks Table */}
        <div className="bg-white border border-[#E5E8ED] shadow-2xs overflow-hidden">
          <div className="overflow-x-auto crm-scrollbar">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#153650] text-white border-b border-[#E5E8ED] text-[10px] uppercase font-bold tracking-wider">
                  <th className="p-3 w-28">Task Ref</th>
                  <th className="p-3">Title & Brief</th>
                  <th className="p-3 w-32">Status</th>
                  <th className="p-3 w-36">Due Date & Time</th>
                  <th className="p-3">Related Customer / Lead</th>
                  <th className="p-3 w-36">Assignee</th>
                  <th className="p-3 w-28 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E8ED]">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      Loading staff tasks...
                    </td>
                  </tr>
                ) : filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-12 text-center text-slate-400">
                      <CheckCircle2 size={32} className="mx-auto text-slate-300 mb-2" />
                      <p className="font-bold text-slate-600">No tasks in this view</p>
                      <p className="text-[11px] mt-0.5">Create a task or change filters to inspect team activity.</p>
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => {
                    const isDone = task.status === 'COMPLETED';
                    const isCancelled = task.status === 'CANCELLED';
                    const isOverdue =
                      !isDone &&
                      !isCancelled &&
                      task.dueDate &&
                      new Date(task.dueDate).getTime() < new Date().setHours(0, 0, 0, 0);

                    return (
                      <tr
                        key={task.id}
                        className={`hover:bg-slate-50/70 transition-colors ${isOverdue ? 'bg-rose-50/20' : ''}`}
                      >
                        <td className="p-3 font-mono font-bold text-[#153650]">
                          <span className="text-[10px] text-[#24689B]">{task.taskNumber}</span>
                          <span
                            className={`block text-[9px] font-bold px-1.5 py-0.5 rounded-xs uppercase tracking-wider w-fit mt-1 ${
                              task.priority === 'URGENT'
                                ? 'bg-rose-100 text-rose-800'
                                : task.priority === 'HIGH'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {task.priority}
                          </span>
                        </td>

                        <td className="p-3 max-w-sm">
                          <div className="font-bold text-[#153650] text-xs">{task.title}</div>
                          {task.description && (
                            <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">{task.description}</p>
                          )}
                          <span className="text-[10px] text-slate-400 block mt-1">
                            Created by {task.createdBy?.fullName || 'Staff'} on {new Date(task.createdAt).toLocaleDateString()}
                          </span>
                        </td>

                        <td className="p-3">
                          <span
                            className={`text-[9px] font-bold px-2 py-0.5 uppercase tracking-wider inline-block ${
                              isDone
                                ? 'bg-emerald-100 text-emerald-800'
                                : isCancelled
                                ? 'bg-slate-200 text-slate-700'
                                : task.status === 'IN_PROGRESS'
                                ? 'bg-sky-100 text-sky-800'
                                : task.status === 'ON_HOLD'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {task.status.replace('_', ' ')}
                          </span>
                        </td>

                        <td className="p-3">
                          {task.dueDate ? (
                            <div>
                              <div className={`font-bold ${isOverdue ? 'text-rose-700' : 'text-[#153650]'}`}>
                                {new Date(task.dueDate).toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </div>
                              <div className="text-[10px] text-slate-500 font-mono">
                                {new Date(task.dueDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} IST
                              </div>
                              {isOverdue && (
                                <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wide block mt-0.5">
                                  Overdue
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">No due date</span>
                          )}
                        </td>

                        <td className="p-3">
                          {task.customer ? (
                            <div>
                              <Link
                                href={`/admin/customers/${task.customer.id}`}
                                className="font-bold text-[#153650] hover:text-[#24689B] hover:underline"
                              >
                                {task.customer.fullName}
                              </Link>
                              <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                {task.customer.phoneNumber}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Internal Task</span>
                          )}

                          {task.lead && (
                            <Link
                              href={`/admin/leads/${task.lead.id}`}
                              className="text-[10px] font-bold text-[#24689B] hover:underline block mt-1"
                            >
                              Lead: {task.lead.referenceId} ({task.lead.stage})
                            </Link>
                          )}
                        </td>

                        <td className="p-3">
                          <div className="font-bold text-[#153650]">
                            {task.assignedTo?.fullName || 'Unassigned'}
                          </div>
                          <div className="text-[10px] text-slate-500">{task.assignedTo?.email}</div>
                        </td>

                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setStatusItem(task);
                                setNewStatus(task.status === 'NEW' ? 'IN_PROGRESS' : task.status);
                              }}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold rounded-none"
                              title="Update Status"
                            >
                              Status
                            </button>
                            <button
                              onClick={() => {
                                setReassignItem(task);
                                setNewAssigneeId(task.assignedToId || '');
                              }}
                              className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 text-[10px] font-bold rounded-none"
                              title="Reassign Task"
                            >
                              Assign
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal 1: Create Task */}
        {showCreateModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white border border-[#E5E8ED] w-full max-w-lg shadow-xl animate-in fade-in zoom-in-95 duration-100">
              <div className="bg-[#153650] text-white p-3.5 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Plus size={14} className="text-[#E9B95E]" />
                  <span>Create Operational Staff Task</span>
                </h3>
                <button onClick={() => setShowCreateModal(false)} className="text-white/70 hover:text-white">
                  <X size={15} />
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="p-4 space-y-3.5 text-xs">
                {createError && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                    {createError}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                    Task Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Call client regarding Dubai visa passport collection"
                    value={createForm.title}
                    onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                    className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                    Description & Instructions
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Provide specific notes, requirements, or deliverables for staff..."
                    value={createForm.description}
                    onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                    className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                      Priority Level
                    </label>
                    <select
                      value={createForm.priority}
                      onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                      className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="URGENT">Urgent</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                      Due Date & Time
                    </label>
                    <input
                      type="datetime-local"
                      value={createForm.dueDate}
                      onChange={(e) => setCreateForm({ ...createForm, dueDate: e.target.value })}
                      className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                    Assign To Active Staff Member
                  </label>
                  <select
                    value={createForm.assignedToId}
                    onChange={(e) => setCreateForm({ ...createForm, assignedToId: e.target.value })}
                    className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {allUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.role}) — {u.email}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                    Link Customer (Optional)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Type customer name or phone to link..."
                      value={createForm.customerName || custSearch}
                      onChange={(e) => {
                        setCustSearch(e.target.value);
                        setCreateForm({ ...createForm, customerId: '', customerName: '' });
                      }}
                      className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none"
                    />
                    {custSearchResults.length > 0 && !createForm.customerId && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-[#E5E8ED] shadow-lg max-h-36 overflow-y-auto z-10">
                        {custSearchResults.map((c) => (
                          <div
                            key={c.id}
                            onClick={() => {
                              setCreateForm({ ...createForm, customerId: c.id, customerName: c.fullName });
                              setCustSearchResults([]);
                            }}
                            className="p-2 hover:bg-slate-50 cursor-pointer border-b border-slate-100 flex items-center justify-between"
                          >
                            <span className="font-bold text-[#153650]">{c.fullName}</span>
                            <span className="text-[10px] text-slate-500 font-mono">{c.phoneNumber}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {createForm.customerId && (
                    <div className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                      <Check size={12} />
                      <span>Linked: {createForm.customerName}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                    Link Lead (Optional)
                  </label>
                  <select
                    value={createForm.leadId}
                    onChange={(e) => setCreateForm({ ...createForm, leadId: e.target.value })}
                    className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none"
                  >
                    <option value="">No Lead Link</option>
                    {leadsList.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.referenceId} — {l.title} ({l.customer?.fullName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-2 border-t border-[#E5E8ED] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-none"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="px-4 py-1.5 bg-[#153650] hover:bg-[#24689B] text-white text-xs font-bold rounded-none"
                  >
                    {creating ? 'Saving Task...' : 'Create Task'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal 2: Status Update Modal */}
        {statusItem && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white border border-[#E5E8ED] w-full max-w-md shadow-xl">
              <div className="bg-[#153650] text-white p-3.5 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-xs uppercase tracking-wider">
                  Update Task Status: {statusItem.taskNumber}
                </h3>
                <button onClick={() => setStatusItem(null)} className="text-white/70 hover:text-white">
                  <X size={15} />
                </button>
              </div>

              <form onSubmit={handleStatusSubmit} className="p-4 space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                    Select New Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none"
                  >
                    <option value="NEW">New</option>
                    <option value="ASSIGNED">Assigned</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="ON_HOLD">On Hold</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                    Notes / Update Details
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Enter work summary or reason..."
                    value={statusNotes}
                    onChange={(e) => setStatusNotes(e.target.value)}
                    className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none"
                  />
                </div>

                <div className="pt-2 border-t border-[#E5E8ED] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setStatusItem(null)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-none"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updatingStatus}
                    className="px-4 py-1.5 bg-[#153650] hover:bg-[#24689B] text-white text-xs font-bold rounded-none"
                  >
                    {updatingStatus ? 'Updating...' : 'Save Status'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal 3: Reassign Task Modal */}
        {reassignItem && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white border border-[#E5E8ED] w-full max-w-md shadow-xl">
              <div className="bg-[#153650] text-white p-3.5 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-xs uppercase tracking-wider">
                  Reassign Task: {reassignItem.taskNumber}
                </h3>
                <button onClick={() => setReassignItem(null)} className="text-white/70 hover:text-white">
                  <X size={15} />
                </button>
              </div>

              <form onSubmit={handleReassignSubmit} className="p-4 space-y-3 text-xs">
                <div>
                  <span className="text-[11px] text-slate-500 block">Currently Assigned To:</span>
                  <span className="font-bold text-[#153650] text-xs">
                    {reassignItem.assignedTo?.fullName || 'Unassigned'}
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                    Select New Active Assignee *
                  </label>
                  <select
                    required
                    value={newAssigneeId}
                    onChange={(e) => setNewAssigneeId(e.target.value)}
                    className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none"
                  >
                    <option value="">Select Employee...</option>
                    {allUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.role}) — {u.email}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#153650] mb-1">
                    Handoff Notes
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Enter instructions for the new assignee..."
                    value={reassignNotes}
                    onChange={(e) => setReassignNotes(e.target.value)}
                    className="w-full text-xs p-2 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none"
                  />
                </div>

                <div className="pt-2 border-t border-[#E5E8ED] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReassignItem(null)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-none"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={reassigning || !newAssigneeId}
                    className="px-4 py-1.5 bg-[#153650] hover:bg-[#24689B] text-white text-xs font-bold rounded-none"
                  >
                    {reassigning ? 'Reassigning...' : 'Confirm Reassignment'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
