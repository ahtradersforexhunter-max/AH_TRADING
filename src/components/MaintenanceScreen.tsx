import React from 'react';
import { RefreshCw, Wrench } from 'lucide-react';
import type { MaintenanceConfig, PlatformBrandingSettings } from '../types/admin';

interface MaintenanceScreenProps {
  maintenance: MaintenanceConfig;
  branding: PlatformBrandingSettings;
  onRefresh: () => void;
}

export default function MaintenanceScreen({
  maintenance,
  branding,
  onRefresh,
}: MaintenanceScreenProps) {
  return (
    <div className="min-h-screen bg-[#050505] text-[#F5F5F5] flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-[#0D0D0D] border border-[#D4AF37]/50 rounded-lg p-6 space-y-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/50 flex items-center justify-center">
            <Wrench className="w-5 h-5 text-[#D4AF37]" />
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-[#D4AF37]">
              {branding.platformName || 'AH TRADING'} · SYSTEM MAINTENANCE
            </div>
            <h1 className="font-display text-xl font-bold text-[#F5D76E]">
              Platform Maintenance Active
            </h1>
          </div>
        </div>

        <p className="text-sm text-[#A6A6A6] leading-relaxed">{maintenance.message}</p>

        {maintenance.scheduledEndIso && (
          <div className="p-3 rounded bg-[#050505] border border-[#302719] text-xs font-mono text-[#F5F5F5]">
            Estimated Restoration: {new Date(maintenance.scheduledEndIso).toLocaleString()}
          </div>
        )}

        <div className="p-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#A6A6A6] space-y-1">
          <div>Support Email: <span className="text-[#F5D76E] font-mono">{branding.supportEmail}</span></div>
          {branding.supportTelegram && (
            <div>Telegram: <span className="text-[#F5D76E] font-mono">{branding.supportTelegram}</span></div>
          )}
          {branding.supportWhatsApp && (
            <div>WhatsApp: <span className="text-[#F5D76E] font-mono">{branding.supportWhatsApp}</span></div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={onRefresh}
            className="h-9 px-4 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Check Status</span>
          </button>
        </div>
      </div>
    </div>
  );
}
