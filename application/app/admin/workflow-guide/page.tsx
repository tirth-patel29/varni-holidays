'use client';

import React from 'react';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/admin/Breadcrumbs';
import { CheckCircle2, ArrowRight, FileText, Users, Phone, CreditCard, Briefcase } from 'lucide-react';

const WORKFLOW_STEPS = [
  {
    step: '1. Inquiry Received',
    page: '/admin/enquiries or /admin/wp-leads',
    status: 'NEW',
    detail: 'Website enquiries (PKG/FLT/HTL/HOL/VIS/INS) and WhatsApp enquiries (WP-LEAD-YYYYMMDD-XXXX) land in All Inquiries with deduplicated Customer records.',
  },
  {
    step: '2. Assign Consultant',
    page: 'Inline dropdown on /admin/enquiries or /admin/leads/[id]',
    status: 'NEW -> CONTACTED',
    detail: 'Assign an active staff consultant. Assignment is validated server-side and logged in the inquiry timeline.',
  },
  {
    step: '3. Contact & Follow-up',
    page: '/admin/leads/[id] (Dossier)',
    status: 'CONTACTED',
    detail: 'Log calls, add internal notes, review WhatsApp message history, and schedule follow-up reminders.',
  },
  {
    step: '4. Prepare & Send Quotation',
    page: '/admin/quotations/create -> /admin/quotations/[id]',
    status: 'QUOTED / NEGOTIATION',
    detail: 'Create a quotation linked to the inquiry, dispatch PDF proposal to the customer, and track acceptance.',
  },
  {
    step: '5. Convert to Booking',
    page: '/admin/leads/[id] -> Convert to Booking',
    status: 'WON (Booking: DRAFT)',
    detail: 'Creates a VH-BKG-YYYYMMDD-XXXX booking record and marks the inquiry WON without duplicating customers.',
  },
  {
    step: '6. Record Payment & Confirm',
    page: '/admin/bookings/[id] -> Record Payment',
    status: 'PENDING -> CONFIRMED -> COMPLETED',
    detail: 'Record bank transfer/UPI/card/cash payments. Full settlement automatically confirms the booking; assign an operations manager for handover.',
  },
];

export default function WorkflowGuidePage() {
  return (
    <div className="space-y-5 max-w-5xl">
      <Breadcrumbs items={[{ label: 'CRM', href: '/admin/enquiries' }, { label: 'Inquiry-to-Booking Guide' }]} />

      <div className="bg-white border border-[#E5E8ED] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#153650]">CRM Inquiry-to-Booking Workflow Guide</h1>
          <p className="text-xs text-slate-500 mt-1">
            Standard operating procedure from initial customer enquiry through quotation, booking, payment, and handover.
          </p>
        </div>
        <Link
          href="/admin/enquiries"
          className="px-3 py-1.5 bg-[#153650] text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <span>Open All Inquiries</span>
          <ArrowRight size={13} />
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {WORKFLOW_STEPS.map((s) => (
          <div key={s.step} className="bg-white border border-[#E5E8ED] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#153650] flex items-center gap-1.5">
                <CheckCircle2 size={15} className="text-emerald-600" />
                {s.step}
              </h2>
              <span className="px-2 py-0.5 bg-slate-100 text-[10px] font-mono font-bold text-slate-700">{s.status}</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{s.detail}</p>
            <p className="text-[11px] font-mono text-[#24689B]">Where: {s.page}</p>
          </div>
        ))}
      </div>

      <div className="bg-[#F8FAFC] border border-[#E5E8ED] p-4 text-xs text-slate-600 flex flex-wrap items-center gap-4">
        <span className="inline-flex items-center gap-1"><Users size={13} /> Staff roles & RBAC enforced</span>
        <span className="inline-flex items-center gap-1"><Phone size={13} /> WhatsApp history preserved in dossier</span>
        <span className="inline-flex items-center gap-1"><FileText size={13} /> Full reference: docs/CRM-INQUIRY-TO-BOOKING-WORKFLOW.md</span>
        <span className="inline-flex items-center gap-1"><CreditCard size={13} /> Payments auto-recalculate balance</span>
        <span className="inline-flex items-center gap-1"><Briefcase size={13} /> Cancelled/Lost: set LOST or CANCELLED</span>
      </div>
    </div>
  );
}
