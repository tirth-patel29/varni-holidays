"use client";

import React from "react";
import { Globe, MapPin, RefreshCw } from "lucide-react";
import type { CustomerCategory, PackageCurrency } from "@/lib/packages/classification";

interface CustomerClassificationModalProps {
  open: boolean;
  destinationName: string;
  onSelect: (category: CustomerCategory) => void;
}

export function CustomerClassificationModal({
  open,
  destinationName,
  onSelect,
}: CustomerClassificationModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-category-title"
    >
      <div className="w-full max-w-2xl rounded-3xl border border-white/20 bg-white p-6 shadow-2xl sm:p-8">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B2545]">
            {destinationName} Packages
          </span>
          <h2
            id="booking-category-title"
            className="mt-3 font-serif text-2xl font-bold text-[#0B2545] sm:text-3xl"
          >
            Before We Begin, Tell Us Where You&apos;re Booking From
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Choose your booking category so we can show you the correct package pricing and currency.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* OPTION 1 — INDIAN RESIDENT */}
          <button
            type="button"
            onClick={() => onSelect("INDIAN_RESIDENT")}
            className="group flex flex-col justify-between rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-5 text-left transition-all hover:border-[#0B2545] hover:bg-white hover:shadow-lg"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0B2545]">
                  <MapPin className="h-5 w-5" />
                </span>
                <span className="rounded-full bg-[#0B2545] px-2.5 py-0.5 text-xs font-bold text-white">
                  INR (₹)
                </span>
              </div>
              <h3 className="mt-4 font-serif text-lg font-bold text-[#0B2545]">
                Indian Resident
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                For customers booking as Indian residents.
              </p>
            </div>
            <div className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-[#0B2545] px-4 py-2.5 text-xs font-bold text-white transition-colors group-hover:bg-[#133863]">
              Continue in INR
            </div>
          </button>

          {/* OPTION 2 — NRI */}
          <button
            type="button"
            onClick={() => onSelect("NRI")}
            className="group flex flex-col justify-between rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-5 text-left transition-all hover:border-[#C8A253] hover:bg-white hover:shadow-lg"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF6E6] text-[#8F6111]">
                  <Globe className="h-5 w-5" />
                </span>
                <span className="rounded-full bg-[#C8A253] px-2.5 py-0.5 text-xs font-bold text-[#0B2545]">
                  USD ($)
                </span>
              </div>
              <h3 className="mt-4 font-serif text-lg font-bold text-[#0B2545]">
                NRI — Non-Resident Indian
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                For Indian customers residing outside India.
              </p>
            </div>
            <div className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-[#C8A253] px-4 py-2.5 text-xs font-bold text-[#0B2545] transition-colors group-hover:bg-[#d8b468]">
              Continue in USD
            </div>
          </button>
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-500">
          You can switch your booking category at any time before submitting your enquiry.
        </p>
      </div>
    </div>
  );
}

interface CustomerCategoryBarProps {
  customerCategory: CustomerCategory;
  currency: PackageCurrency;
  bookingType: "PERSONAL" | "GROUP";
  adultsCount: number;
  onChangeCategory: (next: CustomerCategory) => void;
}

export function CustomerCategoryBar({
  customerCategory,
  currency,
  bookingType,
  adultsCount,
  onChangeCategory,
}: CustomerCategoryBarProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-slate-500">Booking Profile:</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#0B2545] px-2.5 py-1 text-[11px] font-bold text-white">
          {customerCategory === "NRI" ? "NRI — Non-Resident Indian" : "Indian Resident"} · {currency}
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
            bookingType === "GROUP"
              ? "bg-amber-100 text-amber-900"
              : "bg-sky-100 text-sky-900"
          }`}
        >
          {bookingType === "GROUP" ? "GROUP BOOKING (11+ Adults)" : "PERSONAL / PRIVATE (1–10 Adults)"} · {adultsCount}{" "}
          {adultsCount === 1 ? "Adult" : "Adults"}
        </span>
      </div>

      <button
        type="button"
        onClick={() =>
          onChangeCategory(customerCategory === "INDIAN_RESIDENT" ? "NRI" : "INDIAN_RESIDENT")
        }
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0B2545] hover:bg-slate-100 transition-colors"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Switch to {customerCategory === "INDIAN_RESIDENT" ? "NRI (USD $)" : "Indian Resident (INR ₹)"}
      </button>
    </div>
  );
}
