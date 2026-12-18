import React, { useState } from 'react';
import { Lock, RefreshCw, ShieldAlert, Sparkles, Unlock } from 'lucide-react';
import type { RuntimeTerminalAccessPolicy, SectionEvaluationResult, UserAiEvaluationResult } from '../types/admin';
import LockAhGate from './LockAhGate';

interface AiAccessGateCardProps {
  aiAccess: UserAiEvaluationResult;
  policy: RuntimeTerminalAccessPolicy;
  onRefreshPolicy: () => void;
  title?: string;
  compact?: boolean;
}

export default function AiAccessGateCard({
  aiAccess,
  policy,
  onRefreshPolicy,
  title = 'AH AI Trading Engine — Access Restricted',
  compact = false,
}: AiAccessGateCardProps) {
  const [showPaymentFlow, setShowPaymentFlow] = useState(false);

  const canSubscribe = !aiAccess.isGlobalEmergencyLock && aiAccess.requiresSubscription;
  const pseudoSectionEval: SectionEvaluationResult = {
    sectionId: 'assistant',
    allowed: false,
    effectiveMode: 'LOCK_AH',
    reason: 'GLOBAL_SECTION_LOCK_AH',
    lockMessage: aiAccess.message,
    priceUsd: policy.branding.defaultUnlockPriceUsd || 10,
    paymentRequired: canSubscribe,
    showPreview: true,
  };

  if (compact) {
    return (
      <div className="rounded border border-[#D4AF37]/50 bg-[#1A1710] p-3 space-y-2 text-xs">
        <div className="flex items-start gap-2">
          {aiAccess.isGlobalEmergencyLock ? (
            <ShieldAlert className="w-4 h-4 text-[#FF4D5A] shrink-0 mt-0.5" />
          ) : (
            <Lock className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 space-y-1">
            <div className="font-mono text-[10px] font-bold uppercase text-[#F5D76E]">
              {aiAccess.isGlobalEmergencyLock ? 'GLOBAL AI LOCK ACTIVE' : 'AI SUBSCRIPTION REQUIRED'}
            </div>
            <p className="text-[11px] text-[#F5F5F5] leading-snug">{aiAccess.message}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onRefreshPolicy}
            className="h-7 px-2.5 rounded border border-[#302719] bg-[#0D0D0D] hover:border-[#D4AF37] text-[11px] font-mono text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Check Unlock</span>
          </button>
          {canSubscribe && (
            <button
              type="button"
              onClick={() => setShowPaymentFlow((v) => !v)}
              className="h-7 px-2.5 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Unlock className="w-3 h-3" />
              <span>{showPaymentFlow ? 'Hide Unlock Plans' : 'Subscribe / Unlock AI'}</span>
            </button>
          )}
        </div>
        {showPaymentFlow && canSubscribe && (
          <div className="fixed inset-0 z-[70] bg-black/80 overflow-y-auto p-3 sm:p-6">
            <div className="max-w-5xl mx-auto">
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentFlow(false)}
                  className="h-8 px-3 rounded border border-[#302719] bg-[#0D0D0D] text-xs font-mono text-[#F5D76E] cursor-pointer"
                >
                  Close Payment Drawer
                </button>
              </div>
              <LockAhGate
                sectionId="ai_access"
                sectionLabel="AH AI Trading Engine"
                evaluation={pseudoSectionEval}
                policy={policy}
                onRefreshPolicy={() => {
                  onRefreshPolicy();
                }}
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-[#D4AF37]/60 bg-[#14110B] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
            {aiAccess.isGlobalEmergencyLock ? (
              <ShieldAlert className="w-5 h-5 text-[#FF4D5A]" />
            ) : (
              <Lock className="w-5 h-5 text-[#D4AF37]" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                  aiAccess.isGlobalEmergencyLock
                    ? 'bg-[#FF4D5A] text-white'
                    : 'bg-[#D4AF37] text-[#050505]'
                }`}
              >
                {aiAccess.isGlobalEmergencyLock ? 'AI LOCKED GLOBALLY' : 'LOCK AI'}
              </span>
              <span className="font-mono text-[11px] text-[#A6A6A6]">{aiAccess.effectiveStatus}</span>
            </div>
            <h3 className="font-display text-sm font-bold text-[#F5D76E] mt-1">{title}</h3>
            <p className="text-xs text-[#E5E5E5] mt-0.5 leading-relaxed">{aiAccess.message}</p>
            <p className="text-[11px] font-mono text-[#A6A6A6] mt-1">
              Note: Manual Live Charts, drawing tools, technical indicators, and risk calculator remain unlocked.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefreshPolicy}
            className="h-8 px-3 rounded border border-[#302719] bg-[#0D0D0D] hover:border-[#D4AF37] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Check Unlock Status</span>
          </button>
          {canSubscribe && (
            <button
              type="button"
              onClick={() => setShowPaymentFlow((v) => !v)}
              className="h-8 px-3.5 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{showPaymentFlow ? 'Hide Payment Plans' : 'Unlock AI Access'}</span>
            </button>
          )}
        </div>
      </div>

      {showPaymentFlow && canSubscribe && (
        <LockAhGate
          sectionId="ai_access"
          sectionLabel="AH AI Trading Engine"
          evaluation={pseudoSectionEval}
          policy={policy}
          onRefreshPolicy={onRefreshPolicy}
        />
      )}
    </div>
  );
}
