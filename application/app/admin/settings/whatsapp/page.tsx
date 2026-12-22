'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import { getWhatsAppWebhookStatusAction } from '@/app/actions/crm-unified';
import {
  MessageSquare,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RotateCw,
  ExternalLink,
  Copy,
  Check,
  Webhook,
  Activity,
} from 'lucide-react';

const META_WEBHOOK_FIELDS = [
  { name: 'messages', category: 'Core Messaging', desc: 'Inbound messages (incl. BSUID & media) and outbound delivery statuses' },
  { name: 'smb_message_echoes', category: 'Coexistence', desc: 'Outbound messages sent from WhatsApp Business App or linked devices' },
  { name: 'calls', category: 'Calling API', desc: 'User-initiated & business-initiated call connect/terminate events' },
  { name: 'message_template_status_update', category: 'Templates', desc: 'Template approval, rejection, and pause status transitions' },
  { name: 'message_template_quality_update', category: 'Templates', desc: 'Template quality score updates' },
  { name: 'template_category_update', category: 'Templates', desc: 'Automated Meta template category changes' },
  { name: 'account_alerts', category: 'Account Health', desc: 'Messaging limit changes and official business account alerts' },
  { name: 'account_update', category: 'Account Health', desc: 'Verification, policy, offboarding, and rate eligibility updates' },
  { name: 'security', category: 'Security', desc: 'Two-step verification / business phone security changes' },
  { name: 'automatic_events', category: 'Ads & Leads', desc: 'Click-to-WhatsApp Ad purchase & lead events' },
];

