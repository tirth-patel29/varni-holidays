'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Upload,
  Eye,
  EyeOff,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Download,
  Loader2,
  Sparkles,
} from 'lucide-react';

interface TravelWalletPanelProps {
  customerId: string;
  customerName: string;
}

export default function TravelWalletPanel({ customerId, customerName }: TravelWalletPanelProps) {
  const [loading, setLoading] = useState(true);
  const [documents, setDocuments] = useState<any[]>([]);
  const [panMasked, setPanMasked] = useState<string | null>(null);
  const [revealedPan, setRevealedPan] = useState<string | null>(null);
  const [canReveal, setCanReveal] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Passport Upload + OCR Autofill Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [docType, setDocType] = useState<'PASSPORT' | 'PAN' | 'VISA' | 'OTHER'>('PASSPORT');
  const [ocrRunning, setOcrRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uncertainFields, setUncertainFields] = useState<string[]>([]);
  const [pendingFileB64, setPendingFileB64] = useState<string | null>(null);
  const [pendingFileName, setPendingFileName] = useState<string | null>(null);
  const [ocrVerifiedFlag, setOcrVerifiedFlag] = useState(false);
  const [confirmSaveChecked, setConfirmSaveChecked] = useState(false);

  const [form, setForm] = useState({
    documentNumber: '',
    firstName: '',
    lastName: '',
    fullNameOnDoc: '',
    gender: '',
    dateOfBirth: '',
    nationality: '',
    issuingCountry: '',
    issueDate: '',
    expiryDate: '',
  });

  const loadWallet = useCallback(async (revealDocId?: string, revealPanFlag?: boolean) => {
    try {
      const qs = new URLSearchParams();
      if (revealDocId) qs.set('revealDocId', revealDocId);
      if (revealPanFlag) qs.set('revealPan', '1');
      const res = await fetch(`/api/crm/customers/${customerId}/travel-wallet?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setDocuments(data.documents || []);
        setPanMasked(data.panMasked || null);
        setRevealedPan(data.revealedPan || null);
        setCanReveal(Boolean(data.canRevealSensitive));
      }
    } catch {
      setFeedback({ type: 'err', text: 'Unable to load Travel Wallet.' });
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const handleFileUploadForOcr = async (file: File) => {
    setOcrRunning(true);
    setFeedback(null);
    setUncertainFields([]);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`/api/crm/customers/${customerId}/travel-wallet/ocr`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Document validation failed.' });
        return;
      }

      setPendingFileB64(data.fileDataBase64 || null);
      setPendingFileName(data.fileName || file.name);
      setUncertainFields(data.uncertainFields || []);
      setOcrVerifiedFlag(data.provider !== 'manual');
      setConfirmSaveChecked(false);

      const ext = data.extracted || {};
      setForm((prev) => ({
        ...prev,
        firstName: ext.firstName || prev.firstName,
        lastName: ext.lastName || prev.lastName,
        fullNameOnDoc: ext.fullName || prev.fullNameOnDoc,
        documentNumber: ext.passportNumber || prev.documentNumber,
        dateOfBirth: ext.dateOfBirth || prev.dateOfBirth,
        gender: ext.gender || prev.gender,
        nationality: ext.nationality || prev.nationality,
        issuingCountry: ext.issuingCountry || prev.issuingCountry,
        issueDate: ext.issueDate || prev.issueDate,
        expiryDate: ext.expiryDate || prev.expiryDate,
      }));
      setFeedback({ type: 'ok', text: data.message });
    } catch {
      setFeedback({ type: 'err', text: 'OCR request failed. Please enter fields manually.' });
    } finally {
      setOcrRunning(false);
    }
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmSaveChecked) {
      setFeedback({
        type: 'err',
        text: 'Please review all extracted/entered fields and check the confirmation box before saving.',
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/crm/customers/${customerId}/travel-wallet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentType: docType,
          documentNumber: form.documentNumber,
          firstName: form.firstName,
          lastName: form.lastName,
          fullNameOnDoc: form.fullNameOnDoc || `${form.firstName} ${form.lastName}`.trim() || customerName,
          gender: form.gender,
          dateOfBirth: form.dateOfBirth || null,
          nationality: form.nationality,
          issuingCountry: form.issuingCountry,
          issueDate: form.issueDate || null,
          expiryDate: form.expiryDate || null,
          fileDataBase64: pendingFileB64,
          fileName: pendingFileName,
          ocrVerified: ocrVerifiedFlag,
          confirmedByStaff: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Failed to save Travel Wallet document.' });
        return;
      }
      setShowAddForm(false);
      setPendingFileB64(null);
      setPendingFileName(null);
      setConfirmSaveChecked(false);
      setForm({
        documentNumber: '',
        firstName: '',
        lastName: '',
        fullNameOnDoc: '',
        gender: '',
        dateOfBirth: '',
        nationality: '',
        issuingCountry: '',
        issueDate: '',
        expiryDate: '',
      });
      setFeedback({ type: 'ok', text: `${docType} encrypted and saved to Travel Wallet.` });
      await loadWallet();
    } catch {
      setFeedback({ type: 'err', text: 'Network error saving Travel Wallet document.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    const res = await fetch(`/api/crm/customers/${customerId}/travel-wallet?docId=${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setFeedback({ type: 'ok', text: 'Travel document removed.' });
      await loadWallet();
    }
  };

  const isExpiringSoon = (expiry?: string | null) => {
    if (!expiry) return false;
    const ms = new Date(expiry).getTime() - Date.now();
    return ms < 180 * 24 * 60 * 60 * 1000; // < 6 months
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E8ED] pb-3">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-[#168653]" />
            <span>Encrypted Travel Wallet &amp; Passport OCR</span>
          </h3>
          <p className="text-[11px] text-[#718096] mt-0.5">
            Passport &amp; PAN numbers are AES-256-GCM encrypted at rest and masked by default.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {panMasked && (
            <div className="px-2.5 py-1 bg-[#F8FAFC] border border-[#E5E8ED] text-xs font-mono flex items-center gap-2">
              <span className="text-[#718096]">PAN:</span>
              <span className="font-bold text-[#153650]">{revealedPan || panMasked}</span>
              {canReveal && (
                <button
                  type="button"
                  onClick={() => (revealedPan ? setRevealedPan(null) : loadWallet(undefined, true))}
                  title={revealedPan ? 'Mask PAN' : 'Reveal PAN'}
                  className="text-[#24689B] hover:text-[#002037]"
                >
                  {revealedPan ? <EyeOff size={12} /> : <Eye size={12} />}
                </button>
              )}
            </div>
          )}

          {canReveal && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="px-3 py-1.5 bg-[#002037] hover:bg-[#24689B] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Upload size={13} />
              <span>{showAddForm ? 'Close Form' : 'Upload Passport / Add Document'}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-2.5 border text-xs flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold px-1.5">✕</button>
        </div>
      )}

      {/* Upload + OCR Autofill Review Form */}
      {showAddForm && canReveal && (
        <form onSubmit={handleSaveDocument} className="p-4 bg-[#FAFBFD] border border-[#24689B] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E8ED] pb-3">
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-bold uppercase text-[#153650]">Document Type:</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as any)}
                className="h-8 px-2 text-xs bg-white border border-[#CBD5E1] font-semibold"
              >
                <option value="PASSPORT">Passport</option>
                <option value="PAN">PAN Card</option>
                <option value="VISA">Visa Copy</option>
                <option value="OTHER">Other ID</option>
              </select>
            </div>

            <label className="px-3 py-1.5 bg-[#E9B95E] hover:bg-[#D4A347] text-[#002037] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
              {ocrRunning ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              <span>{ocrRunning ? 'Running OCR...' : 'Upload PNG / JPG / PDF for OCR Autofill'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,application/pdf"
                className="hidden"
                disabled={ocrRunning}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileUploadForOcr(f);
                }}
              />
            </label>
          </div>

          {pendingFileName && (
            <div className="text-xs text-[#153650] bg-[#EBF3F9] border border-[#B6CFE4] px-3 py-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <FileText size={13} /> Attached: {pendingFileName}
              </span>
              {uncertainFields.length > 0 && (
                <span className="text-[11px] text-amber-800 font-semibold">
                  Review missing/uncertain fields manually
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#153650] mb-1">
                {docType === 'PAN' ? 'PAN Number *' : 'Document / Passport Number *'}
              </label>
              <input
                type="text"
                required
                value={form.documentNumber}
                onChange={(e) => setForm({ ...form, documentNumber: e.target.value.toUpperCase() })}
                placeholder={docType === 'PAN' ? 'ABCDE1234F' : 'Z1234567'}
                className={`w-full h-9 px-2.5 text-xs font-mono bg-white border ${
                  uncertainFields.includes('passportNumber') ? 'border-amber-400' : 'border-[#CBD5E1]'
                }`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#153650] mb-1">First Name</label>
              <input
                type="text"
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#153650] mb-1">Last Name</label>
              <input
                type="text"
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#153650] mb-1">Full Name as on Document</label>
              <input
                type="text"
                value={form.fullNameOnDoc}
                onChange={(e) => setForm({ ...form, fullNameOnDoc: e.target.value })}
                placeholder={customerName}
                className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#153650] mb-1">Date of Birth</label>
              <input
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#153650] mb-1">Gender</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1]"
              >
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#153650] mb-1">Nationality</label>
              <input
                type="text"
                value={form.nationality}
                onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                placeholder="e.g. Indian"
                className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#153650] mb-1">Issuing Country</label>
              <input
                type="text"
                value={form.issuingCountry}
                onChange={(e) => setForm({ ...form, issuingCountry: e.target.value })}
                placeholder="e.g. IND"
                className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-[#153650] mb-1">Issue Date</label>
                <input
                  type="date"
                  value={form.issueDate}
                  onChange={(e) => setForm({ ...form, issueDate: e.target.value })}
                  className="w-full h-9 px-2 text-xs bg-white border border-[#CBD5E1]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#153650] mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={form.expiryDate}
                  onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                  className="w-full h-9 px-2 text-xs bg-white border border-[#CBD5E1]"
                />
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-[#002037] bg-amber-50 border border-amber-200 p-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmSaveChecked}
              onChange={(e) => setConfirmSaveChecked(e.target.checked)}
            />
            <span>I have verified these document details against the customer&apos;s document and confirm saving to the Travel Wallet.</span>
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-xs font-semibold border border-[#CBD5E1] text-[#718096] bg-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !confirmSaveChecked}
              className="px-4 py-1.5 bg-[#168653] hover:bg-[#126D43] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 size={13} />
              <span>{saving ? 'Encrypting & Saving...' : 'Confirm & Save to Travel Wallet'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Documents List */}
      {loading ? (
        <div className="text-xs text-[#718096] py-4">Loading encrypted travel documents...</div>
      ) : documents.length === 0 ? (
        <div className="p-6 text-center border border-dashed border-[#CBD5E1] text-xs text-[#718096]">
          No travel documents saved in Travel Wallet yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {documents.map((doc) => {
            const expSoon = isExpiringSoon(doc.expiryDate);
            return (
              <div key={doc.id} className="p-3.5 bg-white border border-[#E5E8ED] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 bg-[#153650] text-[#E9B95E] text-[10px] font-bold uppercase tracking-wider">
                    {doc.documentType}
                  </span>
                  <div className="flex items-center gap-2">
                    {doc.ocrVerified && (
                      <span className="text-[10px] font-semibold text-[#168653] bg-emerald-50 px-1.5 py-0.5 border border-emerald-200">
                        OCR Verified
                      </span>
                    )}
                    {canReveal && (
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(doc.id)}
                        title="Remove document"
                        className="text-[#D54747] hover:text-rose-800"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="font-bold text-[#002037]">{doc.fullNameOnDoc || customerName}</div>
                <div className="flex items-center justify-between font-mono text-xs bg-[#F8FAFC] px-2.5 py-1.5 border border-[#E5E8ED]">
                  <span>{doc.revealedNumber || doc.documentNumberMasked}</span>
                  {canReveal && (
                    <button
                      type="button"
                      onClick={() => (doc.revealedNumber ? loadWallet() : loadWallet(doc.id))}
                      className="text-[#24689B] hover:text-[#002037] inline-flex items-center gap-1 text-[11px] font-sans font-semibold"
                    >
                      {doc.revealedNumber ? <><EyeOff size={12} /> Mask</> : <><Eye size={12} /> Reveal</>}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-[#4A5568]">
                  <div>Nationality: <strong className="text-[#153650]">{doc.nationality || '—'}</strong></div>
                  <div>Issuing: <strong className="text-[#153650]">{doc.issuingCountry || '—'}</strong></div>
                  <div>DOB: <strong className="text-[#153650]">{doc.dateOfBirth ? new Date(doc.dateOfBirth).toLocaleDateString('en-IN') : '—'}</strong></div>
                  <div className={expSoon ? 'text-[#D54747] font-bold flex items-center gap-1' : ''}>
                    {expSoon && <AlertTriangle size={11} />}
                    Expiry: <strong>{doc.expiryDate ? new Date(doc.expiryDate).toLocaleDateString('en-IN') : '—'}</strong>
                  </div>
                </div>

                {doc.hasFile && canReveal && (
                  <div className="pt-1 border-t border-[#E5E8ED]">
                    <a
                      href={`/api/crm/customers/${customerId}/travel-wallet/${doc.id}/file`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#24689B] hover:underline"
                    >
                      <Download size={12} /> View / Download {doc.fileName || 'Document'}
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
