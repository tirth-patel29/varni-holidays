'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useCrm } from '@/components/crm/CrmContext';
import { getUnifiedInquiriesAction, assignLeadAction, softDeleteEnquiryAction } from '@/app/actions/crm-unified';
import { resolveLeadDisplayDetails } from '@/lib/crm/lead-display';
import {
  Search,
  RefreshCw,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  AlertCircle,
  Loader2,
  Users,
  Calendar,
  MapPin,
} from 'lucide-react';

import {
  formatSourceLabel,
  formatServiceLabel,
  formatStageLabel,
  formatDateIn,
} from '@/lib/crm/lead-labels';
import { formatClassificationBadge } from '@/lib/packages/classification';

export interface UnifiedInquiriesData {
  items: any[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface UnifiedInquiriesViewProps {
  title: string;
  subtitle: string;
  defaultSource?: string;
  initialData?: UnifiedInquiriesData | null;
}

const STAGE_STYLES: Record<string, string> = {
  NEW: 'bg-sky-50 text-sky-800 border-sky-200',
  REQUESTS: 'bg-sky-50 text-sky-800 border-sky-200',
  CONTACTED: 'bg-slate-100 text-slate-800 border-slate-200',
  QUOTED: 'bg-[#FEF6E6] text-[#8F6111] border-[#E9B95E]',
  NEGOTIATION: 'bg-[#EBF3F9] text-[#153650] border-[#B6CFE4]',
  WON: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  CONVERTED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  LOST: 'bg-rose-50 text-rose-700 border-rose-200',
  CLOSED: 'bg-slate-100 text-slate-600 border-slate-200',
};

function resolveRouteOrDestination(item: any): string {
  if (item.serviceType === 'FLIGHT') {
    const resolved = resolveLeadDisplayDetails(item);
    if (resolved.routeOrDestination) return resolved.routeOrDestination;
  }
  if (item.origin && item.destination && item.origin !== item.destination) {
    return `${item.origin} → ${item.destination}`;
  }
  if (item.destination) return item.destination;
  if (item.packageDetail?.package?.title) return item.packageDetail.package.title;
  if (item.visaDetail?.destinationCountry) return item.visaDetail.destinationCountry;
  if (item.customHolidayDetail?.destinations?.length) return item.customHolidayDetail.destinations.join(', ');
  if (item.insuranceDetail?.destinationCountry) return item.insuranceDetail.destinationCountry;
  return item.title || '—';
}

function resolveTravelDate(item: any): string {
  const raw =
    item.travelStartDate ||
    item.flightDetail?.segments?.[0]?.departureDate ||
    item.packageDetail?.preferredTravelDate ||
    item.visaDetail?.plannedTravelDate ||
    item.customHolidayDetail?.departureDate ||
    item.insuranceDetail?.travelDate;
  if (!raw) return 'Flexible';
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? 'Flexible' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDate(raw: string | Date): string {
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function UnifiedInquiriesView({
  title,
  subtitle,
  defaultSource = 'ALL',
  initialData = null,
}: UnifiedInquiriesViewProps) {
  const { currentUser, allUsers, staffLoading, staffError, refreshStaff } = useCrm();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [source, setSource] = useState(defaultSource);
  const [serviceType, setServiceType] = useState('ALL');
  const [stage, setStage] = useState('ALL');
  const [assignedUserId, setAssignedUserId] = useState('ALL');
  const [baliPackageNumber, setBaliPackageNumber] = useState('ALL');
  const [destinationFilter, setDestinationFilter] = useState('ALL');
  const [bookingTypeFilter, setBookingTypeFilter] = useState('ALL');
  const [customerCategoryFilter, setCustomerCategoryFilter] = useState('ALL');
  const [currencyFilter, setCurrencyFilter] = useState('ALL');
  const [departureDate, setDepartureDate] = useState('');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'createdAt' | 'travelStartDate' | 'stage'>('updatedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [items, setItems] = useState<any[]>(initialData?.items ?? []);
  const [total, setTotal] = useState(initialData?.total ?? 0);
  const [totalPages, setTotalPages] = useState(initialData?.totalPages ?? 1);
  const [loading, setLoading] = useState(!initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialQuerySignature = initialData
    ? `1|20||${defaultSource}|ALL|ALL|ALL|ALL||updatedAt|desc`
    : null;
  const lastLoadedSignatureRef = useRef<string | null>(initialQuerySignature);

  const handleSearchChange = (val: string) => {
    setSearchInput(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(1);
      setSearch(val);
    }, 300);
  };

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const fetchInquiries = useCallback(
    async (isManualRefresh = false) => {
      const signature = `${page}|${pageSize}|${search}|${source}|${serviceType}|${stage}|${assignedUserId}|${baliPackageNumber}|${destinationFilter}|${bookingTypeFilter}|${customerCategoryFilter}|${currencyFilter}|${departureDate}|${sortBy}|${sortDir}`;
      if (!isManualRefresh && lastLoadedSignatureRef.current === signature) {
        setLoading(false);
        return;
      }

      if (isManualRefresh || items.length > 0) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError(null);
      try {
        const res = await getUnifiedInquiriesAction({
          page,
          pageSize,
          search,
          source,
          serviceType,
          stage,
          assignedUserId,
          baliPackageNumber,
          destinationFilter,
          bookingTypeFilter,
          customerCategoryFilter,
          currencyFilter,
          departureDate: departureDate || undefined,
          sortBy,
          sortDir,
        });
        if (res.success && res.data) {
          lastLoadedSignatureRef.current = signature;
          setItems(res.data.items);
          setTotal(res.data.total);
          setTotalPages(res.data.totalPages);
        } else {
          setError(res.error || 'Failed to load inquiries.');
        }
      } catch (err: any) {
        setError(err?.message || 'Unexpected error loading inquiries.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [page, pageSize, search, source, serviceType, stage, assignedUserId, baliPackageNumber, destinationFilter, bookingTypeFilter, customerCategoryFilter, currencyFilter, departureDate, sortBy, sortDir]
  );

  useEffect(() => {
    fetchInquiries(false);
  }, [fetchInquiries]);

  const handleAssign = async (leadId: string, newAssigneeId: string) => {
    setAssigningId(leadId);
    setError(null);
    const targetId = newAssigneeId === 'UNASSIGNED' ? null : newAssigneeId;
    try {
      const res = await assignLeadAction(leadId, targetId);
      if (!res.success) {
        setError(res.error || 'Failed to assign staff member.');
        return;
      }
      const matchedUser = allUsers.find((u) => u.id === targetId) || null;
      setItems((prev) =>
        prev.map((row) =>
          row.id === leadId
            ? {
                ...row,
                assignedUserId: targetId,
                assignedTo: matchedUser
                  ? { id: matchedUser.id, fullName: matchedUser.fullName, email: matchedUser.email }
                  : null,
              }
            : row
        )
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to assign inquiry.');
    } finally {
      setAssigningId(null);
    }
  };

  const toggleSort = (col: 'updatedAt' | 'createdAt' | 'travelStartDate' | 'stage') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#153650] tracking-tight">{title}</h1>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/workflow-guide"
            className="px-3 py-1.5 bg-white border border-[#E5E8ED] text-xs font-semibold text-[#153650] hover:bg-slate-50"
          >
            Workflow Guide
          </Link>
          <button
            type="button"
            onClick={() => fetchInquiries(true)}
            disabled={refreshing}
            className="px-3.5 py-2 bg-[#002037] hover:bg-[#24689B] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60 transition-colors"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Staff loading / error banner if any */}
      {staffError && (
        <div className="p-2.5 bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <AlertCircle size={14} />
            Staff list warning: {staffError}
          </span>
          <button type="button" onClick={refreshStaff} className="underline font-semibold">
            Retry
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle size={14} />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => fetchInquiries(true)}
            className="px-2.5 py-1 bg-rose-700 text-white font-semibold hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filters Bar */}
      <div className="bg-white border border-[#E5E8ED] p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="relative sm:col-span-2">
          <Search size={13} className="text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search reference, customer, phone, destination..."
            className="h-9 w-full pl-8 pr-3 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none focus:outline-none focus:border-[#153650]"
          />
        </div>

        <select
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-slate-700 focus:outline-none focus:border-[#153650]"
        >
          <option value="ALL">All Sources</option>
          <option value="WHATSAPP_ALL">WhatsApp (All)</option>
          <option value="WEBSITE_ALL">Website (All)</option>
          <option value="CRM_MANUAL">Manual CRM</option>
        </select>

        <select
          value={destinationFilter}
          onChange={(e) => {
            setDestinationFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-slate-700 focus:outline-none focus:border-[#153650]"
        >
          <option value="ALL">All Destinations</option>
          <option value="BALI">Bali</option>
          <option value="KAILASH">Kailash</option>
        </select>

        <select
          value={bookingTypeFilter}
          onChange={(e) => {
            setBookingTypeFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-slate-700 focus:outline-none focus:border-[#153650]"
        >
          <option value="ALL">All Booking Types</option>
          <option value="PERSONAL">Personal (1–10)</option>
          <option value="GROUP">Group (11+)</option>
        </select>

        <select
          value={customerCategoryFilter}
          onChange={(e) => {
            setCustomerCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-slate-700 focus:outline-none focus:border-[#153650]"
        >
          <option value="ALL">All Categories</option>
          <option value="INDIAN_RESIDENT">Indian Resident</option>
          <option value="NRI">NRI</option>
        </select>

        <select
          value={currencyFilter}
          onChange={(e) => {
            setCurrencyFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-slate-700 focus:outline-none focus:border-[#153650]"
        >
          <option value="ALL">All Currencies</option>
          <option value="INR">INR (₹)</option>
          <option value="USD">USD ($)</option>
        </select>

        <select
          value={serviceType}
          onChange={(e) => {
            setServiceType(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-slate-700 focus:outline-none focus:border-[#153650]"
        >
          <option value="ALL">All Services</option>
          <option value="PACKAGE">Tour Package</option>
          <option value="FLIGHT">Flight</option>
          <option value="HOTEL">Hotel</option>
          <option value="CUSTOM_HOLIDAY">Custom Holiday</option>
          <option value="VISA">Visa</option>
          <option value="TRAVEL_INSURANCE">Travel Insurance</option>
          <option value="GENERAL">General</option>
        </select>

        <select
          value={stage}
          onChange={(e) => {
            setStage(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-slate-700 focus:outline-none focus:border-[#153650]"
        >
          <option value="ALL">All Stages</option>
          <option value="NEW">New</option>
          <option value="CONTACTED">Contacted</option>
          <option value="QUOTED">Quoted</option>
          <option value="NEGOTIATION">Negotiation</option>
          <option value="WON">Won / Converted</option>
          <option value="LOST">Lost</option>
        </select>

        <select
          value={assignedUserId}
          onChange={(e) => {
            setAssignedUserId(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-slate-700 focus:outline-none focus:border-[#153650]"
        >
          <option value="ALL">All Assignees</option>
          <option value="UNASSIGNED">Unassigned Only</option>
          {allUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.fullName}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by Bali Package"
          value={baliPackageNumber}
          onChange={(e) => {
            setBaliPackageNumber(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-slate-700 focus:outline-none focus:border-[#153650]"
        >
          <option value="ALL">All Bali Packages</option>
          <option value="1">Bali Pkg 1 (Jan 2027 • 6N/7D)</option>
          <option value="2">Bali Pkg 2 (Feb B2B • 7N/8D)</option>
          <option value="3">Bali Pkg 3 (Feb SQ • 6N/7D)</option>
          <option value="4">Bali Pkg 4 (Mar • 6N/7D)</option>
          <option value="5">Bali Pkg 5 (Mar • 7N/8D)</option>
        </select>

        <div className="flex items-center gap-1 min-w-0">
          <input
            type="date"
            aria-label="Filter by Departure Date"
            value={departureDate}
            onChange={(e) => {
              setDepartureDate(e.target.value);
              setPage(1);
            }}
            className="h-9 w-full min-w-0 px-2 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-none text-slate-700 focus:outline-none focus:border-[#153650]"
            title="Filter by Departure Date"
          />
          {departureDate && (
            <button
              type="button"
              onClick={() => {
                setDepartureDate('');
                setPage(1);
              }}
              className="h-9 px-2.5 shrink-0 text-[10px] font-semibold bg-slate-100 border border-[#E5E8ED] rounded-none text-slate-600 hover:bg-slate-200"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Inquiries Table (8 Scannable Composite Columns) */}
      <div className="bg-white border border-[#E5E8ED] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E5E8ED] text-[10px] uppercase tracking-wider text-slate-500 font-bold">
              <th className="py-2.5 px-3">Reference &amp; Source</th>
              <th className="py-2.5 px-3">Contact &amp; Phone</th>
              <th className="py-2.5 px-3">Service &amp; Route</th>
              <th className="py-2.5 px-3 cursor-pointer" onClick={() => toggleSort('travelStartDate')}>
                <span className="inline-flex items-center gap-1">
                  Travel &amp; Pax <ArrowUpDown size={11} />
                </span>
              </th>
              <th className="py-2.5 px-3">Assigned Staff</th>
              <th className="py-2.5 px-3 cursor-pointer" onClick={() => toggleSort('stage')}>
                <span className="inline-flex items-center gap-1">
                  Stage <ArrowUpDown size={11} />
                </span>
              </th>
              <th className="py-2.5 px-3 cursor-pointer" onClick={() => toggleSort('updatedAt')}>
                <span className="inline-flex items-center gap-1">
                  Activity <ArrowUpDown size={11} />
                </span>
              </th>
              <th className="py-2.5 px-3 text-right">Dossier</th>
            </tr>
          </thead>
          <tbody className={`divide-y divide-[#E5E8ED] transition-opacity ${refreshing ? 'opacity-60' : 'opacity-100'}`}>
            {loading && items.length === 0 ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td colSpan={8} className="py-3 px-3">
                    <div className="h-4 bg-slate-100 w-full" />
                  </td>
                </tr>
              ))
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-500 space-y-2.5">
                  <p>No inquiries matched the selected filters.</p>
                  {(searchInput || source !== defaultSource || serviceType !== 'ALL' || stage !== 'ALL' || assignedUserId !== 'ALL' || baliPackageNumber !== 'ALL' || destinationFilter !== 'ALL' || bookingTypeFilter !== 'ALL' || customerCategoryFilter !== 'ALL' || currencyFilter !== 'ALL' || departureDate) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setSearch('');
                        setSource(defaultSource);
                        setServiceType('ALL');
                        setStage('ALL');
                        setAssignedUserId('ALL');
                        setBaliPackageNumber('ALL');
                        setDestinationFilter('ALL');
                        setBookingTypeFilter('ALL');
                        setCustomerCategoryFilter('ALL');
                        setCurrencyFilter('ALL');
                        setDepartureDate('');
                        setPage(1);
                      }}
                      className="px-3 py-1.5 bg-[#002037] hover:bg-[#24689B] text-white text-xs font-semibold transition-colors"
                    >
                      Reset Filters
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const pax =
                  item.passengerCount ||
                  (item.adultsCount || 0) + (item.childrenCount || 0) + (item.infantsCount || 0) ||
                  1;
                const phone =
                  item.contactPhone ||
                  (item.customer
                    ? `${item.customer.phoneCountryCode || ''} ${item.customer.phoneNumber || ''}`.trim()
                    : '—') ||
                  '—';
                return (
                  <tr key={item.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <Link href={`/admin/leads/${item.id}`} className="font-mono font-bold text-[#153650] hover:text-[#24689B] hover:underline block">
                        {item.referenceId}
                      </Link>
                      <span className="inline-block mt-0.5 px-1.5 py-0.5 bg-slate-100 border border-[#E5E8ED] text-slate-600 text-[10px] font-semibold">
                        {formatSourceLabel(item.source)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {item.customer?.id ? (
                        <Link
                          href={`/admin/customers/${item.customer.id}`}
                          className="font-semibold text-[#153650] hover:text-[#24689B] hover:underline"
                        >
                          {item.contactName || item.customer?.fullName || 'Unknown'}
                        </Link>
                      ) : (
                        <div className="font-semibold text-slate-800">
                          {item.contactName || item.customer?.fullName || 'Unknown'}
                        </div>
                      )}
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">{phone}</div>
                    </td>
                    <td className="py-2.5 px-3 max-w-[230px]">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-[#24689B]">
                        {formatServiceLabel(item.serviceType)}
                      </div>
                      <div className="inline-flex items-center gap-1 text-slate-700 font-medium truncate max-w-full mt-0.5" title={resolveRouteOrDestination(item)}>
                        <MapPin size={11} className="text-slate-400 shrink-0" />
                        <span className="truncate">{resolveRouteOrDestination(item)}</span>
                      </div>
                      {item.packageDetail?.rateBasis?.startsWith('Bali ') && (
                        <div className="text-[10px] text-[#0F766E] font-semibold truncate mt-0.5">
                          {item.packageDetail.packageNameSnapshot || item.packageDetail.variantName}
                          {item.packageDetail.quotedUnitPriceInr && item.packageDetail.currency !== 'USD'
                            ? ` · ₹${Number(item.packageDetail.quotedUnitPriceInr).toLocaleString('en-IN')}/pp`
                            : ''}
                        </div>
                      )}
                      {(item.packageDetail?.customerCategory || item.packageDetail?.bookingType || item.packageDetail?.currency) && (
                        <div className="inline-block mt-1 px-1.5 py-0.5 bg-[#E0F2FE] text-[#0B2545] text-[10px] font-bold">
                          {formatClassificationBadge({
                            destinationLabel: item.packageDetail?.rateBasis?.startsWith('Kailash ')
                              ? 'Kailash'
                              : item.packageDetail?.rateBasis?.startsWith('Bali ')
                              ? 'Bali'
                              : item.destination || 'Package',
                            bookingType: item.packageDetail?.bookingType,
                            customerCategory: item.packageDetail?.customerCategory,
                            currency: item.packageDetail?.currency,
                          })}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                      <div className="inline-flex items-center gap-1">
                        <Calendar size={11} className="text-slate-400" />
                        <span>{resolveTravelDate(item)}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <Users size={11} className="text-slate-400" />
                        <span>{pax} Pax</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <select
                          aria-label={`Assign staff for ${item.referenceId}`}
                          disabled={staffLoading || assigningId === item.id}
                          value={item.assignedUserId || 'UNASSIGNED'}
                          onChange={(e) => handleAssign(item.id, e.target.value)}
                          className="h-8 px-2 bg-white border border-[#E5E8ED] text-[11px] text-slate-700 focus:border-[#153650] max-w-[145px]"
                        >
                          <option value="UNASSIGNED">
                            {staffLoading ? 'Loading staff...' : 'Unassigned'}
                          </option>
                          {allUsers.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.fullName}
                            </option>
                          ))}
                        </select>
                        {assigningId === item.id && <Loader2 size={12} className="animate-spin text-[#153650]" />}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 text-[10px] font-bold border ${
                          STAGE_STYLES[item.stage] || 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {formatStageLabel(item.stage)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 tabular-nums">
                      <div>{formatDateIn(item.updatedAt)}</div>
                      <div className="text-[10px] text-slate-400">Created {formatDateIn(item.createdAt)}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/admin/leads/${item.id}`}
                          className="inline-flex items-center gap-1 px-3 py-2 bg-[#002037] hover:bg-[#24689B] text-white text-[11px] font-semibold transition-colors"
                        >
                          <span>Open Dossier</span>
                          <ExternalLink size={11} />
                        </Link>
                        {currentUser?.role === 'OWNER' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const reason = window.prompt(
                                `Soft-delete enquiry ${item.referenceId}? Linked customer, quotations, and bookings will be preserved.\n\nEnter deletion reason (min 3 chars):`
                              );
                              if (reason === null) return;
                              const res = await softDeleteEnquiryAction(item.id, reason);
                              if (!res.success) {
                                alert(res.error || 'Failed to delete enquiry');
                                return;
                              }
                              fetchInquiries(true);
                            }}
                            className="px-2.5 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-semibold transition-colors"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Server-side Pagination Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#E5E8ED] px-3 py-2 text-xs text-slate-600">
        <span>
          Showing <strong>{items.length}</strong> of <strong>{total}</strong> inquiries (Page {page} of {totalPages})
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1 || loading || refreshing}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 border border-[#E5E8ED] bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
          >
            <ChevronLeft size={13} /> Prev
          </button>
          <button
            type="button"
            disabled={page >= totalPages || loading || refreshing}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3 py-1.5 border border-[#E5E8ED] bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
          >
            Next <ChevronRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
