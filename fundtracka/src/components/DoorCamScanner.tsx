import { useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Ban,
  Camera,
  CameraOff,
  CheckCircle2,
  Lock,
  QrCode,
  Search,
  Ticket,
} from 'lucide-react';
import { scanTicketApi, voidTicketApi } from '../services/api';
import type { EventTicket, TicketScanResult } from '../types/fundtracka';
import { formatKes } from '../utils/fees';

interface DoorCamScannerProps {
  tickets: EventTicket[];
  canScan: boolean;
  isOwner: boolean;
  onChanged: () => Promise<void> | void;
  onToast: (msg: string) => void;
}

function playFeedbackTone(kind: 'ok' | 'reject') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (kind === 'ok') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1046, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.start();
      osc.stop(ctx.currentTime + 0.23);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.setValueAtTime(160, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.start();
      osc.stop(ctx.currentTime + 0.29);
    }
    window.setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 500);
  } catch {
    // Ignore audio context restrictions
  }
}

export function DoorCamScanner({
  tickets,
  canScan,
  isOwner,
  onChanged,
  onToast,
}: DoorCamScannerProps) {
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [scanningBusy, setScanningBusy] = useState(false);
  const [lastResult, setLastResult] = useState<TicketScanResult | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'valid' | 'used' | 'voided'>('all');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cooldownRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const busyRef = useRef(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const performScan = async (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean || busyRef.current || !canScan) return;
    busyRef.current = true;
    setScanningBusy(true);
    try {
      const { result } = await scanTicketApi(clean);
      setLastResult(result);
      playFeedbackTone(result.ok ? 'ok' : 'reject');
      if (result.ok) {
        await onChanged();
      }
    } catch (err) {
      playFeedbackTone('reject');
      onToast(err instanceof Error ? err.message : 'Unable to verify ticket code.');
    } finally {
      busyRef.current = false;
      setScanningBusy(false);
    }
  };

  const startCamera = async () => {
    if (!canScan) return;
    setCamError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('Camera API is unavailable in this browser. Use manual ticket code entry below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCamActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      }, 60);
    } catch {
      setCamError(
        'Camera permission was declined or no camera was detected. Use manual ticket code entry or test with the check-in buttons below.'
      );
      stopCamera();
    }
  };

  useEffect(() => {
    if (!camActive) return;
    let rafId = 0;
    let mounted = true;

    const tick = () => {
      if (!mounted || !camActive) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (decoded?.data) {
            const now = Date.now();
            const isSameCooldown =
              decoded.data === cooldownRef.current.code && now - cooldownRef.current.at < 2600;
            if (!isSameCooldown && !busyRef.current) {
              cooldownRef.current = { code: decoded.data, at: now };
              void performScan(decoded.data);
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      mounted = false;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [camActive, canScan]);

  const counts = useMemo(() => {
    const valid = tickets.filter((t) => t.status === 'valid').length;
    const used = tickets.filter((t) => t.status === 'used').length;
    const voided = tickets.filter((t) => t.status === 'voided').length;
    return { total: tickets.length, valid, used, voided };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (t.shortCode || '').toLowerCase().includes(q) ||
        (t.code || '').toLowerCase().includes(q) ||
        (t.holderName || '').toLowerCase().includes(q) ||
        (t.holderPhone || '').includes(q) ||
        (t.campaignTitle || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, searchQuery, statusFilter]);

  const handleVoid = async (ticketId: string) => {
    try {
      await voidTicketApi(ticketId);
      await onChanged();
      onToast('Unused ticket voided cleanly.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to void ticket.');
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 animate-ft-fade">
      {/* Header + Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-3xl font-bold text-[#0B1026] dark:text-white">
            Door Cam Ticket Scanner
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Strict single-use QR validation. Once checked in at the gate, a pass is permanently locked against reuse.
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">Issued</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#0B1026] dark:text-white mt-1">
            {counts.total}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">Checked In</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#0D9488] dark:text-[#2DD4BF] mt-1">
            {counts.used}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">Remaining</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#2563EB] dark:text-[#60A5FA] mt-1">
            {counts.valid}
          </p>
        </div>
      </div>

      {!canScan ? (
        <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-sm text-amber-800 dark:text-amber-200 flex items-center gap-3">
          <Lock className="w-5 h-5 shrink-0" />
          <span>
            Door scanning is disabled for your account. Ask the organization owner to enable &ldquo;Door Scanner&rdquo; under Team &amp; Access.
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Camera & Manual Entry Card */}
          <div className="lg:col-span-6 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1026] dark:text-white flex items-center gap-2">
                <QrCode className="w-5 h-5 text-[#2563EB] dark:text-[#60A5FA]" />
                Gate Camera
              </h2>
              {camActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <CameraOff className="w-3.5 h-3.5" />
                  Stop Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Start Cam Scanner
                </button>
              )}
            </div>

            <div className="relative rounded-2xl overflow-hidden bg-[#0B1026] aspect-[4/3] flex items-center justify-center border border-slate-800">
              {camActive ? (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-48 h-48 rounded-2xl border-2 border-[#2DD4BF] shadow-[0_0_0_9999px_rgba(7,11,25,0.45)]" />
                  </div>
                </>
              ) : (
                <div className="text-center px-6 py-8">
                  <Camera className="w-10 h-10 text-slate-400 mx-auto mb-2.5" />
                  <p className="text-sm font-semibold text-white">Camera ready for gate check-in</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Tap &ldquo;Start Cam Scanner&rdquo; and point at any attendee QR ticket receipt, or enter a ticket code below.
                  </p>
                </div>
              )}
              <canvas ref={canvasRef} className="hidden" />
            </div>

            {camError && (
              <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl p-3">
                {camError}
              </p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualCode.trim()) void performScan(manualCode);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Or enter code (e.g. TKT-G1A01 / FTK-...)"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] font-mono-num text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <button
                type="submit"
                disabled={scanningBusy || !manualCode.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                {scanningBusy ? 'Checking...' : 'Verify & Admit'}
              </button>
            </form>
          </div>

          {/* Scan Result Banner Card */}
          <div className="lg:col-span-6 space-y-4">
            {lastResult ? (
              <div
                className={`rounded-3xl p-5 sm:p-6 border-2 animate-ft-rise ${
                  lastResult.ok
                    ? 'bg-[#0D9488]/10 dark:bg-[#0D9488]/20 border-[#0D9488] text-[#0B1026] dark:text-white'
                    : 'bg-red-500/10 dark:bg-red-950/40 border-red-500 text-[#0B1026] dark:text-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  {lastResult.ok ? (
                    <CheckCircle2 className="w-8 h-8 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
                  ) : (
                    <AlertTriangle className="w-8 h-8 text-red-600 dark:text-red-400 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs font-bold uppercase tracking-wider ${
                        lastResult.ok ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {lastResult.ok
                        ? 'VALID ENTRY GRANTED'
                        : lastResult.outcome === 'already_used'
                        ? 'REJECTED — DUPLICATE SCAN BLOCKED'
                        : lastResult.outcome === 'voided'
                        ? 'REJECTED — VOIDED TICKET'
                        : 'INVALID TICKET CODE'}
                    </p>
                    <p className="font-display text-lg font-bold mt-1">{lastResult.message}</p>
                    {lastResult.ticket && (
                      <div className="mt-3 p-3 rounded-2xl bg-white/80 dark:bg-[#0B1122]/80 border border-slate-200/80 dark:border-slate-700 text-xs space-y-1">
                        <p className="font-semibold text-[#0B1026] dark:text-white">
                          {lastResult.ticket.holderName} ·{' '}
                          <span className="font-mono-num">{lastResult.ticket.shortCode}</span>
                        </p>
                        <p className="text-slate-600 dark:text-slate-300">
                          {lastResult.ticket.campaignTitle} ({lastResult.ticket.tierLabel}) ·{' '}
                          <span className="font-mono-num">
                            {lastResult.ticket.amountPaidKes === 0
                              ? 'Free RSVP'
                              : formatKes(lastResult.ticket.amountPaidKes)}
                          </span>
                        </p>
                        {lastResult.ticket.scannedAtMs && (
                          <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                            Checked in {new Date(lastResult.ticket.scannedAtMs).toLocaleString()}
                            {lastResult.ticket.scannedByName ? ` by ${lastResult.ticket.scannedByName}` : ''}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl p-6 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 text-center">
                <Ticket className="w-8 h-8 text-[#2563EB] dark:text-[#60A5FA] mx-auto mb-2" />
                <p className="font-display text-base font-bold text-[#0B1026] dark:text-white">
                  Awaiting first gate scan
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Green check grants entry and locks the QR code permanently. Any second attempt turns red with the exact time &amp; staff name of the first scan.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Attendance Roster */}
      <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
            Issued Tickets &amp; Gate Attendance ({filteredTickets.length})
          </h2>
          <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search guest or code..."
                className="w-full sm:w-52 pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-xs text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-xs font-semibold text-[#0B1026] dark:text-white"
            >
              <option value="all">All statuses</option>
              <option value="valid">Valid / Unused</option>
              <option value="used">Checked In</option>
              <option value="voided">Voided</option>
            </select>
          </div>
        </div>

        {filteredTickets.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
            No event tickets issued yet. Create an Event Ticket payment link under Links &amp; QR to issue QR passes.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {filteredTickets.map((t) => (
              <div
                key={t.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-xs font-bold text-[#2563EB] dark:text-[#60A5FA]">
                      {t.shortCode}
                    </span>
                    <span className="text-sm font-semibold text-[#0B1026] dark:text-white truncate">
                      {t.holderName}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg ${
                        t.status === 'valid'
                          ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                          : t.status === 'used'
                          ? 'bg-[#0D9488]/15 text-[#0D9488] dark:text-[#2DD4BF]'
                          : 'bg-red-500/12 text-red-600 dark:text-red-400'
                      }`}
                    >
                      {t.status === 'used' ? 'Checked In' : t.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {t.campaignTitle} · {t.tierLabel} ·{' '}
                    <span className="font-mono-num">{t.holderPhone}</span>
                    {t.scannedAtMs && (
                      <span>
                        {' '}
                        · Scanned {new Date(t.scannedAtMs).toLocaleTimeString()}
                        {t.scannedByName ? ` (${t.scannedByName})` : ''}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canScan && (
                    <button
                      type="button"
                      disabled={scanningBusy}
                      onClick={() => void performScan(t.code)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        t.status === 'valid'
                          ? 'bg-[#0D9488] hover:bg-[#0F766E] text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {t.status === 'valid' ? 'Scan Now' : 'Test Rescan'}
                    </button>
                  )}
                  {isOwner && t.status === 'valid' && (
                    <button
                      type="button"
                      onClick={() => void handleVoid(t.id)}
                      title="Void unused ticket"
                      className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
