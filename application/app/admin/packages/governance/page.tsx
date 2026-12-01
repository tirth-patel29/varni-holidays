'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import { getPackageCostsAction } from '@/app/actions/crm';
import { useCrm } from '@/components/crm/CrmContext';
import { ArrowLeft, Compass, ShieldCheck } from 'lucide-react';

export default function PackageCostGovernancePage() {
  const { currentUser, isSuperAdmin } = useCrm();
  const [costs, setCosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const data = await getPackageCostsAction();
        setCosts(data || []);
      } catch (err) {
        console.error('Failed to load package costs:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#F7F8FA] text-[#172B45]">
      <PageHeader
        title="Tour Packages & Rate Card Governance"
        subtitle="Confidential supplier net pricing, retail selling rate cards, and profitability margins"
        breadcrumbs={[
          { label: 'Packages', href: '/admin/packages' },
          { label: 'Rate Card Governance' },
        ]}
        actions={
          <Link
            href="/admin/packages"
            className="px-3 py-1.5 bg-white border border-[#E5E8ED] text-xs font-bold text-[#153650] inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={14} /> Back to Package Manager
          </Link>
        }
      />

      <main className="p-4 sm:p-6 lg:p-8 flex-1 flex flex-col min-w-0 space-y-6 max-w-7xl mx-auto w-full">
        <div className="bg-white border border-[#E5E8ED] shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#E5E8ED] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#153650] uppercase tracking-wider font-mono">
                Standard Itinerary Rate Breakdown
              </h2>
            </div>
            <span className="text-xs font-mono font-bold text-[#153650] bg-[#F1F5F9] px-3 py-1 border border-[#CBD5E1]">
              <ShieldCheck size={13} className="inline mr-1 text-[#168653]" />
              {costs.length} Configured Packages
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#718096] uppercase text-[10px] font-bold tracking-wider border-b border-[#E5E8ED]">
                <tr>
                  <th className="px-4 py-3">Package Name</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3 text-right">Published Retail (INR)</th>
                  <th className="px-4 py-3 text-right">B2B Net Cost (INR)</th>
                  <th className="px-4 py-3 text-right">Gross Margin (INR)</th>
                  <th className="px-4 py-3 text-center">Profitability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E8ED]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-[#718096]">
                      Loading package rate cards...
                    </td>
                  </tr>
                ) : (
                  costs.map((pkg) => {
                    const retail = pkg.publishedPriceInr || 0;
                    const net = pkg.b2bCostInr || 0;
                    const margin = retail - net;
                    const marginPct = retail > 0 ? Math.round((margin / retail) * 100) : 0;
                    const canViewNet = currentUser.canViewSupplierCosts || isSuperAdmin;

                    return (
                      <tr key={pkg.packageId} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3.5 whitespace-nowrap font-bold text-[#153650]">
                          <Compass size={14} className="inline mr-2 text-[#C58A27]" />
                          {pkg.name}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[#718096]">
                          {pkg.durationNights}N / {pkg.durationNights + 1}D
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold">
                          ₹{retail.toLocaleString()}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono">
                          {canViewNet ? `₹${net.toLocaleString()}` : 'Restricted'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-[#168653]">
                          {canViewNet ? `+₹${margin.toLocaleString()}` : '---'}
                        </td>
                        <td className="px-4 py-3.5 text-center font-mono">
                          {canViewNet ? `${marginPct}%` : '---'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
