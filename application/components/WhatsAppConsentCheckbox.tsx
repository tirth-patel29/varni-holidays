'use client';

import React from 'react';

interface WhatsAppConsentCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  id?: string;
  className?: string;
}

/**
 * Explicit WhatsApp communication consent checkbox for public & admin enquiry forms.
 */
export default function WhatsAppConsentCheckbox({
  checked,
  onChange,
  id = 'whatsapp-consent-checkbox',
  className = '',
}: WhatsAppConsentCheckboxProps) {
  return (
    <label
      htmlFor={id}
      className={`flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer select-none ${className}`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-ocean focus:ring-ocean cursor-pointer shrink-0"
      />
      <span className="leading-relaxed">
        I agree to receive enquiry updates, travel quotations and booking-related communication from{' '}
        <strong className="text-slate-800">Varni Holidays</strong> via WhatsApp.
      </span>
    </label>
  );
}
