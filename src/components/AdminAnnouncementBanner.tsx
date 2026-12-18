import React, { useState } from 'react';
import { AlertTriangle, Megaphone, X } from 'lucide-react';
import type { AnnouncementRecord } from '../types/admin';

interface AdminAnnouncementBannerProps {
  announcements: AnnouncementRecord[];
  onNavigateSection?: (sectionId: string) => void;
}

export default function AdminAnnouncementBanner({
  announcements,
  onNavigateSection,
}: AdminAnnouncementBannerProps) {
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const visible = announcements.filter(
    (a) => a.active && a.placement === 'TOP_BANNER' && !dismissedIds.includes(a.id)
  );
  if (visible.length === 0) return null;

  const top = visible[0];
  const palette =
    top.severity === 'CRITICAL'
      ? 'bg-[#2A0E12] border-[#FF4D5A]/60 text-[#F5F5F5]'
      : top.severity === 'WARNING'
      ? 'bg-[#251B0B] border-[#F59E0B]/60 text-[#F5F5F5]'
      : top.severity === 'GOLD'
      ? 'bg-[#1A1508] border-[#D4AF37]/60 text-[#F5D76E]'
      : 'bg-[#0F1722] border-[#3B82F6]/50 text-[#F5F5F5]';

  return (
    <>
      <div className={`border-b px-3 py-2 flex items-center justify-between gap-3 text-xs ${palette}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          {top.severity === 'CRITICAL' || top.severity === 'WARNING' ? (
            <AlertTriangle className="w-4 h-4 text-[#D4AF37] shrink-0" />
          ) : (
            <Megaphone className="w-4 h-4 text-[#D4AF37] shrink-0" />
          )}
          {top.imageUrl && (
            <button
              type="button"
              onClick={() => setPreviewUrl(top.imageUrl!)}
              title="View announcement image"
              className="w-8 h-6 rounded border border-[#D4AF37]/40 overflow-hidden shrink-0 cursor-pointer bg-[#050505]"
            >
              <img src={top.imageUrl} alt={top.title} className="w-full h-full object-cover" />
            </button>
          )}
          <div className="min-w-0 truncate">
            <span className="font-semibold mr-2">{top.title}:</span>
            <span className="text-[#E5E5E5]">{top.message}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {top.ctaLabel && top.ctaSection && onNavigateSection && (
            <button
              type="button"
              onClick={() => onNavigateSection(top.ctaSection!)}
              className="h-6 px-2.5 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] font-semibold text-[11px] cursor-pointer whitespace-nowrap"
            >
              {top.ctaLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissedIds((prev) => [...prev, top.id])}
            aria-label="Dismiss announcement"
            className="p-1 text-[#A6A6A6] hover:text-[#F5F5F5] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="max-w-2xl w-full bg-[#0D0D0D] border border-[#D4AF37]/50 rounded-xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 border-b border-[#302719] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F5D76E] truncate">{top.title}</span>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="p-1 text-[#A6A6A6] hover:text-[#F5F5F5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-[#050505] flex justify-center">
              <img src={previewUrl} alt={top.title} className="max-h-[70vh] rounded object-contain" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
