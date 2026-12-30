import React, { useEffect, useMemo, useState } from 'react';
import {
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Smartphone,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  confirmSandboxPayment,
  fetchPaymentStatus,
  initiatePublicPayment,
} from '../services/api';
import type {
  Campaign,
  FulfillmentMode,
  PublicOrganization,
  Transaction,
} from '../types/fundtracka';
import { getContrastTextColor, normalizeBrandHex } from '../utils/brandTheme';
import { formatKes, isValidKenyanPhone } from '../utils/fees';
import { BrandedReceiptCard } from './BrandedReceiptCard';
import {
  DeliveryLocationPicker,
  type SelectedDeliveryLocation,
} from './DeliveryLocationPicker';

export interface CartEntry {
  campaign: Campaign;
  quantity: number;
}

interface StoreCartDrawerProps {
  org: PublicOrganization;
  entries: CartEntry[];
  shareUrl: string;
  onUpdateQty: (campaignId: string, nextQty: number) => void;
  onClearCart: () => void;
  onOrderPaid: () => void;
  onClose: () => void;
}

export function getProductStockLeft(camp: Campaign): number | null {
  if (camp.itemType !== 'product' || typeof camp.stockQuantity !== 'number') return null;
  if (typeof camp.stockRemaining === 'number') return Math.max(0, camp.stockRemaining);
  return Math.max(0, camp.stockQuantity - (camp.stockSold || 0));
}

