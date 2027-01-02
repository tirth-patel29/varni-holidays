'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import {
  archivePackageAction,
  duplicatePackageAction,
  listAdminPackagesAction,
  publishPackageAction,
  unpublishPackageAction,
} from '@/app/actions/packages';
import {
  Archive,
  CheckCircle2,
  Compass,
  Copy,
  Edit3,
  Eye,
  FileSpreadsheet,
  Globe,
  Plus,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { PACKAGE_CATEGORIES } from '@/lib/packages/schema';

export default function AdminPackagesDashboardPage() {
  const [packages, setPackages] = useState<any[]>([]);
  const [counts, setCounts] = useState({
    total: 0,
    published: 0,
    draft: 0,
    unpublished: 0,
    archived: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadPackages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listAdminPackagesAction({
        status: statusFilter,
        category: categoryFilter,
        search,
      });
      if (res.success) {
        setPackages(res.packages || []);
        setCounts(res.counts);
      } else {
        setActionMessage({ type: 'error', text: res.error || 'Failed to load packages.' });
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, search]);

  useEffect(() => {
    loadPackages();
  }, [loadPackages]);

  const handlePublish = async (id: string) => {
    setActionMessage(null);
    const res = await publishPackageAction(id);
    if (!res.success) {
      setActionMessage({
        type: 'error',
        text: (res.errors || ['Could not publish package.']).join(' '),
      });
      return;
    }
    setActionMessage({ type: 'success', text: 'Package published and live on website.' });
    loadPackages();
  };

  const handleUnpublish = async (id: string) => {
    setActionMessage(null);
    const res = await unpublishPackageAction(id);
    if (!res.success) {
      setActionMessage({ type: 'error', text: res.error || 'Failed to unpublish.' });
      return;
    }
    setActionMessage({ type: 'success', text: 'Package unpublished from public website.' });
    loadPackages();
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm('Archive this package? Linked enquiries and quotations will be preserved.')) {
      return;
    }
    setActionMessage(null);
    const res = await archivePackageAction(id);
    if (!res.success) {
      setActionMessage({ type: 'error', text: res.error || 'Failed to archive.' });
      return;
    }
    setActionMessage({ type: 'success', text: 'Package archived.' });
    loadPackages();
  };

  const handleDuplicate = async (id: string) => {
    setActionMessage(null);
    const res = await duplicatePackageAction(id);
    if (!res.success) {
      setActionMessage({ type: 'error', text: res.error || 'Failed to duplicate.' });
      return;
    }
    setActionMessage({ type: 'success', text: 'Package duplicated as a new draft.' });
    loadPackages();
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#F7F8FA] text-[#172B45]">
      <PageHeader
        title="Universal Holiday Package Management"
        subtitle="Create, configure, preview, publish, and manage dynamic tour packages across any destination or duration"
        breadcrumbs={[
          { label: 'Admin CRM', href: '/admin' },
          { label: 'Packages' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/packages/andaman-matrix"
              className="px-3 py-2 bg-white border border-[#CBD5E1] text-xs font-bold text-[#153650] inline-flex items-center gap-1.5 hover:bg-[#F8FAFC]"
            >
              <FileSpreadsheet size={14} /> Andaman 5×6 Matrix
            </Link>
            <Link
              href="/admin/packages/governance"
              className="px-3 py-2 bg-white border border-[#CBD5E1] text-xs font-bold text-[#153650] inline-flex items-center gap-1.5 hover:bg-[#F8FAFC]"
            >
              <FileSpreadsheet size={14} /> Rate Card Governance
            </Link>
            <Link
              href="/admin/packages/new"
              className="px-4 py-2 bg-[#153650] hover:bg-[#1E4A6D] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus size={14} /> Create Package
            </Link>
          </div>
        }
      />

      <main className="p-4 sm:p-6 lg:p-8 flex-1 space-y-6 max-w-7xl mx-auto w-full">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Total Packages', value: counts.total, filter: 'ALL' },
            { label: 'Published', value: counts.published, filter: 'PUBLISHED' },
            { label: 'Drafts', value: counts.draft, filter: 'DRAFT' },
            { label: 'Unpublished', value: counts.unpublished, filter: 'UNPUBLISHED' },
            { label: 'Archived', value: counts.archived, filter: 'ARCHIVED' },
          ].map((kpi) => (
            <button
              key={kpi.filter}
              type="button"
              onClick={() => setStatusFilter(kpi.filter)}
              className={`p-4 border text-left transition-all ${
                statusFilter === kpi.filter
                  ? 'bg-[#153650] text-white border-[#153650]'
                  : 'bg-white border-[#E5E8ED] hover:border-[#CBD5E1]'
              }`}
            >
              <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                {kpi.label}
              </div>
              <div className="text-2xl font-bold mt-1 font-mono">{kpi.value}</div>
            </button>
          ))}
        </div>

        {actionMessage && (
          <div
            className={`p-3 border text-xs font-medium flex items-center justify-between ${
              actionMessage.type === 'success'
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            }`}
          >
            <span>{actionMessage.text}</span>
            <button type="button" onClick={() => setActionMessage(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="bg-white border border-[#E5E8ED] p-4 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[220px] relative">
            <Search size={15} className="absolute left-3 top-2.5 text-[#718096]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search packages by title, destination, or slug..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-[#CBD5E1]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-[#CBD5E1] bg-white"
          >
            <option value="ALL">All Categories</option>
            {PACKAGE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Packages Table */}
        <div className="bg-white border border-[#E5E8ED] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] text-[#718096] uppercase text-[10px] font-bold tracking-wider border-b border-[#E5E8ED]">
              <tr>
                <th className="px-4 py-3">Package</th>
                <th className="px-4 py-3">Destination &amp; Category</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Variants &amp; Starting Price</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E8ED]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#718096]">
                    Loading packages from PostgreSQL...
                  </td>
                </tr>
              ) : packages.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#718096]">
                    No packages found matching the selected filters.
                  </td>
                </tr>
              ) : (
                packages.map((pkg) => (
                  <tr key={pkg.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <img
                          src={pkg.heroImageUrl}
                          alt={pkg.title}
                          className="w-12 h-9 object-cover border border-[#E5E8ED] shrink-0"
                        />
                        <div>
                          <div className="font-bold text-[#153650] flex items-center gap-1.5">
                            {pkg.title}
                            {pkg.featured && <Sparkles size={12} className="text-[#C58A27]" />}
                          </div>
                          <div className="text-[11px] font-mono text-[#718096]">/packages/{pkg.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#153650]">{pkg.destination}</div>
                      <div className="text-[11px] text-[#718096]">{pkg.category}</div>
                    </td>
                    <td className="px-4 py-3.5 font-mono">
                      {pkg.durationNights}N / {pkg.durationDays}D
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#153650]">
                        {pkg.isEnquiryOnly
                          ? 'Enquiry Only'
                          : pkg.startingPrice
                          ? `From ${pkg.currency} ${pkg.startingPrice.toLocaleString('en-IN')}`
                          : 'Not Priced'}
                      </div>
                      <div className="text-[11px] text-[#718096]">
                        {pkg.variants?.length || 0} variant(s) • {pkg._count?.enquiries || 0} enquiries
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          pkg.status === 'PUBLISHED'
                            ? 'bg-[#ECFDF5] text-[#065F46]'
                            : pkg.status === 'DRAFT'
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : pkg.status === 'UNPUBLISHED'
                            ? 'bg-[#F1F5F9] text-[#475569]'
                            : 'bg-[#FEE2E2] text-[#991B1B]'
                        }`}
                      >
                        {pkg.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/admin/packages/${pkg.id}/edit`}
                          className="p-1.5 border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#153650]"
                          title="Edit Package"
                        >
                          <Edit3 size={13} />
                        </Link>
                        <Link
                          href={`/admin/packages/${pkg.id}/preview`}
                          className="p-1.5 border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#153650]"
                          title="Preview"
                        >
                          <Eye size={13} />
                        </Link>
                        {pkg.status === 'PUBLISHED' ? (
                          <button
                            type="button"
                            onClick={() => handleUnpublish(pkg.id)}
                            className="p-1.5 border border-[#CBD5E1] hover:bg-amber-50 text-amber-700"
                            title="Unpublish"
                          >
                            <XCircle size={13} />
                          </button>
                        ) : pkg.status !== 'ARCHIVED' ? (
                          <button
                            type="button"
                            onClick={() => handlePublish(pkg.id)}
                            className="p-1.5 border border-[#CBD5E1] hover:bg-emerald-50 text-emerald-700"
                            title="Publish"
                          >
                            <Globe size={13} />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleDuplicate(pkg.id)}
                          className="p-1.5 border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#153650]"
                          title="Duplicate Package"
                        >
                          <Copy size={13} />
                        </button>
                        {pkg.status !== 'ARCHIVED' && (
                          <button
                            type="button"
                            onClick={() => handleArchive(pkg.id)}
                            className="p-1.5 border border-[#CBD5E1] hover:bg-red-50 text-red-700"
                            title="Archive Package"
                          >
                            <Archive size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