export default function WhatsAppConfigurationPage() {
  const [loading, setLoading] = useState(true);
  const [diagnostics, setDiagnostics] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [origin, setOrigin] = useState('https://varnitours.com');

  const loadDiagnostics = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await getWhatsAppWebhookStatusAction();
      if (res.success && res.data) {
        setDiagnostics(res.data);
      } else {
        setErrorMsg(res.error || 'Failed to load webhook diagnostics');
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Error loading diagnostics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
    loadDiagnostics();
  }, []);

  const webhookUrl = `${origin}/api/webhooks/whatsapp`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {}
  };

  const cfg = diagnostics?.config;
  const stats = diagnostics?.stats;
  const recentEvents: any[] = diagnostics?.recentEvents || [];

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#F7F8FA] text-[#172B45]">
      <PageHeader
        title="Meta WhatsApp Business Cloud API & Webhook Configuration"
        subtitle="Webhook endpoint, HMAC X-Hub-Signature-256 verification, BSUID username identity support, and live ingestion logs"
        breadcrumbs={[
          { label: 'Settings & Team', href: '/admin/users' },
          { label: 'WhatsApp Configuration' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/admin/wp-leads"
              className="px-3 py-1.5 bg-[#168653] hover:bg-[#126b42] text-[#FFFFFF] text-xs font-bold rounded-none inline-flex items-center gap-1.5"
            >
              <MessageSquare size={13} />
              <span>WP Leads Inbox</span>
            </Link>
            <button
              onClick={loadDiagnostics}
              disabled={loading}
              className="px-3.5 py-1.5 bg-[#153650] hover:bg-[#24689B] text-[#FFFFFF] text-xs font-bold rounded-none inline-flex items-center gap-1.5 shadow-xs"
            >
              <RotateCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>{loading ? 'Checking...' : 'Refresh Webhook Status'}</span>
            </button>
          </div>
        }
      />

      <main className="p-4 sm:p-6 lg:p-8 flex-1 flex flex-col min-w-0 space-y-6 max-w-7xl mx-auto w-full">
        {errorMsg && (
          <div className="p-3.5 border border-[#FECACA] bg-[#FEE2E2] text-[#991B1B] text-xs flex items-center gap-2">
            <AlertTriangle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Business Number, Template Approval & Integration Health */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#718096] block">
              Business WhatsApp Number
            </span>
            <span className="text-sm font-mono font-bold text-[#153650] mt-1 block">
              {diagnostics?.businessPhone?.displayPhone || '+91 63572 00505'}
            </span>
            <span className="text-[11px] text-[#4A5568] mt-0.5 block">
              {diagnostics?.businessPhone?.verifiedName || 'Varni Holidays'} •{' '}
              {diagnostics?.businessPhone?.qualityRating || 'GREEN'}
            </span>
          </div>

          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#718096] block">
              Quotation PDF Template
            </span>
            <span className="text-sm font-mono font-bold text-[#153650] mt-1 block">
              {diagnostics?.quotationTemplate?.name || 'varni_quotation_pdf'}
            </span>
            <span className="text-[11px] text-[#4A5568] mt-0.5 block">
              Language: {diagnostics?.quotationTemplate?.language || 'en'} •{' '}
              {diagnostics?.quotationTemplate?.category || 'UTILITY'}
            </span>
          </div>

          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#718096] block">
              Template Approval Status
            </span>
            <span
              className={`inline-block mt-1.5 px-2 py-0.5 text-xs font-mono font-bold ${
                diagnostics?.quotationTemplate?.status === 'APPROVED'
                  ? 'bg-[#DEF7EC] text-[#03543F]'
                  : diagnostics?.quotationTemplate?.status === 'REJECTED'
                  ? 'bg-[#FEE2E2] text-[#991B1B]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {diagnostics?.quotationTemplate?.status || 'CHECKING...'}
            </span>
            <span className="text-[11px] text-[#4A5568] mt-1 block">
              Required for first-time numbers outside 24h window
            </span>
          </div>

          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#718096] block">
              Integration Health &amp; Last Send
            </span>
            <span className="text-sm font-bold text-[#168653] mt-1 block">
              {diagnostics?.businessPhone?.status || 'CONNECTED'}
            </span>
            <span className="text-[11px] text-[#4A5568] mt-0.5 block font-mono">
              {diagnostics?.lastSuccessfulMessageAt
                ? `Last OK: ${new Date(diagnostics.lastSuccessfulMessageAt).toLocaleString('en-IN')}`
                : 'No outbound messages logged yet'}
            </span>
          </div>
        </div>

        {/* Webhook Callback URL Banner */}
        <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Webhook size={16} className="text-[#168653]" />
              <span className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
                Meta App Dashboard Callback URL
              </span>
            </div>
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-[#DEF7EC] text-[#03543F]">
              GET Handshake & POST Ingestion Active
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <code className="flex-1 px-3 py-2 bg-[#F8FAFC] border border-[#E5E8ED] text-xs font-mono text-[#153650] select-all break-all">
              {webhookUrl}
            </code>
            <button
              onClick={handleCopyUrl}
              className="px-3.5 py-2 bg-[#153650] hover:bg-[#24689B] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              {copiedUrl ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedUrl ? 'Copied!' : 'Copy Callback URL'}</span>
            </button>
          </div>

          <p className="text-[11px] text-[#718096]">
            Configure this URL under <strong>Meta App Dashboard → WhatsApp → Configuration → Webhook</strong>.
            Supports <code className="font-mono">WHATSAPP_VERIFY_TOKEN</code> / <code className="font-mono">META_WEBHOOK_VERIFY_TOKEN</code> and verifies{' '}
            <code className="font-mono">x-hub-signature-256</code> via <code className="font-mono">WHATSAPP_APP_SECRET</code> / <code className="font-mono">META_APP_SECRET</code>.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Server Environment Readiness */}
          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 sm:p-6 shadow-xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono border-b border-[#E5E8ED] pb-3 flex items-center gap-2">
              <ShieldCheck size={14} className="text-[#24689B]" />
              <span>Environment Credentials & Readiness</span>
            </h3>

            <div className="space-y-2.5 text-xs">
              {[
                {
                  label: 'Webhook Verify Token (WHATSAPP_VERIFY_TOKEN)',
                  configured: cfg?.verifyTokenConfigured,
                  fallbackNote: 'Using default fallback verify token until env var is set',
                },
                {
                  label: 'HMAC App Secret (WHATSAPP_APP_SECRET)',
                  configured: cfg?.appSecretConfigured,
                  fallbackNote: 'Set in Vercel env to enforce X-Hub-Signature-256 HMAC verification',
                },
                {
                  label: 'Permanent System Token (WHATSAPP_API_TOKEN)',
                  configured: cfg?.apiTokenConfigured,
                  fallbackNote: 'Click-to-Chat (wa.me) fallback remains active when unset',
                },
                {
                  label: 'Phone Number ID (WHATSAPP_PHONE_NUMBER_ID)',
                  configured: cfg?.phoneNumberIdConfigured,
                  fallbackNote: 'Required for automated Cloud API outbound replies',
                },
              ].map((item) => (
                <div key={item.label} className="p-2.5 bg-[#F8FAFC] border border-[#E5E8ED] flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#153650] block">{item.label}</span>
                    {!item.configured && (
                      <span className="text-[10px] text-[#718096]">{item.fallbackNote}</span>
                    )}
                  </div>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-bold shrink-0 ${
                      item.configured
                        ? 'bg-[#DEF7EC] text-[#03543F]'
                        : 'bg-[#FEF3C7] text-[#B45309]'
                    }`}
                  >
                    {item.configured ? 'CONFIGURED' : 'NOT SET'}
                  </span>
                </div>
              ))}

              <div className="pt-2 flex items-center justify-between text-[11px] text-[#718096]">
                <span>Graph API Version: <strong className="font-mono text-[#153650]">{cfg?.graphApiVersion || 'v21.0'}</strong></span>
                <span>Official Phone: <strong className="font-mono text-[#153650]">+91 63570 50505</strong></span>
              </div>
            </div>
          </div>

          {/* Supported Webhook Capabilities & Stats */}
          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 sm:p-6 shadow-xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono border-b border-[#E5E8ED] pb-3 flex items-center gap-2">
              <Activity size={14} className="text-[#168653]" />
              <span>Webhook Telemetry & Protocol Features</span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-2.5 bg-[#F8FAFC] border border-[#E5E8ED]">
                <span className="text-[10px] font-bold uppercase text-[#718096] block">Total Events</span>
                <span className="text-lg font-mono font-bold text-[#153650]">{stats?.totalEvents ?? 0}</span>
              </div>
              <div className="p-2.5 bg-[#F8FAFC] border border-[#E5E8ED]">
                <span className="text-[10px] font-bold uppercase text-[#718096] block">Messages</span>
                <span className="text-lg font-mono font-bold text-[#168653]">{stats?.messageCount ?? 0}</span>
              </div>
              <div className="p-2.5 bg-[#F8FAFC] border border-[#E5E8ED]">
                <span className="text-[10px] font-bold uppercase text-[#718096] block">Statuses</span>
                <span className="text-lg font-mono font-bold text-[#24689B]">{stats?.statusCount ?? 0}</span>
              </div>
              <div className="p-2.5 bg-[#F8FAFC] border border-[#E5E8ED]">
                <span className="text-[10px] font-bold uppercase text-[#718096] block">Errors</span>
                <span className="text-lg font-mono font-bold text-[#D54747]">{stats?.errorCount ?? 0}</span>
              </div>
            </div>

            <div className="space-y-1.5 text-[11px] text-[#4B5563]">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-[#168653] shrink-0" />
                <span>Constant-time <code className="font-mono">X-Hub-Signature-256</code> HMAC verification</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-[#168653] shrink-0" />
                <span>BSUID (<code className="font-mono">from_user_id</code> / <code className="font-mono">user_id</code>) identification for username users</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-[#168653] shrink-0" />
                <span>Batched entries/changes/messages + idempotent deduplication across Meta 7-day retries</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-[#168653] shrink-0" />
                <span>Syncs delivery statuses (<code className="font-mono">sent</code>, <code className="font-mono">delivered</code>, <code className="font-mono">read</code>, <code className="font-mono">failed</code>) across Inbox, Customer Updates & Passenger Care</span>
              </div>
            </div>
          </div>
        </div>

        {/* Subscribed Webhook Fields Reference */}
        <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono border-b border-[#E5E8ED] pb-2">
            Supported Meta Webhook Fields
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {META_WEBHOOK_FIELDS.map((f) => (
              <div key={f.name} className="p-2.5 bg-[#F8FAFC] border border-[#E5E8ED] text-xs">
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono font-bold text-[#153650] text-[11px]">{f.name}</code>
                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-white border border-[#E5E8ED] text-[#718096]">
                    {f.category}
                  </span>
                </div>
                <p className="text-[11px] text-[#718096] mt-1">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Webhook Ingestion Log */}
        <div className="bg-[#FFFFFF] border border-[#E5E8ED] shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#E5E8ED] flex items-center justify-between bg-[#F8FAFC]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] font-mono">
              Recent Webhook Event Log ({recentEvents.length})
            </h3>
            <span className="text-[11px] text-[#718096]">PostgreSQL Audit Trail (`whatsapp_webhook_events`)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#E5E8ED] text-[10px] uppercase text-[#718096] bg-[#F8FAFC]">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Field / Event Type</th>
                  <th className="py-2.5 px-3">Sender / Identity</th>
                  <th className="py-2.5 px-3">Event ID</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E8ED]">
                {recentEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#667085]">
                      {new Date(ev.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#153650]">{ev.eventType}</td>
                    <td className="py-2.5 px-3 font-mono text-[#4B5563]">{ev.fromPhone || '—'}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#718096] max-w-xs truncate">
                      {ev.metaEventId}
                    </td>
                    <td className="py-2.5 px-3">
                      {ev.error ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-[#FEE2E2] text-[#991B1B]" title={ev.error}>
                          ERROR
                        </span>
                      ) : ev.processed ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-[#DEF7EC] text-[#03543F]">
                          PROCESSED
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-[#FEF3C7] text-[#B45309]">
                          PENDING
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {recentEvents.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#718096] text-xs">
                      No WhatsApp webhook deliveries recorded yet. Send a test event from Meta App Dashboard to verify live ingestion.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