export function StoreCartDrawer({
  org,
  entries,
  shareUrl,
  onUpdateQty,
  onClearCart,
  onOrderPaid,
  onClose,
}: StoreCartDrawerProps) {
  const brandHex = normalizeBrandHex(org.brandColor);
  const brandCtaText = getContrastTextColor(brandHex);

  const allowPickup = useMemo(() => {
    if (org.storePickupEnabled === false) return false;
    return entries.every((e) => e.campaign.allowPickup !== false);
  }, [org.storePickupEnabled, entries]);

  const allowDelivery = useMemo(() => {
    if (org.storeDeliveryEnabled === false) return false;
    return entries.every((e) => e.campaign.allowDelivery !== false);
  }, [org.storeDeliveryEnabled, entries]);

  const [fulfillmentMode, setFulfillmentMode] = useState<FulfillmentMode>(
    allowDelivery ? 'delivery' : 'pickup'
  );
  const [location, setLocation] = useState<SelectedDeliveryLocation>({
    county: '',
    locationDetail: '',
    address: '',
  });
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTx, setActiveTx] = useState<Transaction | null>(null);
  const [stkMessage, setStkMessage] = useState('');
  const [waDetail, setWaDetail] = useState('');

  useEffect(() => {
    if (fulfillmentMode === 'delivery' && !allowDelivery && allowPickup) {
      setFulfillmentMode('pickup');
    } else if (fulfillmentMode === 'pickup' && !allowPickup && allowDelivery) {
      setFulfillmentMode('delivery');
    }
  }, [allowDelivery, allowPickup, fulfillmentMode]);

  useEffect(() => {
    if (!activeTx || activeTx.status !== 'pending' || activeTx.mode === 'sandbox') return;
    let polls = 0;
    const timer = window.setInterval(() => {
      polls += 1;
      if (polls > 25) {
        window.clearInterval(timer);
        return;
      }
      fetchPaymentStatus(activeTx.id)
        .then((res) => {
          if (res.transaction.status !== 'pending') {
            setActiveTx(res.transaction);
            if (res.transaction.status === 'paid') {
              onOrderPaid();
              onClearCart();
            }
          }
        })
        .catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeTx, onOrderPaid, onClearCart]);

  const subtotalKes = entries.reduce(
    (sum, e) => sum + Math.round(e.campaign.unitAmountKes || 0) * e.quantity,
    0
  );
  const deliveryFeeKes =
    fulfillmentMode === 'delivery' ? Math.max(0, Math.round(org.storeDeliveryFeeKes ?? 0)) : 0;
  const totalKes = subtotalKes + deliveryFeeKes;
  const fallbackCampaign = entries[0]?.campaign;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (entries.length === 0) {
      setError('Add at least one product to your bag first.');
      return;
    }
    if (!allowPickup && !allowDelivery) {
      setError('Pickup and delivery are currently unavailable for these items.');
      return;
    }
    if (fulfillmentMode === 'delivery' && (!location.county.trim() || location.locationDetail.trim().length < 2)) {
      setError('Select your county and enter your town, estate, or landmark for delivery.');
      return;
    }
    if (!isValidKenyanPhone(payerPhone)) {
      setError('Enter a valid Kenyan M-Pesa phone number (07XX or 01XX).');
      return;
    }

    setBusy(true);
    try {
      const res = await initiatePublicPayment({
        orgSlug: org.slug,
        orderItems: entries.map((item) => ({
          campaignId: item.campaign.id,
          quantity: item.quantity,
        })),
        fulfillmentMode,
        ...(fulfillmentMode === 'delivery'
          ? {
              deliveryAddress: location.address.trim(),
              deliveryLat: location.lat,
              deliveryLng: location.lng,
            }
          : {}),
        deliveryNotes: deliveryNotes.trim() || undefined,
        payerName: payerName.trim() || 'Customer',
        payerPhone,
      });
      setActiveTx(res.transaction);
      setStkMessage(res.stk.message);
      if (res.whatsappDetail) setWaDetail(res.whatsappDetail);
      if (res.transaction.status === 'paid') {
        onOrderPaid();
        onClearCart();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start M-Pesa checkout.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSandbox = async () => {
    if (!activeTx) return;
    setBusy(true);
    setError(null);
    try {
      const res = await confirmSandboxPayment(activeTx.id);
      setActiveTx(res.transaction);
      setWaDetail(res.whatsappDetail || '');
      if (res.transaction.status === 'paid') {
        onOrderPaid();
        onClearCart();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment confirmation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#070B19]/70 backdrop-blur-xs flex justify-end animate-ft-fade"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#0B1122] text-white border-l border-slate-800 h-full flex flex-col shadow-2xl"
      >
        <div className="shrink-0 px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShoppingBag className="w-5 h-5 shrink-0" style={{ color: brandHex }} />
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold truncate">
                {activeTx?.status === 'paid' ? 'Order Confirmed' : 'Your Order Bag'}
              </h3>
              <p className="text-xs text-slate-400 truncate">{org.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTx?.status === 'paid' && fallbackCampaign ? (
            <BrandedReceiptCard
              org={org}
              campaign={fallbackCampaign}
              tx={activeTx}
              tickets={[]}
              shareUrl={shareUrl}
              waDetail={waDetail}
              onDone={onClose}
            />
          ) : activeTx?.status === 'pending' ? (
            <div className="py-8 text-center space-y-4">
              <div className="relative w-16 h-16 mx-auto">
                <div className="w-16 h-16 rounded-full bg-teal-500/15 flex items-center justify-center">
                  <Smartphone className="w-7 h-7 text-teal-400" />
                </div>
                <span className="absolute inset-0 rounded-full border-2 border-teal-400/40 animate-ft-ring" />
              </div>
              <div className="space-y-1">
                <h4 className="font-display text-xl font-bold">Check your phone</h4>
                <p className="text-sm text-slate-300">{stkMessage}</p>
                <p className="font-mono-num text-xs text-slate-400 pt-1">
                  Ref: {activeTx.reference} · {formatKes(activeTx.grossAmountKes)}
                </p>
              </div>
              {error && (
                <p className="text-xs text-rose-300 bg-rose-950/50 border border-rose-800 rounded-xl p-2.5">
                  {error}
                </p>
              )}
              {activeTx.mode === 'sandbox' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmSandbox}
                  className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Confirming Order...' : 'Simulate M-Pesa PIN Confirmation'}
                </button>
              )}
            </div>
          ) : activeTx?.status === 'failed' ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-rose-500/15 text-rose-400 flex items-center justify-center">
                <X className="w-7 h-7" />
              </div>
              <div>
                <h4 className="font-display text-xl font-bold">Payment Not Completed</h4>
                <p className="text-sm text-slate-300 mt-1">
                  {activeTx.failureReason || 'The M-Pesa prompt was cancelled or timed out.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTx(null);
                  setError(null);
                }}
                className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
              >
                Try Checkout Again
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <ShoppingBag className="w-8 h-8 mx-auto text-slate-600" />
              <p className="text-sm font-medium text-slate-300">Your bag is empty</p>
              <p className="text-xs text-slate-500">Add products from the catalog to place an order.</p>
            </div>
          ) : (
            <form onSubmit={handleCheckout} className="space-y-5">
              {/* Bag Items */}
              <ul className="divide-y divide-slate-800 border-b border-slate-800">
                {entries.map(({ campaign, quantity }) => {
                  const left = getProductStockLeft(campaign);
                  const maxAllowed = left !== null ? Math.min(50, left) : 50;
                  return (
                    <li key={campaign.id} className="py-3 flex items-center gap-3">
                      <img
                        src={campaign.imageUrls?.[0] || campaign.imageUrl}
                        alt={campaign.title}
                        className="w-14 h-14 rounded-xl object-cover bg-slate-800 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-white truncate">{campaign.title}</p>
                        <p className="font-mono-num text-xs text-slate-400">
                          {formatKes(campaign.unitAmountKes)} each
                        </p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <button
                            type="button"
                            aria-label={`Decrease quantity for ${campaign.title}`}
                            onClick={() => onUpdateQty(campaign.id, quantity - 1)}
                            className="w-7 h-7 rounded-lg border border-slate-700 bg-slate-900 flex items-center justify-center hover:bg-slate-800 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono-num text-xs font-bold w-6 text-center">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity for ${campaign.title}`}
                            disabled={quantity >= maxAllowed}
                            onClick={() => onUpdateQty(campaign.id, quantity + 1)}
                            className="w-7 h-7 rounded-lg border border-slate-700 bg-slate-900 flex items-center justify-center hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${campaign.title}`}
                            onClick={() => onUpdateQty(campaign.id, 0)}
                            className="ml-auto p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="font-mono-num text-sm font-bold text-white shrink-0">
                        {formatKes(campaign.unitAmountKes * quantity)}
                      </p>
                    </li>
                  );
                })}
              </ul>

              {/* Pickup vs Delivery */}
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-300">
                  Fulfillment
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!allowPickup}
                    onClick={() => setFulfillmentMode('pickup')}
                    className={`px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-40 ${
                      fulfillmentMode === 'pickup'
                        ? 'border-teal-400 bg-teal-500/12 text-white'
                        : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Package className="w-3.5 h-3.5 text-teal-400" />
                      Pickup
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">Free · collect in store</p>
                  </button>
                  <button
                    type="button"
                    disabled={!allowDelivery}
                    onClick={() => setFulfillmentMode('delivery')}
                    className={`px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-40 ${
                      fulfillmentMode === 'delivery'
                        ? 'border-teal-400 bg-teal-500/12 text-white'
                        : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Truck className="w-3.5 h-3.5 text-teal-400" />
                      Delivery
                    </div>
                    <p className="font-mono-num text-[11px] text-slate-400 mt-0.5">
                      {(org.storeDeliveryFeeKes ?? 0) === 0
                        ? 'Free delivery'
                        : formatKes(org.storeDeliveryFeeKes ?? 0)}
                    </p>
                  </button>
                </div>

                {fulfillmentMode === 'pickup' ? (
                  <div className="rounded-xl bg-slate-900/70 border border-slate-800 px-3.5 py-2.5 text-xs text-slate-300 space-y-0.5">
                    <p className="font-semibold text-white">
                      {org.storePickupAddress || `${org.name} (${org.location})`}
                    </p>
                    {org.storePickupHours && (
                      <p className="text-slate-400">Hours: {org.storePickupHours}</p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <DeliveryLocationPicker
                      value={location}
                      onChange={setLocation}
                      deliveryArea={org.storeDeliveryArea}
                    />
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Rider note / landmark (optional)
                      </label>
                      <input
                        type="text"
                        value={deliveryNotes}
                        onChange={(e) => setDeliveryNotes(e.target.value)}
                        placeholder="e.g. Call at the blue gate, 2nd floor"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Customer Contact */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    M-Pesa Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    placeholder="0712 345 678"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950/70 border border-slate-700 font-mono-num text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    placeholder="Full name for your receipt"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950/70 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
                  />
                </div>
              </div>

              {/* Totals */}
              <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 space-y-2 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Subtotal</span>
                  <span className="font-mono-num">{formatKes(subtotalKes)}</span>
                </div>
                {fulfillmentMode === 'delivery' && (
                  <div className="flex justify-between text-slate-400">
                    <span>Delivery fee</span>
                    <span className="font-mono-num">
                      {deliveryFeeKes === 0 ? 'Free' : formatKes(deliveryFeeKes)}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-800 flex justify-between text-sm font-bold text-white">
                  <span>Total</span>
                  <span className="font-mono-num">{formatKes(totalKes)}</span>
                </div>
              </div>

              {error && (
                <p className="text-xs text-rose-300 bg-rose-950/50 border border-rose-800 rounded-xl p-2.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: brandHex, color: brandCtaText }}
              >
                <Smartphone className="w-4 h-4" />
                {busy ? 'Sending M-Pesa prompt...' : `Pay ${formatKes(totalKes)} via M-Pesa`}
              </button>
              <p className="text-center text-[11px] text-slate-500">
                Direct to {org.destination.type === 'paybill' ? 'Paybill' : 'Till'} {org.destination.shortCode}
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
