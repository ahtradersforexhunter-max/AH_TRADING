import React from 'react';
import { Radio } from 'lucide-react';
import type { FeedTelemetryItem } from '../types/trading';

interface FeedTelemetryStripProps {
  feeds?: FeedTelemetryItem[];
  compact?: boolean;
  title?: string;
}

export default function FeedTelemetryStrip({
  feeds,
  compact = false,
  title = 'CONNECTED FEEDS & HEARTBEAT',
}: FeedTelemetryStripProps) {
  if (!feeds || feeds.length === 0) {
    return (
      <div className="rounded border border-[#302719] bg-[#0B0B0B] px-2.5 py-2 text-[10px] font-mono text-[#A6A6A6]">
        {title}: No verified feed heartbeat telemetry received yet.
      </div>
    );
  }

  return (
    <div className="rounded border border-[#302719] bg-[#0B0B0B] p-2.5 space-y-2 text-[10px] font-mono">
      <div className="flex items-center justify-between gap-2 text-[#A6A6A6]">
        <span className="inline-flex items-center gap-1.5 text-[#F5D76E] font-semibold">
          <Radio className="w-3 h-3 text-[#D4AF37]" />
          <span>{title}</span>
        </span>
        <span>
          {feeds.filter((f) => f.connectionStatus === 'CONNECTED').length}/{feeds.length} CONNECTED
        </span>
      </div>

      <div className={compact ? 'space-y-1.5' : 'grid grid-cols-1 md:grid-cols-2 gap-1.5'}>
        {feeds.map((feed) => {
          const badgeCls =
            feed.connectionStatus === 'CONNECTED'
              ? 'border-[#00D68F]/40 bg-[#00D68F]/10 text-[#00D68F]'
              : feed.connectionStatus === 'DELAYED' || feed.connectionStatus === 'STALE'
              ? 'border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#F5D76E]'
              : 'border-[#FF4D5A]/40 bg-[#FF4D5A]/10 text-[#FF4D5A]';

          return (
            <div
              key={`${feed.providerName}-${feed.symbol}`}
              className="rounded border border-[#302719] bg-[#050505] px-2 py-1.5 space-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#F5F5F5] font-semibold truncate">
                  {feed.providerName} · {feed.mappedSymbol || feed.symbol}
                </span>
                <span className={`shrink-0 px-1.5 py-0.5 rounded border text-[9px] font-bold ${badgeCls}`}>
                  {feed.connectionStatus}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[9px] text-[#A6A6A6]">
                <span>
                  {feed.freshness}
                  {typeof feed.latencyMs === 'number' ? ` · ${feed.latencyMs}ms` : ''}
                  {feed.availableTimeframes?.length
                    ? ` · TFs: ${feed.availableTimeframes.slice(0, 5).join(',')}`
                    : ''}
                </span>
                <span>
                  {feed.lastUpdateTime ? new Date(feed.lastUpdateTime).toLocaleTimeString() : 'No tick'}
                </span>
              </div>
              {feed.errorStatus && (
                <div className="text-[9px] text-[#FF4D5A] truncate">{feed.errorStatus}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
