'use client';

import React, { useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';

export interface RouteMapNode {
  id: string;
  label: string;
  sublabel: string;
  xPercent: number;
  yPercent: number;
  nightsLabel?: string;
  highlights?: string[];
}

interface PackageRouteMapProps {
  title: string;
  subtitle: string;
  nodes: RouteMapNode[];
  edges: Array<[string, string]>;
  disclaimer?: string;
  themeBg?: string;
}

export default function PackageRouteMap({
  title,
  subtitle,
  nodes,
  edges,
  disclaimer,
  themeBg = 'from-[#FFF8F0] via-[#F8FAFC] to-[#EFF6FF]',
}: PackageRouteMapProps) {
  const [activeId, setActiveId] = useState<string>(nodes[0]?.id || '');
  const activeNode = nodes.find((n) => n.id === activeId) || nodes[0];

  return (
    <div className="bg-white border border-[#E5E8ED] rounded-2xl overflow-hidden shadow-xs">
      <div className="px-5 py-4 border-b border-[#E5E8ED] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-[#3A3C3E] flex items-center gap-2">
            <Navigation className="w-4 h-4 text-[#E9882A]" />
            {title}
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>
        </div>
        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#FFF4E8] text-[#C26612] border border-[#F5D0A9]">
          Interactive Route Map
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3">
        {/* Interactive Map Canvas */}
        <div className={`lg:col-span-2 relative min-h-[290px] sm:min-h-[340px] bg-gradient-to-br ${themeBg} p-4 overflow-hidden`}>
          {/* Subtle coordinate grid */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <pattern id="routeGrid" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#CBD5E1" strokeOpacity="0.35" strokeWidth="0.25" />
              </pattern>
            </defs>
            <rect width="100" height="100" fill="url(#routeGrid)" />

            {edges.map(([fromId, toId], idx) => {
              const from = nodes.find((n) => n.id === fromId);
              const to = nodes.find((n) => n.id === toId);
              if (!from || !to) return null;
              return (
                <line
                  key={`${fromId}-${toId}-${idx}`}
                  x1={from.xPercent}
                  y1={from.yPercent}
                  x2={to.xPercent}
                  y2={to.yPercent}
                  stroke="#E9882A"
                  strokeWidth="0.8"
                  strokeDasharray="2.2 1.6"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>

          {/* Interactive Location Pins */}
          {nodes.map((node, idx) => {
            const isActive = node.id === activeNode?.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setActiveId(node.id)}
                style={{ left: `${node.xPercent}%`, top: `${node.yPercent}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 group focus:outline-none z-10"
              >
                <div
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-bold shadow-md transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#E9882A] text-white border-[#C26612] scale-105'
                      : 'bg-white text-[#3A3C3E] border-[#CBD5E1] hover:border-[#E9882A]'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center font-extrabold ${
                      isActive ? 'bg-white text-[#E9882A]' : 'bg-[#3A3C3E] text-white'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="whitespace-nowrap">{node.label}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Stop Details */}
        <div className="p-5 bg-white border-t lg:border-t-0 lg:border-l border-[#E5E8ED] flex flex-col justify-between">
          {activeNode && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#E9882A]">
                  <MapPin className="w-3.5 h-3.5" /> Selected Stop
                </span>
                {activeNode.nightsLabel && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#3A3C3E]">
                    {activeNode.nightsLabel}
                  </span>
                )}
              </div>
              <h4 className="text-lg font-extrabold text-[#3A3C3E]">{activeNode.label}</h4>
              <p className="text-xs text-[#475569] mt-1 leading-relaxed">{activeNode.sublabel}</p>
              {activeNode.highlights && activeNode.highlights.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {activeNode.highlights.map((h) => (
                    <li key={h} className="text-xs text-[#334155] flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#E9882A] mt-1.5 shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {disclaimer && (
            <p className="mt-4 pt-3 border-t border-[#F1F5F9] text-[11px] text-[#64748B] leading-relaxed">
              {disclaimer}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
