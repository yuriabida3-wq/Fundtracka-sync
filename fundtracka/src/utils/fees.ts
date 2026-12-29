import type { FeeBreakdown, MarkupTier } from '../types/fundtracka';

/**
 * Official PayHero Kenya collection fee tiers (M-Pesa STK -> registered Till/Paybill/Bank).
 * Keeps fee previews and wallet deductions grounded in actual upstream pricing.
 */
export const PAYHERO_BASE_TIERS: Array<{ min: number; max: number | null; fee: number }> = [
  { min: 1, max: 49, fee: 0 },
  { min: 50, max: 499, fee: 6 },
  { min: 500, max: 999, fee: 10 },
  { min: 1000, max: 1499, fee: 15 },
  { min: 1500, max: 2499, fee: 20 },
  { min: 2500, max: 3499, fee: 25 },
  { min: 3500, max: 4999, fee: 30 },
  { min: 5000, max: 7499, fee: 40 },
  { min: 7500, max: 9999, fee: 45 },
  { min: 10000, max: 14999, fee: 50 },
  { min: 15000, max: 19999, fee: 55 },
  { min: 20000, max: 34999, fee: 80 },
  { min: 35000, max: 49999, fee: 105 },
  { min: 50000, max: 149999, fee: 130 },
  { min: 150000, max: 249999, fee: 160 },
  { min: 250000, max: 349999, fee: 195 },
  { min: 350000, max: 549999, fee: 230 },
  { min: 550000, max: 749999, fee: 275 },
  { min: 750000, max: null, fee: 320 },
];

export const DEFAULT_MARKUP_TIERS: MarkupTier[] = [
  { id: 'tier-micro', label: 'KES 1 – 999', minAmountKes: 1, maxAmountKes: 999, markupPercent: 1.2 },
  { id: 'tier-mid', label: 'KES 1,000 – 9,999', minAmountKes: 1000, maxAmountKes: 9999, markupPercent: 0.9 },
  { id: 'tier-growth', label: 'KES 10,000 – 49,999', minAmountKes: 10000, maxAmountKes: 49999, markupPercent: 0.65 },
  { id: 'tier-major', label: 'KES 50,000+', minAmountKes: 50000, maxAmountKes: null, markupPercent: 0.4 },
];

export function getPayHeroBaseFee(amountKes: number): number {
  const safe = Math.max(0, Math.round(amountKes));
  if (safe < 1) return 0;
  const matched = PAYHERO_BASE_TIERS.find(
    (tier) => safe >= tier.min && (tier.max === null || safe <= tier.max)
  );
  return matched ? matched.fee : 320;
}

export function findMarkupTier(amountKes: number, tiers: MarkupTier[] = DEFAULT_MARKUP_TIERS): MarkupTier {
  const safe = Math.max(1, Math.round(amountKes));
  const sorted = [...tiers].sort((a, b) => a.minAmountKes - b.minAmountKes);
  const found = sorted.find(
    (tier) => safe >= tier.minAmountKes && (tier.maxAmountKes === null || safe <= tier.maxAmountKes)
  );
  return found ?? sorted[sorted.length - 1] ?? DEFAULT_MARKUP_TIERS[0];
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Calculates exact wallet fee deduction per successful STK push:
 *   walletFee = PayHero Base Tier + (amount * tiered FundTracka markup %)
 * Settlement ALWAYS goes 100% gross directly into the org's own Till/Paybill/Bank account.
 */
export function calculateStkFeeBreakdown(
  amountKes: number,
  tiers: MarkupTier[] = DEFAULT_MARKUP_TIERS
): FeeBreakdown {
  const cleanAmount = Math.max(0, Math.round(amountKes));
  if (cleanAmount <= 0) {
    return {
      amountKes: 0,
      payheroBaseFeeKes: 0,
      markupPercent: 0,
      markupFeeKes: 0,
      totalWalletFeeKes: 0,
      netToOrgKes: 0,
      effectivePercent: 0,
      tierLabel: '—',
    };
  }
  const baseFee = getPayHeroBaseFee(cleanAmount);
  const tier = findMarkupTier(cleanAmount, tiers);
  const markupFee = roundMoney((cleanAmount * tier.markupPercent) / 100);
  const totalWalletFee = roundMoney(baseFee + markupFee);
  return {
    amountKes: cleanAmount,
    payheroBaseFeeKes: baseFee,
    markupPercent: tier.markupPercent,
    markupFeeKes: markupFee,
    totalWalletFeeKes: totalWalletFee,
    netToOrgKes: cleanAmount, // Direct settlement — 0% deducted from org's Till payout
    effectivePercent: roundMoney((totalWalletFee / cleanAmount) * 100),
    tierLabel: tier.label,
  };
}

export function formatKes(amount: number, showDecimals = false): string {
  return `KES ${Number(amount || 0).toLocaleString('en-KE', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  })}`;
}

export function normalizeKenyanPhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }
  return digits;
}

export function isValidKenyanPhone(raw: string): boolean {
  const norm = normalizeKenyanPhone(raw);
  return /^254(7|1)\d{8}$/.test(norm);
}
