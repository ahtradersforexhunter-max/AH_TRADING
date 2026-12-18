import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  HelpCircle,
  Lock,
  Paperclip,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  PaymentRequestRecord,
  RuntimeTerminalAccessPolicy,
  SectionEvaluationResult,
  SupportTicketRecord,
} from '../types/admin';

interface LockAhGateProps {
  sectionId: string;
  sectionLabel: string;
  evaluation: SectionEvaluationResult;
  policy: RuntimeTerminalAccessPolicy;
  onRefreshPolicy: () => void;
}

export default function LockAhGate({
  sectionId,
  sectionLabel,
  evaluation,
  policy,
  onRefreshPolicy,
}: LockAhGateProps) {
  const packages = useMemo(() => policy.packages.filter((p) => p.enabled && p.priceUsd > 0), [policy.packages]);
  const methods = useMemo(() => policy.paymentMethods.filter((m) => m.enabled), [policy.paymentMethods]);

  const [targetType, setTargetType] = useState<'SECTION' | 'PACKAGE' | 'FULL_APP'>(
    packages.some((p) => p.grantsFullAccess) ? 'FULL_APP' : 'SECTION'
  );
  const [selectedPackageId, setSelectedPackageId] = useState<string>(
    packages.find((p) => p.grantsFullAccess)?.id || packages[0]?.id || 'pkg_full_access'
  );
  const [selectedMethodId, setSelectedMethodId] = useState<string>(methods[0]?.id || 'pm_binance_bid');

  const selectedMethod = methods.find((m) => m.id === selectedMethodId) || methods[0];
  const selectedPackage = packages.find((p) => p.id === selectedPackageId) || packages[0];

  const computedPriceUsd = useMemo(() => {
    if (targetType === 'SECTION') {
      return evaluation.priceUsd > 0 ? evaluation.priceUsd : policy.branding.defaultUnlockPriceUsd || 10;
    }
    if (targetType === 'PACKAGE' && selectedPackage) {
      return selectedPackage.priceUsd;
    }
    const fullPkg = packages.find((p) => p.grantsFullAccess);
    return fullPkg?.priceUsd ?? selectedMethod?.defaultAmountUsd ?? 25;
  }, [targetType, evaluation.priceUsd, policy.branding.defaultUnlockPriceUsd, selectedPackage, packages, selectedMethod]);

  const [amountUsd, setAmountUsd] = useState<string>(String(computedPriceUsd));
  useEffect(() => {
    setAmountUsd(String(computedPriceUsd));
  }, [computedPriceUsd]);

  const [transactionId, setTransactionId] = useState('');
  const [senderAccount, setSenderAccount] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [proofImageUrl, setProofImageUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const [myRequests, setMyRequests] = useState<PaymentRequestRecord[]>([]);
  const [myTickets, setMyTickets] = useState<SupportTicketRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Support ticket state
  const [showSupport, setShowSupport] = useState(false);
  const [ticketSubject, setTicketSubject] = useState(`Access Help: ${sectionLabel}`);
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketEmail, setTicketEmail] = useState('');
  const [ticketSending, setTicketSending] = useState(false);
  const [ticketMsg, setTicketMsg] = useState('');

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const [payRes, tktRes] = await Promise.all([
        apiFetch<{ requests: PaymentRequestRecord[] }>('/api/payments/my-requests'),
        apiFetch<{ tickets: SupportTicketRecord[] }>('/api/support/my-tickets'),
      ]);
      setMyRequests(payRes.requests || []);
      setMyTickets(tktRes.tickets || []);
    } catch {
      // Ignore transient errors
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleCopy = async (id: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    setSubmitError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch<{ url: string }>('/api/uploads', {
        method: 'POST',
        body: form,
      });
      setProofImageUrl(res.url);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to upload screenshot');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMethod) {
      setSubmitError('No payment method is currently active. Please contact admin support.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    setSubmitSuccess('');
    try {
      const targetId =
        targetType === 'SECTION'
          ? sectionId
          : targetType === 'PACKAGE'
          ? selectedPackage?.id || 'pkg_pro_monthly'
          : 'FULL_APP';
      const targetLabel =
        targetType === 'SECTION'
          ? `Unlock ${sectionLabel}`
          : targetType === 'PACKAGE'
          ? selectedPackage?.name || 'Subscription Plan'
          : 'Full AH TRADING Terminal Access';

      const res = await apiFetch<{ request: PaymentRequestRecord }>('/api/payments/submit', {
        method: 'POST',
        body: JSON.stringify({
          targetType,
          targetId,
          targetLabel,
          methodId: selectedMethod.id,
          amountUsd: Number(amountUsd) || computedPriceUsd,
          transactionId: transactionId.trim(),
          senderAccount: senderAccount.trim(),
          userEmail: userEmail.trim(),
          proofImageUrl,
          notes: notes.trim(),
        }),
      });
      setSubmitSuccess(
        `Payment request ${res.request.id} submitted for admin verification. Once approved, ${targetLabel} unlocks automatically.`
      );
      setTransactionId('');
      setNotes('');
      setProofImageUrl('');
      await loadHistory();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Payment submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setTicketSending(true);
    setTicketMsg('');
    try {
      await apiFetch('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          subject: ticketSubject.trim(),
          message: ticketMessage.trim(),
          email: ticketEmail.trim() || userEmail.trim(),
          category: 'ACCESS',
        }),
      });
      setTicketMsg('Support ticket sent to AH Admin Desk.');
      setTicketMessage('');
      await loadHistory();
    } catch (err) {
      setTicketMsg(err instanceof Error ? err.message : 'Failed to send support ticket');
    } finally {
      setTicketSending(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      {/* Header Banner */}
      <div className="bg-[#0D0D0D] border border-[#D4AF37]/50 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-[#D4AF37]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded bg-[#D4AF37] text-[#050505] font-bold">
                LOCK AH
              </span>
              <span className="text-[11px] font-mono text-[#A6A6A6]">
                {evaluation.effectiveMode === 'MAINTENANCE' ? 'SECTION MAINTENANCE' : 'RESTRICTED INSTITUTIONAL MODULE'}
              </span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-[#F5D76E] mt-1">
              {sectionLabel} — Access Locked
            </h1>
            <p className="text-xs text-[#A6A6A6] mt-1 max-w-2xl leading-relaxed">
              {evaluation.lockMessage || policy.branding.defaultLockMessage}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefreshPolicy}
            className="h-8 px-3 rounded border border-[#302719] bg-[#141414] hover:border-[#D4AF37] text-xs font-mono text-[#F5D76E] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Check Unlock Status</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSupport((v) => !v)}
            className="h-8 px-3 rounded border border-[#302719] bg-[#111111] hover:border-[#D4AF37] text-xs font-mono text-[#F5F5F5] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Support</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Plan/Method Selection + Submission Form */}
      {evaluation.paymentRequired && evaluation.effectiveMode !== 'MAINTENANCE' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Access Plans & Payment Methods */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-mono uppercase tracking-wider text-[#F5D76E] font-semibold">
                  1. Select Unlock Scope / Package
                </h2>
                <span className="text-xs font-mono text-[#00D68F] font-bold tabular-nums">
                  ${computedPriceUsd.toFixed(2)} USD
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['SECTION', `Only ${sectionLabel}`],
                    ['PACKAGE', 'Plan / Tier'],
                    ['FULL_APP', 'Full App Unlock'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTargetType(key)}
                    className={`p-2 rounded border text-left text-xs transition-colors cursor-pointer ${
                      targetType === key
                        ? 'border-[#D4AF37] bg-[#1A1710] text-[#F5D76E] font-semibold'
                        : 'border-[#302719] bg-[#050505] text-[#A6A6A6] hover:border-[#D4AF37]/50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {targetType === 'PACKAGE' && packages.length > 0 && (
                <div className="space-y-2 pt-1">
                  {packages.map((pkg) => (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPackageId(pkg.id)}
                      className={`w-full p-3 rounded border text-left transition-colors cursor-pointer ${
                        selectedPackageId === pkg.id
                          ? 'border-[#D4AF37] bg-[#1A1710]'
                          : 'border-[#302719] bg-[#050505] hover:border-[#D4AF37]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                          {pkg.name}
                        </span>
                        <span className="text-xs font-mono font-bold text-[#F5D76E] tabular-nums">
                          ${pkg.priceUsd} {pkg.durationDays ? `/ ${pkg.durationDays}d` : 'LIFETIME'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A6A6A6] mt-1">{pkg.description}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Active Payment Methods */}
            <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
              <h2 className="text-xs font-mono uppercase tracking-wider text-[#F5D76E] font-semibold">
                2. Send Payment to Verified AH Account
              </h2>
              {methods.length === 0 ? (
                <div className="p-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#A6A6A6]">
                  No payment channels configured yet. Open Support or contact {policy.branding.supportEmail}.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {methods.map((method) => {
                    const active = selectedMethod?.id === method.id;
                    return (
                      <div
                        key={method.id}
                        onClick={() => setSelectedMethodId(method.id)}
                        className={`p-3 rounded border cursor-pointer transition-colors ${
                          active
                            ? 'border-[#D4AF37] bg-[#1A1710]'
                            : 'border-[#302719] bg-[#050505] hover:border-[#D4AF37]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <CreditCard className="w-4 h-4 text-[#D4AF37]" />
                            <span className="text-xs font-semibold text-[#F5F5F5]">{method.name}</span>
                          </div>
                          <span className="text-[10px] font-mono text-[#D4AF37]">
                            {method.networkOrBank}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 bg-[#050505] border border-[#302719] rounded px-2.5 py-1.5">
                          <div className="text-xs font-mono">
                            <span className="text-[#A6A6A6] mr-1.5">ID / Account:</span>
                            <span className="text-[#F5D76E] font-bold select-all">
                              {method.accountNumberOrId}
                            </span>
                            <span className="text-[10px] text-[#A6A6A6] ml-2">
                              ({method.accountTitle})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopy(method.id, method.accountNumberOrId);
                            }}
                            className="h-6 px-2 rounded border border-[#302719] bg-[#111111] hover:border-[#D4AF37] text-[10px] font-mono text-[#F5D76E] inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === method.id ? (
                              <>
                                <Check className="w-3 h-3 text-[#00D68F]" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p className="text-[11px] text-[#A6A6A6] mt-1.5">{method.instructions}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Manual Payment Proof Submission */}
          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleSubmitPayment}
              className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3"
            >
              <h2 className="text-xs font-mono uppercase tracking-wider text-[#F5D76E] font-semibold">
                3. Submit Payment Verification Proof
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono text-[#A6A6A6] mb-1">
                    Transaction ID / Reference *
                  </label>
                  <input
                    type="text"
                    required
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="e.g. TXN-98421045"
                    className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] focus:border-[#D4AF37] outline-none text-xs font-mono text-[#F5F5F5]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-[#A6A6A6] mb-1">
                    Amount Paid (USD) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={amountUsd}
                    onChange={(e) => setAmountUsd(e.target.value)}
                    className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] focus:border-[#D4AF37] outline-none text-xs font-mono text-[#F5D76E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono text-[#A6A6A6] mb-1">
                    Sender Number / Binance UID
                  </label>
                  <input
                    type="text"
                    value={senderAccount}
                    onChange={(e) => setSenderAccount(e.target.value)}
                    placeholder="Your sender account / number"
                    className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] focus:border-[#D4AF37] outline-none text-xs text-[#F5F5F5]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-[#A6A6A6] mb-1">
                    Contact Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={userEmail}
                    onChange={(e) => setUserEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-9 px-3 rounded bg-[#050505] border border-[#302719] focus:border-[#D4AF37] outline-none text-xs text-[#F5F5F5]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#A6A6A6] mb-1">
                  Screenshot / Payment Receipt (Optional)
                </label>
                <div className="flex items-center gap-2">
                  <label className="h-9 px-3 rounded border border-[#302719] bg-[#050505] hover:border-[#D4AF37] text-xs text-[#F5F5F5] inline-flex items-center gap-1.5 cursor-pointer">
                    <Paperclip className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>{uploadingProof ? 'Uploading...' : proofImageUrl ? 'Replace Proof' : 'Attach Screenshot'}</span>
                    <input type="file" accept="image/*" onChange={handleUploadProof} className="hidden" />
                  </label>
                  {proofImageUrl && (
                    <span className="text-[11px] font-mono text-[#00D68F] truncate">
                      Uploaded OK
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#A6A6A6] mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional reference note for Admin team"
                  className="w-full p-2.5 rounded bg-[#050505] border border-[#302719] focus:border-[#D4AF37] outline-none text-xs text-[#F5F5F5]"
                />
              </div>

              {submitError && (
                <div className="p-2.5 rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 text-xs text-[#FF4D5A]">
                  {submitError}
                </div>
              )}
              {submitSuccess && (
                <div className="p-2.5 rounded border border-[#00D68F]/50 bg-[#00D68F]/10 text-xs text-[#00D68F]">
                  {submitSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || uploadingProof}
                className="w-full h-10 rounded bg-[#D4AF37] hover:bg-[#F5D76E] text-[#050505] font-bold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Submitting Verification...' : 'Submit Payment for Admin Approval'}
              </button>
            </form>

            {/* User's Recent Verification Requests */}
            <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#A6A6A6]">
                  Your Submitted Payment Requests
                </h3>
                <button
                  type="button"
                  onClick={loadHistory}
                  className="text-[11px] font-mono text-[#D4AF37] hover:underline cursor-pointer"
                >
                  {loadingHistory ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>
              {myRequests.length === 0 ? (
                <div className="text-xs text-[#A6A6A6]">No payment verification requests submitted yet.</div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {myRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-2.5 rounded bg-[#050505] border border-[#302719] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#F5F5F5] truncate">{req.targetLabel}</div>
                        <div className="text-[11px] font-mono text-[#A6A6A6] truncate">
                          {req.methodName} · ${req.amountUsd} · TxID: {req.transactionId}
                        </div>
                        {req.reviewReason && (
                          <div className="text-[11px] text-[#FF4D5A] mt-0.5">{req.reviewReason}</div>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 inline-flex items-center gap-1 ${
                          req.status === 'APPROVED'
                            ? 'bg-[#00D68F]/15 text-[#00D68F] border border-[#00D68F]/40'
                            : req.status === 'REJECTED'
                            ? 'bg-[#FF4D5A]/15 text-[#FF4D5A] border border-[#FF4D5A]/40'
                            : 'bg-[#D4AF37]/15 text-[#F5D76E] border border-[#D4AF37]/40'
                        }`}
                      >
                        {req.status === 'APPROVED' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : req.status === 'REJECTED' ? (
                          <XCircle className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-5 flex items-center gap-3 text-xs text-[#A6A6A6]">
          <ShieldAlert className="w-5 h-5 text-[#D4AF37] shrink-0" />
          <span>
            This module is currently restricted by platform policy ({evaluation.reason}). Please reach out to{' '}
            <strong className="text-[#F5D76E]">{policy.branding.supportEmail}</strong> for manual access activation.
          </span>
        </div>
      )}

      {/* Support Drawer */}
      {showSupport && (
        <div className="bg-[#0D0D0D] border border-[#302719] rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[#F5D76E] font-semibold">
              Contact AH Admin Support Desk
            </h3>
            <span className="text-[11px] font-mono text-[#A6A6A6]">{policy.branding.supportEmail}</span>
          </div>
          <form onSubmit={handleCreateTicket} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="Subject"
              className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
            />
            <input
              type="email"
              value={ticketEmail}
              onChange={(e) => setTicketEmail(e.target.value)}
              placeholder="Your contact email"
              className="h-9 px-3 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
            />
            <textarea
              rows={2}
              required
              value={ticketMessage}
              onChange={(e) => setTicketMessage(e.target.value)}
              placeholder="Describe your payment or access question..."
              className="sm:col-span-2 p-2.5 rounded bg-[#050505] border border-[#302719] text-xs text-[#F5F5F5]"
            />
            <div className="sm:col-span-2 flex items-center justify-between gap-2">
              <span className="text-xs text-[#00D68F]">{ticketMsg}</span>
              <button
                type="submit"
                disabled={ticketSending}
                className="h-8 px-4 rounded bg-[#D4AF37] text-[#050505] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{ticketSending ? 'Sending...' : 'Send Ticket'}</span>
              </button>
            </div>
          </form>
          {myTickets.length > 0 && (
            <div className="pt-2 border-t border-[#302719] space-y-1.5">
              {myTickets.slice(0, 3).map((t) => (
                <div key={t.id} className="p-2 rounded bg-[#050505] border border-[#302719] text-xs">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-[#F5F5F5]">{t.subject}</span>
                    <span className="text-[#D4AF37]">{t.status}</span>
                  </div>
                  {t.adminReply && (
                    <div className="text-[11px] text-[#00D68F] mt-1">Admin Reply: {t.adminReply}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
