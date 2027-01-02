'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import {
  ANDAMAN_DEFAULT_MAX_PAX,
  ANDAMAN_HOTEL_CATEGORIES,
  ANDAMAN_ITINERARIES,
  ANDAMAN_PRICING_MATRIX,
  type AndamanHotelCategoryId,
  type AndamanItineraryId,
  type AndamanRateRow,
} from '@/lib/pricing/andaman';
import { ArrowLeft, Save, RotateCcw } from 'lucide-react';

export default function AdminAndamanMatrixPage() {
  const [maxPaxLimit, setMaxPaxLimit] = useState<number>(ANDAMAN_DEFAULT_MAX_PAX);
  const [matrix, setMatrix] = useState<
    Record<AndamanItineraryId, Record<AndamanHotelCategoryId, AndamanRateRow>>
  >(ANDAMAN_PRICING_MATRIX);
  const [activeItinerary, setActiveItinerary] = useState<AndamanItineraryId>('pkg-1');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/packages/andaman-price')
      .then((r) => r.json())
      .then((d) => {
        if (d?.success) {
          if (typeof d.maxPaxLimit === 'number') setMaxPaxLimit(d.maxPaxLimit);
          if (d.matrix) setMatrix(d.matrix);
        }
      })
      .catch(() => {});
  }, []);

  const updateCell = (
    catId: AndamanHotelCategoryId,
    field: keyof AndamanRateRow,
    val: number
  ) => {
    setMatrix((prev) => ({
      ...prev,
      [activeItinerary]: {
        ...prev[activeItinerary],
        [catId]: {
          ...prev[activeItinerary][catId],
          [field]: Math.max(0, Math.trunc(val || 0)),
        },
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/packages/andaman-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_ADMIN_CONFIG',
          maxPaxLimit,
          matrixOverride: matrix,
        }),
      });
      const data = await res.json();
      if (data?.success) {
        setMessage('Andaman pricing matrix & booking limit saved successfully.');
      } else {
        setMessage(data?.error || 'Failed to save configuration.');
      }
    } catch {
      setMessage('Network error while saving.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA]">
      <PageHeader
        title="Andaman 5×6 Pricing Matrix & Booking Restrictions"
        subtitle="Manage source INR rates across 5 itineraries and 6 hotel categories, plus the max-pax booking restriction."
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Packages', href: '/admin/packages' },
          { label: 'Andaman Matrix', href: '/admin/packages/andaman-matrix' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/packages"
              className="px-3 py-2 border border-[#E5E8ED] bg-white text-xs font-bold text-[#153650] inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Packages
            </Link>
            <button
              type="button"
              onClick={() => {
                setMaxPaxLimit(ANDAMAN_DEFAULT_MAX_PAX);
                setMatrix(ANDAMAN_PRICING_MATRIX);
                setMessage('Reset to verified DOCX baseline (click Save to persist).');
              }}
              className="px-3 py-2 border border-[#E5E8ED] bg-white text-xs font-bold text-[#153650] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Baseline
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-4 py-2 bg-[#153650] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        }
      />

      <div className="p-4 sm:p-6 space-y-5">
        {message && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
            {message}
          </div>
        )}

        <div className="bg-white border border-[#E5E8ED] p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase text-[#153650]">
              Max Passengers Per Single Booking (Source Rule: 7)
            </div>
            <div className="text-[11px] text-[#64748B]">
              Bookings exceeding this count are automatically flagged for custom group quotation.
            </div>
          </div>
          <input
            type="number"
            min={1}
            max={40}
            value={maxPaxLimit}
            onChange={(e) => setMaxPaxLimit(Number(e.target.value))}
            className="h-9 w-24 px-3 border border-[#E5E8ED] text-xs font-mono font-bold text-[#153650]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {ANDAMAN_ITINERARIES.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => setActiveItinerary(it.id)}
              className={`px-3 py-2 text-xs font-bold border cursor-pointer ${
                activeItinerary === it.id
                  ? 'bg-[#153650] text-white border-[#153650]'
                  : 'bg-white text-[#153650] border-[#E5E8ED]'
              }`}
            >
              {it.code} ({it.durationLabel})
            </button>
          ))}
        </div>

        <div className="bg-white border border-[#E5E8ED] overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[820px]">
            <thead className="bg-[#F8FAFC] border-b border-[#E5E8ED] text-[11px] uppercase text-[#64748B]">
              <tr>
                <th className="px-3 py-2.5">Hotel Category</th>
                <th className="px-3 py-2.5">2 Pax (Sedan)</th>
                <th className="px-3 py-2.5">4 Pax (Xylo)</th>
                <th className="px-3 py-2.5">6 Pax (Xylo)</th>
                <th className="px-3 py-2.5">Ex. Adult</th>
                <th className="px-3 py-2.5">Child w/ Bed</th>
                <th className="px-3 py-2.5">Child No Bed</th>
                <th className="px-3 py-2.5">Child &lt;5y</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {ANDAMAN_HOTEL_CATEGORIES.map((cat) => {
                const row = matrix[activeItinerary][cat.categoryId];
                const fields: Array<keyof AndamanRateRow> = [
                  'pax2Sedan',
                  'pax4Xylo',
                  'pax6Xylo',
                  'exAdultWithBed',
                  'exChildWithBed',
                  'exChildWithoutBed',
                  'childBelow5',
                ];
                return (
                  <tr key={cat.categoryId}>
                    <td className="px-3 py-2.5 font-bold text-[#153650]">{cat.categoryLabel}</td>
                    {fields.map((f) => (
                      <td key={f} className="px-2 py-2">
                        <input
                          type="number"
                          value={Number(row[f] || 0)}
                          onChange={(e) => updateCell(cat.categoryId, f, Number(e.target.value))}
                          className="h-8 w-24 px-2 border border-[#E5E8ED] font-mono text-xs"
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
