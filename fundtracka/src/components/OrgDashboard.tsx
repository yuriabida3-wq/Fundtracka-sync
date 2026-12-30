import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Church,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Palette,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Rocket,
  ScanLine,
  Scissors,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Tag,
  Ticket,
  Trash2,
  Truck,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  addExpenseApi,
  addTeamMemberApi,
  deleteCampaignApi,
  deleteExpenseApi,
  fetchDashboardNagatoSetupStatusApi,
  fetchDashboardOverview,
  fetchPaymentStatus,
  logoutOrg,
  payOrgPlanApi,
  previewCouponApi,
  removeTeamMemberApi,
  saveCampaignApi,
  setOrgToken,
  startDashboardNagatoSetupApi,
  topUpWalletApi,
  updateMemberPermissionsApi,
  updateOrderFulfillmentApi,
  updateOrgDestinationApi,
  updateOrgSettingsApi,
  uploadCampaignImageApi,
} from '../services/api';
import type {
  Campaign,
  CampaignItemType,
  CouponEvaluation,
  DestinationType,
  EventTicket,
  ExpenseRecord,
  FulfillmentStatus,
  MemberPermissions,
  MemberRole,
  Organization,
  OrgUser,
  PlanType,
  PlatformSettings,
  PublicLinkStyle,
  Transaction,
  WalletLedgerEntry,
  WhatsAppLogEntry,
} from '../types/fundtracka';
import { BRAND_COLOR_PRESETS, COVER_BANNER_PRESETS } from '../utils/brandTheme';
import { formatKes } from '../utils/fees';
import { compressImageForUpload } from '../utils/imageCompress';
import { downloadFundReportPdf } from '../utils/pdfReport';
import { DoorCamScanner } from './DoorCamScanner';
import { PublicLinkPreview } from './PublicLinkPreview';
import { QrPosterCard } from './QrCodePoster';
import type { AppRoute } from './TopBar';

interface OrgDashboardProps {
  currentUser: OrgUser;
  onSignedOut: () => void;
  onNavigate: (route: AppRoute) => void;
}

type DashTab =
  | 'setup'
  | 'overview'
  | 'campaigns'
  | 'scanner'
  | 'expenses'
  | 'transactions'
  | 'wallet'
  | 'team'
  | 'settings';

interface ActionPreset {
  key: string;
  title: string;
  examples: string;
  icon: typeof Scissors;
  orgCategory: Organization['category'];
  itemType: CampaignItemType;
  pricingMode: 'fixed' | 'flexible';
  defaultTitle: string;
  defaultCategoryLabel: string;
  defaultAmount: number;
  defaultGoal: number;
  defaultSummary: string;
  defaultImage: string;
  defaultPrompt: string;
}

const ACTION_PRESETS: ActionPreset[] = [
  {
    key: 'bookings',
    title: 'Bookings & Deposits',
    examples: 'Examples: Salons, barbershops, clinics, coaches, studios',
    icon: Scissors,
    orgCategory: 'business',
    itemType: 'collection',
    pricingMode: 'fixed',
    defaultTitle: 'Booking Deposit',
    defaultCategoryLabel: 'Bookings',
    defaultAmount: 1000,
    defaultGoal: 0,
    defaultSummary: 'Pay your booking deposit via M-Pesa to confirm your appointment.',
    defaultImage: '/images/hero-qr.jpg',
    defaultPrompt: 'Service / Preferred Time',
  },
  {
    key: 'orders',
    title: 'Online Store & Products',
    examples: 'Examples: Retail shops, boutiques, pharmacies, eateries',
    icon: ShoppingBag,
    orgCategory: 'business',
    itemType: 'product',
    pricingMode: 'fixed',
    defaultTitle: 'Featured Product',
    defaultCategoryLabel: 'Shop',
    defaultAmount: 1500,
    defaultGoal: 0,
    defaultSummary: 'Order online with pickup or delivery (choose county and enter your location).',
    defaultImage: '/images/hero-qr.jpg',
    defaultPrompt: 'Size / Color / Order Note (optional)',
  },
  {
    key: 'rent',
    title: 'Rent & Unit Collections',
    examples: 'Examples: Apartments, estates, hostels, market stalls, parking',
    icon: Building2,
    orgCategory: 'landlord',
    itemType: 'unit_rent',
    pricingMode: 'fixed',
    defaultTitle: 'Monthly Rent',
    defaultCategoryLabel: 'Monthly Rent',
    defaultAmount: 15000,
    defaultGoal: 0,
    defaultSummary: 'Select your door or unit number to pay rent directly via M-Pesa.',
    defaultImage: '/images/landlord-apartments.jpg',
    defaultPrompt: 'House / Unit Number',
  },
  {
    key: 'offerings',
    title: 'Offerings, Tithes & Drives',
    examples: 'Examples: Churches, ministries, chamas, community funds',
    icon: Church,
    orgCategory: 'church',
    itemType: 'collection',
    pricingMode: 'flexible',
    defaultTitle: 'Offerings & Support Fund',
    defaultCategoryLabel: 'Offerings & Funds',
    defaultAmount: 1000,
    defaultGoal: 250000,
    defaultSummary: 'Give any amount directly to our account with clear progress tracking.',
    defaultImage: '/images/church-project.jpg',
    defaultPrompt: 'Member / Group Note (optional)',
  },
  {
    key: 'tickets',
    title: 'Event Tickets & Passes',
    examples: 'Examples: Concerts, galas, conferences, workshops, trips',
    icon: Ticket,
    orgCategory: 'event',
    itemType: 'ticket',
    pricingMode: 'fixed',
    defaultTitle: 'Event Pass Ticket',
    defaultCategoryLabel: 'Event Ticket',
    defaultAmount: 1000,
    defaultGoal: 0,
    defaultSummary: 'Reserve your spot and receive a scannable single-use QR pass.',
    defaultImage: '/images/event-gathering.jpg',
    defaultPrompt: 'Guest Name / Pass Note',
  },
  {
    key: 'invoices',
    title: 'Invoices, Fees & Retainers',
    examples: 'Examples: Freelancers, schools, colleges, agencies, contractors',
    icon: Briefcase,
    orgCategory: 'business',
    itemType: 'collection',
    pricingMode: 'flexible',
    defaultTitle: 'Invoice / Fee Payment',
    defaultCategoryLabel: 'Fees & Invoices',
    defaultAmount: 3000,
    defaultGoal: 0,
    defaultSummary: 'Clear an open invoice, school fee, or deposit via M-Pesa.',
    defaultImage: '/images/hero-qr.jpg',
    defaultPrompt: 'Invoice / Student Ref',
  },
];

const EXPENSE_CATEGORIES = [
  'Materials & Supplies',
  'Utilities & Rent',
  'Transport & Logistics',
  'Staff & Stipends',
  'Marketing & Printing',
  'Maintenance',
  'Other',
];

function computeFallbackPermissions(user: OrgUser): MemberPermissions {
  if (user.permissions) {
    return {
      ...user.permissions,
      scanTickets: Boolean(user.permissions.scanTickets),
    };
  }
  if (user.role === 'owner' || user.role === 'director') {
    return {
      readOnly: false,
      manageCampaigns: true,
      recordExpenses: true,
      exportReports: true,
      manageWallet: true,
      manageTeam: true,
      scanTickets: true,
    };
  }
  if (user.role === 'treasurer') {
    return {
      readOnly: false,
      manageCampaigns: true,
      recordExpenses: true,
      exportReports: true,
      manageWallet: false,
      manageTeam: false,
      scanTickets: false,
    };
  }
  if (user.role === 'scanner') {
    return {
      readOnly: false,
      manageCampaigns: false,
      recordExpenses: false,
      exportReports: false,
      manageWallet: false,
      manageTeam: false,
      scanTickets: true,
    };
  }
  return {
    readOnly: true,
    manageCampaigns: false,
    recordExpenses: false,
    exportReports: true,
    manageWallet: false,
    manageTeam: false,
    scanTickets: false,
  };
}

export function OrgDashboard({ currentUser, onSignedOut, onNavigate }: OrgDashboardProps) {
  const [tab, setTab] = useState<DashTab>(currentUser.role === 'scanner' ? 'scanner' : 'overview');
  const [org, setOrg] = useState<Organization | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [tickets, setTickets] = useState<EventTicket[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [ledger, setLedger] = useState<WalletLedgerEntry[]>([]);
  const [waLogs, setWaLogs] = useState<WhatsAppLogEntry[]>([]);
  const [team, setTeam] = useState<OrgUser[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorIsAuth, setLoadErrorIsAuth] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Filters & modals
  const [txSearch, setTxSearch] = useState('');
  const [txCampaignFilter, setTxCampaignFilter] = useState('all');
  const [qrModalCamp, setQrModalCamp] = useState<Campaign | null | undefined>(undefined);

  // Campaign editor
  const [editingCamp, setEditingCamp] = useState<Partial<Campaign> | null>(null);
  const [unitsDraftText, setUnitsDraftText] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);

  // Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [expAmount, setExpAmount] = useState(1500);
  const [expVendor, setExpVendor] = useState('');
  const [expRef, setExpRef] = useState('');
  const [expCampaignId, setExpCampaignId] = useState('');
  const [expNote, setExpNote] = useState('');

  // Wallet topup
  const [topupAmount, setTopupAmount] = useState(1000);
  const [topupPhone, setTopupPhone] = useState('');
  const [topupTxId, setTopupTxId] = useState<string | null>(null);
  const [topupError, setTopupError] = useState<string | null>(null);
  const [togglingWa, setTogglingWa] = useState(false);

  // Package & Plan billing
  const [planChoice, setPlanChoice] = useState<PlanType>('monthly_1200');
  const [planBillingCycle, setPlanBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [planPhone, setPlanPhone] = useState('');
  const [planTxId, setPlanTxId] = useState<string | null>(null);
  const [planPayError, setPlanPayError] = useState<string | null>(null);

  // Team invite
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<MemberRole>('treasurer');
  const [newMemberPass, setNewMemberPass] = useState('team1234');

  // Settings & link customization drafts
  const [waEnabledDraft, setWaEnabledDraft] = useState(true);
  const [waTemplateDraft, setWaTemplateDraft] = useState('');
  const [showPublicTotalsDraft, setShowPublicTotalsDraft] = useState(false);
  const [showPublicExpensesDraft, setShowPublicExpensesDraft] = useState(false);
  const [destTypeDraft, setDestTypeDraft] = useState<DestinationType>('till');
  const [destShortCodeDraft, setDestShortCodeDraft] = useState('');
  const [destAccountDraft, setDestAccountDraft] = useState('');
  const [destNameDraft, setDestNameDraft] = useState('');
  const [brandColorDraft, setBrandColorDraft] = useState('#2563EB');
  const [heroImageDraft, setHeroImageDraft] = useState('');
  const [linkStyleDraft, setLinkStyleDraft] = useState<PublicLinkStyle>('classic');
  const [taglineDraft, setTaglineDraft] = useState('');
  const [locationDraft, setLocationDraft] = useState('');
  const [uploadingHeroBanner, setUploadingHeroBanner] = useState(false);
  const [savingAppearance, setSavingAppearance] = useState(false);
  const [storePickupEnabledDraft, setStorePickupEnabledDraft] = useState(true);
  const [storePickupAddressDraft, setStorePickupAddressDraft] = useState('');
  const [storePickupHoursDraft, setStorePickupHoursDraft] = useState('');
  const [storeDeliveryEnabledDraft, setStoreDeliveryEnabledDraft] = useState(true);
  const [storeDeliveryFeeDraft, setStoreDeliveryFeeDraft] = useState(0);
  const [storeDeliveryAreaDraft, setStoreDeliveryAreaDraft] = useState('');
  const [savingFulfillmentId, setSavingFulfillmentId] = useState<string | null>(null);

  // Public link preview & coupon state
  const [showLinkPreview, setShowLinkPreview] = useState(false);
  const [couponCodeDraft, setCouponCodeDraft] = useState('');
  const [couponEval, setCouponEval] = useState<CouponEvaluation | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);

  const [initialTabPicked, setInitialTabPicked] = useState(false);

  // Setup tab state
  const [setupActionKey, setSetupActionKey] = useState<string>('');
  const [setupItemTitle, setSetupItemTitle] = useState('');
  const [setupItemSummary, setSetupItemSummary] = useState('');
  const [setupItemDescription, setSetupItemDescription] = useState('');
  const [setupItemMode, setSetupItemMode] = useState<'fixed' | 'flexible'>('fixed');
  const [setupItemAmount, setSetupItemAmount] = useState(1000);
  const [setupItemGoal, setSetupItemGoal] = useState(0);
  const [setupItemCapacity, setSetupItemCapacity] = useState<number | ''>(200);
  const [setupEventDateIso, setSetupEventDateIso] = useState('');
  const [setupEventVenue, setSetupEventVenue] = useState('');
  const [setupListedPublicEvents, setSetupListedPublicEvents] = useState(true);
  const [setupItemType, setSetupItemType] = useState<CampaignItemType>('collection');
  const [setupItemCategoryLabel, setSetupItemCategoryLabel] = useState('Collection');
  const [setupItemImage, setSetupItemImage] = useState('/images/hero-qr.jpg');
  const [setupItemImages, setSetupItemImages] = useState<string[]>([]);
  const [setupItemPrompt, setSetupItemPrompt] = useState('Reference Note (optional)');
  const [setupUnitsText, setSetupUnitsText] = useState('A-101, A-102, B-201, B-202');
  const [setupItemBusy, setSetupItemBusy] = useState(false);
  const [uploadingSetupImg, setUploadingSetupImg] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [nagatoSetup, setNagatoSetup] = useState<{
    configured?: boolean;
    has_mpesa: boolean;
    channel_id: number | null;
  } | null>(null);
  const [launchingWizard, setLaunchingWizard] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 3200);
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    setLoadErrorIsAuth(false);
    try {
      const res = await fetchDashboardOverview();
      if (!res?.organization) {
        throw new Error('Could not load your organization workspace.');
      }
      const dest = res.organization.destination || {
        type: 'till' as DestinationType,
        providerName: 'Safaricom M-Pesa',
        shortCode: '',
        accountName: res.organization.name,
        channelStatus: 'pending' as const,
      };
      setOrg(res.organization);
      setCampaigns(res.campaigns || []);
      setTickets(res.tickets || []);
      setExpenses(res.expenses || []);
      setTransactions(res.transactions || []);
      setLedger(res.ledger || []);
      setWaLogs(res.whatsappLogs || []);
      setTeam(res.team || []);
      setSettings(res.settings);
      setWaEnabledDraft(Boolean(res.organization.whatsappEnabled));
      setWaTemplateDraft(res.organization.whatsappTemplate || '');
      setShowPublicTotalsDraft(Boolean(res.organization.showPublicTotals));
      setShowPublicExpensesDraft(Boolean(res.organization.showPublicExpenses));
      setDestTypeDraft(dest.type === 'paybill' ? 'paybill' : 'till');
      setDestShortCodeDraft(dest.shortCode || '');
      setDestAccountDraft(dest.accountNumber || '');
      setDestNameDraft(dest.accountName || res.organization.name);
      setBrandColorDraft(res.organization.brandColor || '#2563EB');
      setHeroImageDraft(res.organization.heroImageUrl || '');
      setLinkStyleDraft(res.organization.linkStyle || 'classic');
      setTaglineDraft(res.organization.tagline || '');
      setLocationDraft(res.organization.location || '');
      setStorePickupEnabledDraft(res.organization.storePickupEnabled ?? true);
      setStorePickupAddressDraft(res.organization.storePickupAddress || '');
      setStorePickupHoursDraft(res.organization.storePickupHours || '');
      setStoreDeliveryEnabledDraft(res.organization.storeDeliveryEnabled ?? true);
      setStoreDeliveryFeeDraft(res.organization.storeDeliveryFeeKes ?? 0);
      setStoreDeliveryAreaDraft(res.organization.storeDeliveryArea || '');
      setPlanChoice(res.organization.planType || 'monthly_1200');

      if (!initialTabPicked) {
        setInitialTabPicked(true);
        const orgTrialActive =
          res.organization.planStatus === 'trial' &&
          Boolean(res.organization.trialEndsAtMs && res.organization.trialEndsAtMs > Date.now());
        const isUnlocked = res.organization.planStatus === 'active' || orgTrialActive;
        const needsSetup = !(dest.shortCode || '').trim() || !isUnlocked;
        if (!isUnlocked || (currentUser.role !== 'scanner' && needsSetup)) {
          setTab('setup');
        }
      }
      if (!setupActionKey && (res.campaigns || []).length === 0 && !setupItemTitle) {
        const defaultPreset = ACTION_PRESETS[0];
        setSetupActionKey(defaultPreset.key);
        setSetupItemTitle(defaultPreset.defaultTitle);
        setSetupItemSummary(defaultPreset.defaultSummary);
        setSetupItemMode(defaultPreset.pricingMode);
        setSetupItemAmount(defaultPreset.defaultAmount);
        setSetupItemGoal(defaultPreset.defaultGoal);
        setSetupItemType(defaultPreset.itemType);
        setSetupItemCategoryLabel(defaultPreset.defaultCategoryLabel);
        setSetupItemImage(defaultPreset.defaultImage);
        setSetupItemPrompt(defaultPreset.defaultPrompt);
      }
      if (currentUser.role === 'owner' || currentUser.role === 'director') {
        void fetchDashboardNagatoSetupStatusApi()
          .then((s) => setNagatoSetup(s))
          .catch(() => undefined);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load dashboard.';
      const isAuthErr = /sign in|session expired|unauthorized|token|authentication/i.test(msg);
      setLoadError(msg);
      setLoadErrorIsAuth(isAuthErr);
      showToast(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const myMember = team.find((m) => m.id === currentUser.id) || currentUser;
  const myPerms = computeFallbackPermissions(myMember);
  const isOwner = currentUser.role === 'owner';
  const canManageTeam = isOwner || (!myPerms.readOnly && myPerms.manageTeam);
  const canManageCampaigns = isOwner || (!myPerms.readOnly && myPerms.manageCampaigns);
  const canRecordExpenses = isOwner || (!myPerms.readOnly && myPerms.recordExpenses);
  const canManageWallet = isOwner || (!myPerms.readOnly && myPerms.manageWallet);
  const canExportReports = isOwner || myPerms.exportReports;
  const canScanTickets = isOwner || (!myPerms.readOnly && myPerms.scanTickets);
  const canEditSettings = isOwner || currentUser.role === 'director' || (!myPerms.readOnly && myPerms.manageWallet);
  const canEditDestination = isOwner || currentUser.role === 'director';

  const customerTxs = useMemo(
    () => transactions.filter((t) => !t.kind || t.kind === 'campaign_payment'),
    [transactions]
  );
  const paidTxs = useMemo(() => customerTxs.filter((t) => t.status === 'paid'), [customerTxs]);
  const totalRaised = useMemo(
    () => paidTxs.reduce((s, t) => s + t.grossAmountKes, 0),
    [paidTxs]
  );
  const totalExpenses = useMemo(
    () => expenses.reduce((s, e) => s + e.amountKes, 0),
    [expenses]
  );
  const netBalance = totalRaised - totalExpenses;
  const totalGoal = useMemo(
    () => campaigns.reduce((s, c) => s + (c.goalAmountKes || 0), 0),
    [campaigns]
  );
  const goalPct = totalGoal > 0 ? Math.min(100, Math.round((totalRaised / totalGoal) * 100)) : 0;
  const totalWalletFees = useMemo(
    () => paidTxs.reduce((s, t) => s + t.totalWalletFeeKes, 0),
    [paidTxs]
  );

  const filteredTxs = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return customerTxs.filter((t) => {
      if (txCampaignFilter === '__orders__') {
        if (!t.isProductOrder) return false;
      } else if (txCampaignFilter !== 'all' && t.campaignId !== txCampaignFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (t.payerName || '').toLowerCase().includes(q) ||
        (t.payerPhone || '').includes(q) ||
        (t.mpesaReceipt || '').toLowerCase().includes(q) ||
        (t.unitRef || '').toLowerCase().includes(q) ||
        (t.deliveryAddress || '').toLowerCase().includes(q) ||
        (t.campaignTitle || '').toLowerCase().includes(q)
      );
    });
  }, [customerTxs, txSearch, txCampaignFilter]);

  const exportCsv = () => {
    const headers = [
      'Type',
      'Date',
      'Category / Campaign',
      'Party / Payer',
      'Phone / Vendor',
      'Reference',
      'Amount KES',
      'Channel Fee KES',
      'Status',
    ];
    const txRows = filteredTxs.map((t) => [
      'INCOME',
      new Date(t.createdAtMs).toISOString().slice(0, 16).replace('T', ' '),
      `"${(t.campaignTitle || '').replaceAll('"', '""')}"`,
      `"${(t.payerName || '').replaceAll('"', '""')}"`,
      t.payerPhone || '',
      t.mpesaReceipt || t.reference,
      t.grossAmountKes,
      t.totalWalletFeeKes,
      t.status,
    ]);
    const expRows = expenses.map((e) => [
      'EXPENSE',
      new Date(e.incurredAtMs || e.createdAtMs).toISOString().slice(0, 16).replace('T', ' '),
      `"${(e.category || 'Expense').replaceAll('"', '""')}"`,
      `"${e.title.replaceAll('"', '""')}"`,
      `"${(e.vendorName || '').replaceAll('"', '""')}"`,
      e.receiptRef || '',
      -Math.abs(e.amountKes),
      0,
      'recorded',
    ]);
    const summaryRow = ['SUMMARY', '', 'Net Remaining (Income - Expenses)', '', '', '', netBalance, totalWalletFees, ''];
    const csv = [headers.join(','), ...txRows.map((r) => r.join(',')), ...expRows.map((r) => r.join(',')), summaryRow.join(',')].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fundtracka-${org?.slug || 'report'}-full-ledger.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Full income, expense & net balance CSV exported.');
  };

  const handleExportPdf = async () => {
    if (!org) return;
    setExportingPdf(true);
    try {
      const selectedCamp =
        txCampaignFilter === 'all' ? undefined : campaigns.find((c) => c.id === txCampaignFilter);
      const filterParts = [
        selectedCamp ? selectedCamp.title : 'All items',
        txSearch.trim() ? `Search: "${txSearch.trim()}"` : '',
      ].filter(Boolean);
      await downloadFundReportPdf({
        org,
        transactions: filteredTxs,
        expenses,
        totalRaised,
        totalExpenses,
        netBalance,
        totalWalletFees,
        filterLabel: filterParts.join(' · '),
      });
      showToast('Branded PDF report downloaded.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate PDF report.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCamp?.title) return;
    try {
      const parsedUnits =
        editingCamp.itemType === 'unit_rent'
          ? unitsDraftText
              .split(/[\n,]+/)
              .map((u) => u.trim())
              .filter(Boolean)
          : editingCamp.unitsList;
      const cleanImages = Array.from(
        new Set(
          (editingCamp.imageUrls && editingCamp.imageUrls.length > 0
            ? editingCamp.imageUrls
            : editingCamp.imageUrl
            ? [editingCamp.imageUrl]
            : []
          )
            .map((u) => String(u || '').trim())
            .filter(Boolean)
        )
      ).slice(0, 3);
      const coverUrl = cleanImages[0] || editingCamp.imageUrl || '/images/hero-qr.jpg';
      await saveCampaignApi({
        ...editingCamp,
        title: editingCamp.title,
        imageUrl: coverUrl,
        imageUrls: cleanImages.length > 0 ? cleanImages : [coverUrl],
        unitsList: parsedUnits,
      });
      setEditingCamp(null);
      setUnitsDraftText('');
      await loadData();
      showToast('Payment link saved & published.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save item.');
    }
  };

  const handleLogoUpload = async (file: File) => {
    setUploadingLogo(true);
    try {
      const compressed = await compressImageForUpload(file, 480, 0.85);
      const uploaded = await uploadCampaignImageApi(compressed.mimeType, compressed.base64);
      const res = await updateOrgSettingsApi({ logoUrl: uploaded.url });
      setOrg(res.organization);
      const afterKb = Math.max(1, Math.round(compressed.compressedBytes / 1024));
      showToast(`Logo updated (${afterKb} KB) — now shown on receipts, QR posters & PDFs.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    setUploadingLogo(true);
    try {
      const res = await updateOrgSettingsApi({ logoUrl: '' });
      setOrg(res.organization);
      showToast('Logo removed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleHeroBannerUpload = async (file: File) => {
    setUploadingHeroBanner(true);
    try {
      const compressed = await compressImageForUpload(file, 1400, 0.8);
      const uploaded = await uploadCampaignImageApi(compressed.mimeType, compressed.base64);
      setHeroImageDraft(uploaded.url);
      const res = await updateOrgSettingsApi({ heroImageUrl: uploaded.url });
      setOrg(res.organization);
      showToast('Cover banner uploaded and applied to your public payment link.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cover banner upload failed.');
    } finally {
      setUploadingHeroBanner(false);
    }
  };

  const handleSaveAppearance = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canEditSettings) return;
    setSavingAppearance(true);
    try {
      const res = await updateOrgSettingsApi({
        brandColor: brandColorDraft,
        heroImageUrl: heroImageDraft.trim(),
        linkStyle: linkStyleDraft,
        tagline: taglineDraft.trim(),
        location: locationDraft.trim(),
        showPublicTotals: showPublicTotalsDraft,
        showPublicExpenses: showPublicTotalsDraft ? showPublicExpensesDraft : false,
      });
      setOrg(res.organization);
      showToast('Public payment link appearance & privacy saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save link customization.');
    } finally {
      setSavingAppearance(false);
    }
  };

  const getEditingImages = (camp: Partial<Campaign> | null): string[] => {
    if (!camp) return [];
    const list = camp.imageUrls && camp.imageUrls.length > 0 ? camp.imageUrls : camp.imageUrl ? [camp.imageUrl] : [];
    return Array.from(new Set(list.map((u) => String(u || '').trim()).filter(Boolean))).slice(0, 3);
  };

  const handlePhotoUploadBatch = async (files: FileList, target: 'setup' | 'edit') => {
    const current = target === 'setup' ? setupItemImages : getEditingImages(editingCamp);
    const remainingSlots = 3 - current.length;
    if (remainingSlots <= 0) {
      showToast('Maximum 3 images per item. Remove one to upload another.');
      return;
    }
    const picked = Array.from(files).slice(0, remainingSlots);
    const skippedCount = files.length - picked.length;
    if (target === 'setup') setUploadingSetupImg(true);
    else setUploadingImg(true);
    try {
      const newUrls: string[] = [];
      let totalOrig = 0;
      let totalComp = 0;
      for (const file of picked) {
        const compressed = await compressImageForUpload(file, 1200, 0.78);
        const uploaded = await uploadCampaignImageApi(compressed.mimeType, compressed.base64);
        newUrls.push(uploaded.url);
        totalOrig += compressed.originalBytes;
        totalComp += compressed.compressedBytes;
      }
      if (target === 'setup') {
        setSetupItemImages((prev) => {
          const next = Array.from(new Set([...prev, ...newUrls])).slice(0, 3);
          if (next[0]) setSetupItemImage(next[0]);
          return next;
        });
      } else {
        setEditingCamp((prev) => {
          if (!prev) return prev;
          const prevList =
            prev.imageUrls && prev.imageUrls.length > 0 ? prev.imageUrls : prev.imageUrl ? [prev.imageUrl] : [];
          // Replace stock placeholder when first real photo is uploaded
          const isSingleDefault =
            prevList.length === 1 &&
            (prevList[0].startsWith('/images/') && !prev.id);
          const base = isSingleDefault ? [] : prevList;
          const next = Array.from(new Set([...base, ...newUrls])).slice(0, 3);
          return { ...prev, imageUrls: next, imageUrl: next[0] || prev.imageUrl };
        });
      }
      const beforeKb = Math.max(1, Math.round(totalOrig / 1024));
      const afterKb = Math.max(1, Math.round(totalComp / 1024));
      const savedPct = totalOrig > 0 ? Math.max(0, Math.round(((totalOrig - totalComp) / totalOrig) * 100)) : 0;
      const suffix = skippedCount > 0 ? ` (max 3 reached, ${skippedCount} skipped)` : '';
      showToast(
        `${newUrls.length} photo${newUrls.length === 1 ? '' : 's'} compressed: ${beforeKb.toLocaleString()} KB → ${afterKb.toLocaleString()} KB (${savedPct}% smaller)${suffix}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      if (target === 'setup') setUploadingSetupImg(false);
      else setUploadingImg(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || expAmount <= 0) return;
    try {
      await addExpenseApi({
        title: expTitle.trim(),
        category: expCategory,
        amountKes: expAmount,
        vendorName: expVendor.trim() || 'General',
        receiptRef: expRef.trim() || undefined,
        campaignId: expCampaignId || undefined,
      });
      setExpTitle('');
      setExpVendor('');
      setExpRef('');
      setExpNote('');
      setExpAmount(1500);
      await loadData();
      showToast('Expense logged and net balance updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not log expense.');
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await deleteExpenseApi(id);
      await loadData();
      showToast('Expense deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete expense.');
    }
  };

  useEffect(() => {
    if (!topupTxId) return;
    let polls = 0;
    const timer = window.setInterval(() => {
      polls += 1;
      if (polls > 25) {
        window.clearInterval(timer);
        setTopupTxId(null);
        return;
      }
      fetchPaymentStatus(topupTxId)
        .then((res) => {
          if (res.transaction.status === 'paid') {
            window.clearInterval(timer);
            setTopupTxId(null);
            void loadData();
            showToast(`Wallet credited +${formatKes(res.transaction.grossAmountKes)}.`);
          } else if (res.transaction.status === 'failed') {
            window.clearInterval(timer);
            setTopupTxId(null);
            setTopupError(res.transaction.failureReason || 'Wallet top-up was cancelled or failed.');
          }
        })
        .catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [topupTxId]);

  const handleTopUp = async () => {
    if (!Number.isFinite(topupAmount) || topupAmount < 200) {
      setTopupError('Minimum wallet top-up is KES 200.');
      return;
    }
    if (topupAmount > 100000) {
      setTopupError('Maximum single top-up is KES 100,000.');
      return;
    }
    setTopupError(null);
    try {
      const res = await topUpWalletApi(Math.round(topupAmount), topupPhone.trim() || org?.contactPhone);
      if (res.organization) setOrg(res.organization);
      if (res.mode === 'nagato' && res.transaction?.status === 'pending') {
        setTopupTxId(res.transaction.id);
        showToast(res.message || 'Check your phone to confirm the M-Pesa wallet top-up.');
      } else {
        await loadData();
        showToast(res.message || `Added ${formatKes(topupAmount)} to your service wallet.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Top-up failed.';
      setTopupError(msg);
      showToast(msg);
    }
  };

  useEffect(() => {
    if (!planTxId) return;
    let polls = 0;
    const timer = window.setInterval(() => {
      polls += 1;
      if (polls > 25) {
        window.clearInterval(timer);
        setPlanTxId(null);
        return;
      }
      fetchPaymentStatus(planTxId)
        .then((res) => {
          if (res.transaction.status === 'paid') {
            window.clearInterval(timer);
            setPlanTxId(null);
            void loadData();
            showToast(`${res.transaction.campaignTitle} activated!`);
          } else if (res.transaction.status === 'failed') {
            window.clearInterval(timer);
            setPlanTxId(null);
            setPlanPayError(res.transaction.failureReason || 'Plan payment was cancelled or failed.');
          }
        })
        .catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [planTxId]);

  const handleApplyCoupon = async () => {
    const code = couponCodeDraft.trim().toUpperCase();
    if (!code) {
      setCouponEval(null);
      return;
    }
    setCouponBusy(true);
    setPlanPayError(null);
    try {
      const res = await previewCouponApi({
        code,
        planType: planChoice,
        billing: planChoice === 'event_800' ? 'monthly' : planBillingCycle,
      });
      setCouponEval(res);
      if (!res.valid) {
        showToast(res.message);
      } else {
        showToast(`Coupon ${res.code} applied!`);
      }
    } catch (err) {
      setCouponEval(null);
      const msg = err instanceof Error ? err.message : 'Invalid coupon code.';
      setPlanPayError(msg);
      showToast(msg);
    } finally {
      setCouponBusy(false);
    }
  };

  const handlePayPlan = async () => {
    setPlanPayError(null);
    try {
      const codeToSend = couponCodeDraft.trim().toUpperCase() || undefined;
      const res = await payOrgPlanApi({
        planType: planChoice,
        billing: planChoice === 'event_800' ? 'monthly' : planBillingCycle,
        phone: planPhone.trim() || org?.contactPhone,
        couponCode: codeToSend,
      });
      if (res.organization) setOrg(res.organization);
      if (res.mode === 'nagato' && res.transaction?.status === 'pending') {
        setPlanTxId(res.transaction.id);
        showToast(res.message || 'Check your phone to confirm your package M-Pesa prompt.');
      } else {
        setCouponCodeDraft('');
        setCouponEval(null);
        await loadData();
        showToast(res.message || 'Plan activated.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Plan payment failed.';
      setPlanPayError(msg);
      showToast(msg);
    }
  };

  const handleToggleWhatsApp = async () => {
    if (!org || !canEditSettings || togglingWa) return;
    const nextEnabled = !org.whatsappEnabled;
    setTogglingWa(true);
    try {
      const res = await updateOrgSettingsApi({ whatsappEnabled: nextEnabled });
      setOrg(res.organization);
      setWaEnabledDraft(res.organization.whatsappEnabled);
      showToast(
        nextEnabled
          ? `WhatsApp receipts enabled (KES ${(settings?.whatsappUnitFeeKes ?? 1.5).toFixed(2)}/msg).`
          : 'WhatsApp receipts paused. No further message fees will be charged.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update WhatsApp setting.');
    } finally {
      setTogglingWa(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addTeamMemberApi({
        name: newMemberName,
        email: newMemberEmail,
        phone: newMemberPhone,
        role: newMemberRole,
        password: newMemberPass,
      });
      setNewMemberName('');
      setNewMemberEmail('');
      setNewMemberPhone('');
      await loadData();
      showToast('Team account created.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add member.');
    }
  };

  const handleTogglePermission = async (
    member: OrgUser,
    key: keyof MemberPermissions
  ) => {
    const current = computeFallbackPermissions(member);
    const nextValue = !current[key];
    const nextPerms: MemberPermissions = { ...current, [key]: nextValue };
    if (key === 'readOnly' && nextValue) {
      nextPerms.manageCampaigns = false;
      nextPerms.recordExpenses = false;
      nextPerms.manageWallet = false;
      nextPerms.manageTeam = false;
      nextPerms.scanTickets = false;
    } else if (key !== 'readOnly' && key !== 'exportReports' && nextValue) {
      nextPerms.readOnly = false;
    }
    try {
      const res = await updateMemberPermissionsApi(member.id, { permissions: nextPerms });
      setTeam((prev) => prev.map((m) => (m.id === member.id ? res.member : m)));
      showToast(`Updated access for ${member.name}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update access.');
    }
  };

  const handleSaveDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cleanType: DestinationType = destTypeDraft === 'paybill' ? 'paybill' : 'till';
      const res = await updateOrgDestinationApi({
        type: cleanType,
        providerName:
          cleanType === 'till'
            ? 'Safaricom M-Pesa Buy Goods'
            : 'Safaricom M-Pesa Paybill',
        shortCode: destShortCodeDraft,
        accountNumber: cleanType === 'paybill' ? destAccountDraft || undefined : undefined,
        accountName: destNameDraft,
        channelStatus: 'pending',
      });
      setOrg(res.organization);
      if (res.trialJustStarted) {
        showToast('Till/Paybill saved — your free launch trial is now live!');
      } else {
        showToast(res.channelRegistration.message);
      }
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Channel update failed.');
    }
  };

  const handleSavePreferences = async () => {
    try {
      const res = await updateOrgSettingsApi({
        whatsappEnabled: waEnabledDraft,
        whatsappTemplate: waTemplateDraft,
        showPublicTotals: showPublicTotalsDraft,
        showPublicExpenses: showPublicTotalsDraft ? showPublicExpensesDraft : false,
        storePickupEnabled: storePickupEnabledDraft,
        storePickupAddress: storePickupAddressDraft.trim(),
        storePickupHours: storePickupHoursDraft.trim(),
        storeDeliveryEnabled: storeDeliveryEnabledDraft,
        storeDeliveryFeeKes: Math.max(0, Math.round(Number(storeDeliveryFeeDraft) || 0)),
        storeDeliveryArea: storeDeliveryAreaDraft.trim(),
      });
      setOrg(res.organization);
      showToast('Workspace & store fulfillment preferences saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save preferences.');
    }
  };

  const handleUpdateOrderFulfillment = async (txId: string, nextStatus: FulfillmentStatus) => {
    setSavingFulfillmentId(txId);
    try {
      const res = await updateOrderFulfillmentApi(txId, nextStatus);
      setTransactions((prev) => prev.map((t) => (t.id === txId ? res.transaction : t)));
      showToast(`Order marked ${nextStatus.replaceAll('_', ' ')}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update order status.');
    } finally {
      setSavingFulfillmentId(null);
    }
  };

  const handleSelectActionPreset = async (preset: ActionPreset) => {
    setSetupActionKey(preset.key);
    setSetupItemTitle(preset.defaultTitle);
    setSetupItemSummary(preset.defaultSummary);
    setSetupItemMode(preset.pricingMode);
    setSetupItemAmount(preset.defaultAmount);
    setSetupItemGoal(0);
    setSetupItemType(preset.itemType);
    if (preset.itemType === 'ticket') {
      setSetupItemCapacity(200);
      setSetupListedPublicEvents(true);
    }
    setSetupItemCategoryLabel(preset.defaultCategoryLabel);
    setSetupItemImage(preset.defaultImage);
    setSetupItemPrompt(preset.defaultPrompt);
    if (org && canEditSettings && org.category !== preset.orgCategory) {
      try {
        const res = await updateOrgSettingsApi({ category: preset.orgCategory });
        setOrg(res.organization);
      } catch {
        // non-blocking
      }
    }
    showToast(`Preset loaded for ${preset.title}.`);
  };

  const handleSaveSetupItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupItemTitle.trim()) {
      showToast('Enter a title for your payment item.');
      return;
    }
    setSetupItemBusy(true);
    try {
      const unitsList =
        setupItemType === 'unit_rent'
          ? setupUnitsText
              .split(/[\n,]+/)
              .map((u) => u.trim())
              .filter(Boolean)
          : undefined;
      const finalImages =
        setupItemImages.length > 0 ? setupItemImages.slice(0, 3) : [setupItemImage];
      const ticketCapNum =
        setupItemType === 'ticket' && setupItemCapacity !== ''
          ? Math.max(0, Math.round(Number(setupItemCapacity) || 0))
          : 0;
      if (org && canEditSettings && Boolean(org.showPublicTotals) !== showPublicTotalsDraft) {
        await updateOrgSettingsApi({
          showPublicTotals: showPublicTotalsDraft,
          showPublicExpenses: showPublicTotalsDraft ? showPublicExpensesDraft : false,
        }).catch(() => undefined);
      }
      await saveCampaignApi({
        title: setupItemTitle.trim(),
        categoryLabel: setupItemCategoryLabel,
        itemType: setupItemType,
        pricingMode: setupItemMode,
        unitAmountKes: Math.max(0, Number(setupItemAmount) || 0),
        goalAmountKes: showPublicTotalsDraft ? Math.max(0, Number(setupItemGoal) || 0) : 0,
        summary: setupItemSummary.trim(),
        description: setupItemDescription.trim(),
        imageUrl: finalImages[0] || setupItemImage,
        imageUrls: finalImages,
        unitPromptLabel: setupItemPrompt,
        unitsList,
        ticketCapacity: ticketCapNum > 0 ? ticketCapNum : undefined,
        eventDateIso: setupItemType === 'ticket' && setupEventDateIso ? setupEventDateIso : undefined,
        eventVenue: setupItemType === 'ticket' && setupEventVenue.trim() ? setupEventVenue.trim() : undefined,
        listedOnPublicEvents: setupItemType === 'ticket' ? setupListedPublicEvents : false,
        published: true,
        featured: campaigns.length === 0,
      });
      setSetupItemTitle('');
      setSetupItemSummary('');
      setSetupItemDescription('');
      setSetupItemImages([]);
      await loadData();
      showToast('Payment link item saved! Preview how buyers see it anytime.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save item.');
    } finally {
      setSetupItemBusy(false);
    }
  };

  if (loading && !org) {
    return (
      <main className="max-w-6xl mx-auto px-5 py-16">
        <div className="h-32 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      </main>
    );
  }

  if (!org) {
    return (
      <main className="max-w-lg mx-auto px-5 py-16">
        <div
          role="alert"
          className="bg-white dark:bg-[#0F1629] border border-red-200 dark:border-red-800/70 rounded-3xl p-7 text-center space-y-4 shadow-sm"
        >
          <h1 className="font-display text-2xl font-bold text-[#0B1026] dark:text-white">
            {loadErrorIsAuth ? 'Session expired' : 'Could not open dashboard'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {loadError || 'We could not load your organization workspace right now. Please try again or sign in again.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => {
                setOrgToken(null);
                onSignedOut();
                onNavigate({ name: 'login' });
              }}
              className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-[#0B1026] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Sign In Again
            </button>
          </div>
        </div>
      </main>
    );
  }

  const shareUrl = `${window.location.origin}/c/${encodeURIComponent(org.slug)}`;
  const hasDestination = Boolean((org.destination?.shortCode || '').trim());
  const trialEndsMs = org.trialEndsAtMs ?? 0;
  const isTrialActive = org.planStatus === 'trial' && trialEndsMs > Date.now();
  const isTrialExpired = org.planStatus === 'trial' && trialEndsMs > 0 && trialEndsMs <= Date.now();
  const trialDaysLeft = isTrialActive
    ? Math.max(1, Math.ceil((trialEndsMs - Date.now()) / (24 * 60 * 60 * 1000)))
    : 0;
  const isPaidPlan = org.planStatus === 'active';
  const isPlanActive = isPaidPlan || isTrialActive;
  const isOrgLive = isPlanActive && hasDestination;
  const effectiveTab: DashTab = !isPlanActive ? 'setup' : tab;

  const inputClass =
    'w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]';

  const navItems: Array<{ id: DashTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'setup', label: 'Setup', icon: Rocket },
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'campaigns', label: 'Links & QR', icon: QrCode },
    { id: 'scanner', label: 'Door Scanner', icon: ScanLine },
    { id: 'expenses', label: 'Expenses', icon: Receipt },
    { id: 'transactions', label: 'Reports', icon: FileSpreadsheet },
    { id: 'wallet', label: 'Service Wallet', icon: Wallet },
    { id: 'team', label: 'Team & Access', icon: Users },
    { id: 'settings', label: 'Till & Alerts', icon: Settings },
  ];

  const waFee = (settings?.whatsappUnitFeeKes ?? 1.5).toFixed(2);
  const unitRentCampaigns = campaigns.filter((c) => c.unitsList && c.unitsList.length > 0);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 grid lg:grid-cols-12 gap-5 lg:gap-8 items-start overflow-x-hidden">
      {/* Sidebar */}
      <aside className="no-print lg:col-span-3 min-w-0 w-full bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-3.5 sm:p-4 lg:sticky lg:top-24 shadow-xs">
        <div className="px-1.5 sm:px-2 pb-3.5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {org.logoUrl && (
              <img
                src={org.logoUrl}
                alt={`${org.name} logo`}
                className="w-9 h-9 rounded-xl bg-white border border-slate-200 dark:border-slate-700 object-contain p-0.5 shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="font-display text-base sm:text-lg font-bold text-[#0B1026] dark:text-white leading-tight truncate">
                {org.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
                <span className="truncate max-w-[140px]">{currentUser.name}</span>
                <span>·</span>
                <span className="capitalize font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                  {currentUser.role}
                </span>
            </p>
            {myPerms.readOnly && !isOwner && (
              <span className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                <Eye className="w-3 h-3" />
                Read-Only Access
              </span>
            )}
            </div>
          </div>
          {/* Compact mobile actions */}
          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowLinkPreview(true)}
              aria-label="Preview Public Link"
              title="Preview Public Link"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'publicOrg', slug: org.slug })}
              aria-label="Open Public Page"
              title="Open Public Page"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                void logoutOrg().catch(() => undefined);
                onSignedOut();
              }}
              aria-label="Sign Out"
              title="Sign Out"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-red-600 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        <nav className="mt-3 flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0 -mx-1 px-1 overscroll-x-contain">
          {navItems.map((item) => {
            const Icon = item.icon;
            const locked = !isPlanActive && item.id !== 'setup';
            const active = effectiveTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (locked) {
                    setTab('setup');
                    showToast('Pay for a plan in Step 4 to unlock this feature (starting at KES 800).');
                    window.setTimeout(() => {
                      document.getElementById('plan-activation-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 80);
                    return;
                  }
                  setTab(item.id);
                }}
                className={`lg:w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : locked
                    ? 'text-slate-400 dark:text-slate-500 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-[#0B1026] dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!isPlanActive && item.id === 'setup' ? 'Setup & Pay' : item.label}
                </span>
                {locked && <Lock className="w-3.5 h-3.5 shrink-0 opacity-75" />}
              </button>
            );
          })}
        </nav>

        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 hidden lg:block">
          <button
            type="button"
            onClick={() => setShowLinkPreview(true)}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" />
            Preview Public Link
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'publicOrg', slug: org.slug })}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0B1026] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open Live Page
          </button>
          <button
            type="button"
            onClick={() => {
              void logoutOrg().catch(() => undefined);
              onSignedOut();
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-red-600 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="lg:col-span-9 space-y-5 sm:space-y-6 min-w-0 w-full">
        {isTrialActive && (
          <div className="rounded-2xl border border-[#0D9488]/35 bg-[#0D9488]/8 dark:bg-[#0D9488]/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <CalendarClock className="w-5 h-5 text-[#0D9488] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0B1026] dark:text-white">
                  Free trial active — {trialDaysLeft} {trialDaysLeft === 1 ? 'day' : 'days'} left
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                  All features and live links work until {new Date(trialEndsMs).toLocaleDateString('en-KE', { month: 'short', day: 'numeric', year: 'numeric' })}. Choose a plan or apply a coupon anytime to keep your links live.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setTab('setup');
                window.setTimeout(() => {
                  document.getElementById('plan-activation-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 80);
              }}
              className="shrink-0 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Choose Plan
            </button>
          </div>
        )}

        {!isPlanActive && (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Lock className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-amber-950 dark:text-amber-200">
                  {isTrialExpired
                    ? 'Free trial ended — public payment links are paused'
                    : 'Link your Till/Paybill to start your 7-day free trial'}
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5 leading-relaxed">
                  {isTrialExpired
                    ? 'Pick a package or enter a promo coupon in Step 4 below to reactivate your payment links, ticket sales, and full workspace.'
                    : 'Connect your M-Pesa Till or Paybill in Step 2 to unlock your free launch trial automatically, or choose a plan anytime below.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                document.getElementById('plan-activation-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
              }
              className="shrink-0 px-4 py-2 rounded-xl bg-amber-900 dark:bg-amber-300 text-white dark:text-[#0B1026] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isTrialExpired ? 'Reactivate Now' : 'View Plans'}
            </button>
          </div>
        )}

        {effectiveTab === 'setup' && (
          <div className="space-y-5 sm:space-y-6 ft-snap-view">
            {/* Setup Status Header */}
            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                    Workspace setup
                  </p>
                  <h1 className="font-display text-xl sm:text-3xl font-bold text-[#0B1026] dark:text-white mt-0.5">
                    {isOrgLive
                      ? isTrialActive
                        ? `You are live on your ${trialDaysLeft}-day free trial`
                        : 'Your payment link is live'
                      : 'Set up your link and go live'}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                    {isOrgLive
                      ? 'Customers can click your link, pay via M-Pesa straight to your Till or Paybill, and receive instant receipts or QR tickets.'
                      : 'Connect your Till or Paybill with the setup wizard, add your items or event tickets, and preview how clients see your page.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowLinkPreview(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    Preview Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrModalCamp(null)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0B1026] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    QR Poster
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                {[
                  { label: '1. Account Free', done: true },
                  { label: '2. Till / Paybill', done: hasDestination },
                  { label: '3. Payment Item', done: campaigns.length > 0 },
                  { label: '4. Plan & Go Live', done: isOrgLive },
                ].map((stepItem) => (
                  <div
                    key={stepItem.label}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                      stepItem.done
                        ? 'border-[#0D9488]/40 bg-[#0D9488]/10 text-[#0F766E] dark:text-[#2DD4BF]'
                        : 'border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <CheckCircle2 className={`w-4 h-4 shrink-0 ${stepItem.done ? 'opacity-100' : 'opacity-35'}`} />
                    <span className="truncate">{stepItem.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Brand Logo Card (shown on receipts, event passes, QR posters & PDFs) */}
            <section className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-16 h-16 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] flex items-center justify-center overflow-hidden shrink-0">
                  {org.logoUrl ? (
                    <img
                      src={org.logoUrl}
                      alt={`${org.name} logo`}
                      className="w-full h-full object-contain p-1.5 bg-white"
                    />
                  ) : (
                    <ImageIcon className="w-6 h-6 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1026] dark:text-white">
                    Your brand logo (for receipts &amp; passes)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Auto-compressed on upload. Appears on your public page, QR posters, PDF reports, and every branded receipt or event gate pass payers receive.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingLogo ? 'Uploading...' : org.logoUrl ? 'Change Logo' : 'Upload Logo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    disabled={uploadingLogo || myPerms.readOnly}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleLogoUpload(file);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
                {org.logoUrl && !myPerms.readOnly && (
                  <button
                    type="button"
                    disabled={uploadingLogo}
                    onClick={() => void handleRemoveLogo()}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </section>

            {/* Step 1: What Are You Collecting? (Action-first for ALL business types) */}
            <section className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1026] dark:text-white">
                  1. What do you want to collect?
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  Pick the payment flow that matches what you offer—each works across many businesses, groups, and organizations.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {ACTION_PRESETS.map((preset) => {
                  const Icon = preset.icon;
                  const active = setupActionKey === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => void handleSelectActionPreset(preset)}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#2563EB] bg-[#2563EB]/10 dark:bg-[#3B82F6]/20 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] hover:border-[#2563EB]/45'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-sm font-bold text-[#0B1026] dark:text-white">
                        <Icon className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                        <span>{preset.title}</span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {preset.examples}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step 2: Connect Payout Destination (Till or Paybill via Setup Wizard) */}
            <form
              onSubmit={handleSaveDestination}
              className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1026] dark:text-white">
                    2. Connect your M-Pesa Till or Paybill
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Payments settle directly into your own Safaricom Buy Goods Till or Paybill connected via the setup wizard.
                  </p>
                </div>
                <Landmark className="w-5 h-5 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
              </div>

              {canEditDestination && (
                <div className="rounded-2xl border border-[#2563EB]/25 bg-[#2563EB]/6 dark:bg-[#2563EB]/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0B1026] dark:text-white">
                      {nagatoSetup?.has_mpesa
                        ? 'M-Pesa Till / Paybill connected via setup wizard'
                        : 'Guided Till & Paybill Setup Wizard (Recommended)'}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {nagatoSetup?.has_mpesa
                        ? 'Your checkout routing is connected and ready for live M-Pesa prompts.'
                        : 'Link your Buy Goods Till or Paybill in under 2 minutes with zero manual configuration.'}
                    </p>
                  </div>
                  {!nagatoSetup?.has_mpesa && (
                    <button
                      type="button"
                      disabled={launchingWizard}
                      onClick={async () => {
                        setLaunchingWizard(true);
                        try {
                          const res = await startDashboardNagatoSetupApi();
                          if (res.wizard_url) {
                            window.location.href = res.wizard_url;
                          } else {
                            showToast('Setup wizard is not ready yet. Save your Till or Paybill below or contact support.');
                          }
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Could not open the setup wizard.');
                        } finally {
                          setLaunchingWizard(false);
                        }
                      }}
                      className="shrink-0 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {launchingWizard ? 'Opening Wizard...' : 'Open Setup Wizard'}
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {(['till', 'paybill'] as DestinationType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    disabled={!canEditDestination}
                    onClick={() => setDestTypeDraft(t)}
                    className={`py-2.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer ${
                      destTypeDraft === t
                        ? 'border-[#2563EB] bg-[#2563EB]/10 dark:bg-[#3B82F6]/20 text-[#2563EB] dark:text-[#60A5FA]'
                        : 'border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-[#0B1026] dark:text-slate-200'
                    }`}
                  >
                    {t === 'till' ? 'Buy Goods Till' : 'Paybill'}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={destShortCodeDraft}
                  disabled={!canEditDestination}
                  onChange={(e) => setDestShortCodeDraft(e.target.value.replace(/\s+/g, ''))}
                  placeholder={destTypeDraft === 'till' ? 'Till number (e.g. 5482910)' : 'Paybill number (e.g. 400200)'}
                  className={`${inputClass} font-mono-num`}
                />
                {destTypeDraft === 'paybill' && (
                  <input
                    value={destAccountDraft}
                    disabled={!canEditDestination}
                    onChange={(e) => setDestAccountDraft(e.target.value)}
                    placeholder="Account name / reference"
                    className={`${inputClass} font-mono-num`}
                  />
                )}
                <input
                  value={destNameDraft}
                  disabled={!canEditDestination}
                  onChange={(e) => setDestNameDraft(e.target.value)}
                  placeholder="Registered business or organization name"
                  className={destTypeDraft === 'till' ? inputClass : `${inputClass} sm:col-span-2`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {hasDestination
                    ? `Saved: ${org.destination.type === 'paybill' ? 'Paybill' : 'Till'} ${org.destination.shortCode}`
                    : 'Saving your Till or Paybill starts your free launch trial automatically.'}
                </p>
                {canEditDestination && (
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#0B1026] dark:bg-[#0D9488] hover:opacity-95 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Save {destTypeDraft === 'paybill' ? 'Paybill' : 'Till'}
                  </button>
                )}
              </div>
            </form>

            {/* Step 3: Add First Payment Item (Free) */}
            <form
              onSubmit={handleSaveSetupItem}
              className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1026] dark:text-white">
                    3. Add a payment item (Free to preview)
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Create your first booking, product, rent item, offering, ticket, or fee. Add more anytime in Links &amp; QR.
                  </p>
                </div>
                {campaigns.length > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#0D9488]/12 text-[#0F766E] dark:text-[#2DD4BF] text-xs font-bold">
                    {campaigns.length} item{campaigns.length === 1 ? '' : 's'} saved
                  </span>
                )}
              </div>

              {/* Explicit Owner Privacy Question BEFORE Generating Public Link */}
              <div className="rounded-2xl border border-[#2563EB]/25 bg-[#F7F8FC] dark:bg-[#0B1122] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#0B1026] dark:text-white flex items-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5 text-[#0D9488]" />
                    Before generating your customer payment link: should collected money be visible?
                  </p>
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!canEditSettings}
                    onClick={() => {
                      setShowPublicTotalsDraft(false);
                      setShowPublicExpensesDraft(false);
                      setSetupItemGoal(0);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      !showPublicTotalsDraft
                        ? 'border-[#0D9488] bg-[#0D9488]/10 dark:bg-[#0D9488]/15'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629]'
                    }`}
                  >
                    <p className="text-xs font-bold text-[#0B1026] dark:text-white">
                      Private — Analytics only (Recommended)
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                      Customers only see prices, details, and remaining ticket passes. Collected money stays strictly in your private Analytics.
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={!canEditSettings}
                    onClick={() => setShowPublicTotalsDraft(true)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      showPublicTotalsDraft
                        ? 'border-[#2563EB] bg-[#2563EB]/10 dark:bg-[#2563EB]/15'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629]'
                    }`}
                  >
                    <p className="text-xs font-bold text-[#0B1026] dark:text-white">
                      Public totals (Church / Community drives)
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                      Show total KES collected and progress bar publicly on your payment link.
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={setupItemType}
                  onChange={(e) => {
                    const nextType = e.target.value as CampaignItemType;
                    setSetupItemType(nextType);
                    if (nextType === 'ticket') {
                      setSetupItemMode('fixed');
                      if (!setupItemCapacity) setSetupItemCapacity(200);
                    }
                  }}
                  className={inputClass}
                >
                  <option value="collection">Product / Service / Booking / Offering</option>
                  <option value="ticket">Event Ticket (Live Stock Counter + Single-Use QR)</option>
                  <option value="unit_rent">Landlord / Property Rent (Door / Unit List)</option>
                </select>
                <input
                  value={setupItemTitle}
                  onChange={(e) => setSetupItemTitle(e.target.value)}
                  placeholder={setupItemType === 'ticket' ? 'Event or Ticket tier name (e.g. VIP Pass)' : 'Item or service title'}
                  className={inputClass}
                />
                <select
                  value={setupItemMode}
                  onChange={(e) => setSetupItemMode(e.target.value as 'fixed' | 'flexible')}
                  className={inputClass}
                >
                  <option value="fixed">Fixed price (tickets, bookings, products, rent)</option>
                  <option value="flexible">Any amount (offerings, drives, open invoices)</option>
                </select>
                <div>
                  <input
                    type="number"
                    min={setupItemType === 'ticket' ? 0 : 1}
                    value={setupItemAmount}
                    onChange={(e) => setSetupItemAmount(Number(e.target.value))}
                    placeholder={setupItemType === 'ticket' ? 'Ticket Price KES (0 = Free RSVP)' : 'Amount (KES)'}
                    className={`${inputClass} font-mono-num`}
                  />
                </div>

                {setupItemType === 'ticket' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Total Tickets Available (e.g. 200)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={setupItemCapacity}
                        onChange={(e) =>
                          setSetupItemCapacity(e.target.value ? Math.max(0, Number(e.target.value)) : '')
                        }
                        placeholder="e.g. 200 (leave blank for unlimited)"
                        className={`${inputClass} font-mono-num`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Event Date
                      </label>
                      <input
                        type="date"
                        value={setupEventDateIso}
                        onChange={(e) => setSetupEventDateIso(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <input
                      type="text"
                      value={setupEventVenue}
                      onChange={(e) => setSetupEventVenue(e.target.value)}
                      placeholder="Event Venue / Gate Location (e.g. Carnivore Grounds, Nairobi)"
                      className={`${inputClass} sm:col-span-2`}
                    />
                    <label className="sm:col-span-2 flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={setupListedPublicEvents}
                        onChange={(e) => setSetupListedPublicEvents(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300"
                      />
                      <span>
                        List this event on the FundTracka Public Events directory (shows remaining tickets live with zero extra ticket commission).
                      </span>
                    </label>
                  </>
                )}

                {showPublicTotalsDraft && (
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Public Target Goal (KES — shown only because Public Totals is enabled)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={setupItemGoal}
                      onChange={(e) => setSetupItemGoal(Number(e.target.value))}
                      placeholder="Optional target goal (0 = hide progress bar)"
                      className={`${inputClass} font-mono-num`}
                    />
                  </div>
                )}

                <input
                  value={setupItemSummary}
                  onChange={(e) => setSetupItemSummary(e.target.value)}
                  placeholder="Short headline summary (shown on cards)"
                  className={`${inputClass} sm:col-span-2`}
                />
                <textarea
                  rows={3}
                  value={setupItemDescription}
                  onChange={(e) => setSetupItemDescription(e.target.value)}
                  placeholder="Full product or event description (schedule, inclusions, terms, pickup/venue notes — clients can read this before paying)"
                  className={`${inputClass} sm:col-span-2`}
                />
                {setupItemType === 'unit_rent' && (
                  <input
                    value={setupUnitsText}
                    onChange={(e) => setSetupUnitsText(e.target.value)}
                    placeholder="Doors / Units (comma separated, e.g. A-101, A-102, B-201)"
                    className={`${inputClass} sm:col-span-2 font-mono-num`}
                  />
                )}

                {/* Up to 3 compressed images */}
                <div className="sm:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#0B1026] dark:text-white">
                        Photos ({setupItemImages.length} / 3) · Auto-compressed
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Upload up to 3 pictures so clients can preview your product or event.
                      </p>
                    </div>
                    {setupItemImages.length < 3 && (
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-[#2563EB] bg-[#2563EB]/10 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] cursor-pointer">
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>{uploadingSetupImg ? 'Compressing...' : 'Add Photos'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          className="sr-only"
                          disabled={uploadingSetupImg || !canManageCampaigns}
                          onChange={(e) => {
                            if (e.target.files?.length) void handlePhotoUploadBatch(e.target.files, 'setup');
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                  {setupItemImages.length > 0 && (
                    <div className="grid grid-cols-3 gap-2.5">
                      {setupItemImages.map((url, idx) => (
                        <div
                          key={`setup-img-${idx}`}
                          className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 aspect-[4/3] bg-slate-100 dark:bg-slate-800"
                        >
                          <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                          {idx === 0 && (
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#0B1026]/80 text-white text-[10px] font-bold">
                              Cover
                            </span>
                          )}
                          <button
                            type="button"
                            aria-label={`Remove photo ${idx + 1}`}
                            onClick={() =>
                              setSetupItemImages((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#0B1026]/80 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={setupItemBusy || !canManageCampaigns}
                  className="px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  {setupItemBusy ? 'Saving Item...' : 'Save Item to Page'}
                </button>
                {campaigns.length > 0 && isPlanActive && (
                  <button
                    type="button"
                    onClick={() => setTab('campaigns')}
                    className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                  >
                    Manage all items ({campaigns.length}) &rarr;
                  </button>
                )}
              </div>

              {campaigns.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Saved items — click Edit to update photos or description
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {campaigns.slice(0, 4).map((c) => {
                      const photoCount = c.imageUrls?.length || (c.imageUrl ? 1 : 0);
                      return (
                        <div
                          key={`setup-saved-${c.id}`}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] p-2.5 flex items-center justify-between gap-2.5 min-w-0"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={c.imageUrl}
                              alt=""
                              className="w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#0B1026] dark:text-white truncate">{c.title}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {photoCount} photo{photoCount === 1 ? '' : 's'}
                              </p>
                            </div>
                          </div>
                          {canManageCampaigns && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!isPlanActive) {
                                  document.getElementById('plan-activation-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  showToast('Activate a plan in Step 4 to unlock full item editing and go live.');
                                  return;
                                }
                                setEditingCamp({
                                  ...c,
                                  imageUrls:
                                    c.imageUrls && c.imageUrls.length > 0
                                      ? c.imageUrls
                                      : c.imageUrl
                                      ? [c.imageUrl]
                                      : [],
                                });
                                setUnitsDraftText((c.unitsList || []).join(', '));
                                setTab('campaigns');
                              }}
                              className="shrink-0 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] cursor-pointer"
                            >
                              {isPlanActive ? 'Edit' : 'Locked'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </form>

            {/* Step 4: Choose Plan & Go Live */}
            <section
              id="plan-activation-card"
              className="bg-white dark:bg-[#0F1629] border-2 border-[#2563EB]/40 rounded-3xl p-5 sm:p-6 space-y-4 scroll-mt-24"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1026] dark:text-white">
                    4. Choose a plan &amp; go live
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    {isOrgLive
                      ? 'Your plan is active! Your public link accepts M-Pesa payments right now.'
                      : 'Free to sign up and preview your setup. Paid plans start at KES 800 when you are ready to accept live payments.'}
                  </p>
                </div>
                {!isOrgLive && (
                  <div className="inline-flex rounded-xl bg-[#F7F8FC] dark:bg-[#0B1122] p-1 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setPlanBillingCycle('monthly')}
                      className={`px-3 py-1 rounded-lg cursor-pointer ${
                        planBillingCycle === 'monthly'
                          ? 'bg-[#2563EB] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Monthly
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlanBillingCycle('annual')}
                      className={`px-3 py-1 rounded-lg cursor-pointer ${
                        planBillingCycle === 'annual'
                          ? 'bg-[#0D9488] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Annual (−20%)
                    </button>
                  </div>
                )}
              </div>

              {isOrgLive ? (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-[#0D9488]/40 bg-[#0D9488]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                        Live on fundtracka.store/c/{org.slug}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        Receiving payments straight to {org.destination.type.toUpperCase()} {org.destination.shortCode}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate({ name: 'publicOrg', slug: org.slug })}
                      className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Open Live Page
                    </button>
                  </div>
                  {org.walletBalanceKes < (org.lowBalanceThresholdKes || 200) && (
                    <div className="rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-amber-950 dark:text-amber-200">
                          {org.walletBalanceKes <= 0
                            ? 'Top up your Service Wallet to accept payments'
                            : 'Your Service Wallet float is running low'}
                        </p>
                        <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                          Current balance: {formatKes(org.walletBalanceKes, true)}. Your prepaid Service Wallet pays for M-Pesa transaction costs and optional WhatsApp receipts (min top-up KES 200).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('wallet')}
                        className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Top Up Service Wallet
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                canManageWallet && (
                  <div className="space-y-3">
                    {!hasDestination && (
                      <p className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                        Remember to connect your Till or Paybill in Step 2 above so customers can pay once your plan is active.
                      </p>
                    )}

                    <div className="grid sm:grid-cols-3 gap-2.5">
                      {(
                        [
                          {
                            id: 'event_800' as PlanType,
                            title: 'Event Pass',
                            price: settings?.eventPlanKes ?? 800,
                            sub: 'One-off event · QR tickets & Door Scanner',
                          },
                          {
                            id: 'monthly_1200' as PlanType,
                            title: 'Organization',
                            price:
                              planBillingCycle === 'annual'
                                ? Math.round((settings?.monthlyPlanKes ?? 1200) * 12 * 0.8)
                                : settings?.monthlyPlanKes ?? 1200,
                            sub: planBillingCycle === 'annual' ? 'Per year (20% off)' : 'Per month · Unlimited links & roles',
                          },
                          {
                            id: 'business_2500' as PlanType,
                            title: 'Business Pro',
                            price:
                              planBillingCycle === 'annual'
                                ? Math.round((settings?.businessPlanKes ?? 2900) * 12 * 0.8)
                                : settings?.businessPlanKes ?? 2900,
                            sub: planBillingCycle === 'annual' ? 'Per year (20% off)' : 'Per month · Branded receipts & priority',
                          },
                        ]
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setPlanChoice(p.id);
                            setPlanPayError(null);
                            setCouponEval(null);
                          }}
                          className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                            planChoice === p.id
                              ? 'border-[#2563EB] bg-[#2563EB]/8 dark:bg-[#2563EB]/15'
                              : 'border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122]'
                          }`}
                        >
                          <p className="text-xs font-bold text-[#0B1026] dark:text-white">{p.title}</p>
                          <p className="font-mono-num text-base font-bold text-[#2563EB] dark:text-[#60A5FA] mt-0.5">
                            {formatKes(p.price)}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{p.sub}</p>
                        </button>
                      ))}
                    </div>

                    {/* Optional Coupon / Promo Code */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] p-3.5 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <div className="relative flex-1">
                          <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={couponCodeDraft}
                            onChange={(e) => {
                              setCouponCodeDraft(e.target.value.toUpperCase());
                              if (couponEval) setCouponEval(null);
                            }}
                            placeholder="Promo or coupon code (optional)"
                            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] text-xs font-mono-num uppercase text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={couponBusy || !couponCodeDraft.trim()}
                          onClick={() => void handleApplyCoupon()}
                          className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F1629] text-xs font-semibold text-[#0B1026] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          {couponBusy ? 'Checking...' : 'Apply code'}
                        </button>
                      </div>
                      {couponEval && (
                        <p
                          className={`text-xs font-semibold ${
                            couponEval.valid ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {couponEval.message}
                          {couponEval.valid && couponEval.discountType !== 'trial_days'
                            ? ` — Pay ${formatKes(couponEval.finalAmountKes)} (was ${formatKes(couponEval.originalAmountKes)}).`
                            : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <input
                        type="tel"
                        value={planPhone}
                        onChange={(e) => setPlanPhone(e.target.value)}
                        placeholder={org.contactPhone || 'M-Pesa 07XX...'}
                        aria-label="M-Pesa phone number for package payment"
                        className={`sm:w-52 ${inputClass} font-mono-num`}
                      />
                      <button
                        type="button"
                        disabled={Boolean(planTxId)}
                        onClick={() => void handlePayPlan()}
                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {planTxId
                          ? 'Awaiting M-Pesa PIN...'
                          : couponEval?.valid && couponEval.discountType === 'trial_days'
                          ? `Claim +${couponEval.extraTrialDays} Free Trial Days`
                          : couponEval?.valid && couponEval.finalAmountKes === 0
                          ? 'Activate Free with Coupon'
                          : 'Pay & Go Live via M-Pesa'}
                      </button>
                    </div>
                    {planTxId && (
                      <p className="text-xs font-semibold text-[#0D9488] dark:text-[#2DD4BF]">
                        M-Pesa prompt sent — enter your PIN on your phone to go live.
                      </p>
                    )}
                    {planPayError && (
                      <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                        {planPayError}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Every account includes a free <strong>KES 150 starter Service Wallet credit</strong> for your 7-day trial. Top up afterward (min KES 200) to cover M-Pesa transaction costs and optional WhatsApp receipts.
                    </p>
                  </div>
                )
              )}
            </section>
          </div>
        )}

        {effectiveTab === 'overview' && (
          <div className="space-y-5 sm:space-y-6 ft-snap-view">
            {!isOrgLive ? (
              <div className="rounded-2xl border border-[#2563EB]/30 bg-[#2563EB]/8 dark:bg-[#2563EB]/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0B1026] dark:text-white">
                    Finish your Setup to go live
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Connect your Till or Paybill, add your first item, and activate a plan when ready to receive payments.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('setup')}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  Open Setup
                </button>
              </div>
            ) : org.walletBalanceKes < (org.lowBalanceThresholdKes || 200) ? (
              <div className="rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-amber-950 dark:text-amber-200">
                    {org.walletBalanceKes <= 0
                      ? 'Service Wallet balance is KES 0.00 — top up for transaction costs'
                      : `Service Wallet low (${formatKes(org.walletBalanceKes, true)})`}
                  </p>
                  <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                    Your prepaid Service Wallet covers M-Pesa transaction processing costs and optional WhatsApp receipts. Top up (min KES 200) so clients can complete payments smoothly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('wallet')}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  Top Up Wallet
                </button>
              </div>
            ) : null}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="min-w-0">
                <h1 className="font-display text-xl sm:text-3xl font-bold text-[#0B1026] dark:text-white">
                  Fund accountability overview
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {hasDestination
                    ? `${org.destination.type.toUpperCase()} ${org.destination.shortCode} · ${isOrgLive ? 'Live channel' : 'Setup preview'}`
                    : 'Setup in progress · Add your Till or Paybill in Setup'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setTab('campaigns')}
                  className="ft-tap flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] hover:bg-slate-50 dark:hover:bg-slate-800 text-[#0B1026] dark:text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  <ImageIcon className="w-4 h-4 text-[#2563EB]" />
                  Edit Items &amp; Photos
                </button>
                <button
                  type="button"
                  onClick={() => setTab('setup')}
                  className="ft-tap flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] hover:bg-slate-50 dark:hover:bg-slate-800 text-[#0B1026] dark:text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-4 h-4 text-[#0D9488]" />
                  Logo &amp; Setup
                </button>
                <button
                  type="button"
                  onClick={() => setQrModalCamp(null)}
                  className="ft-tap flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shadow-sm"
                >
                  <QrCode className="w-4 h-4" />
                  QR Poster
                </button>
              </div>
            </div>

            {/* 4 Key Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="ft-snap-card bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 min-w-0">
                <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">Total Collected</p>
                <p className="font-mono-num text-lg sm:text-2xl font-bold text-[#0D9488] dark:text-[#2DD4BF] mt-1 truncate">
                  {formatKes(totalRaised)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">{paidTxs.length} verified</p>
              </div>
              <div className="ft-snap-card bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 min-w-0">
                <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">Logged Expenses</p>
                <p className="font-mono-num text-lg sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 truncate">
                  {formatKes(totalExpenses)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">{expenses.length} entries</p>
              </div>
              <div className="ft-snap-card bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 min-w-0">
                <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">Net Remaining</p>
                <p className={`font-mono-num text-lg sm:text-2xl font-bold mt-1 truncate ${netBalance >= 0 ? 'text-[#0B1026] dark:text-white' : 'text-red-600 dark:text-red-400'}`}>
                  {formatKes(netBalance)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">After expenses</p>
              </div>
              <button
                type="button"
                onClick={() => setTab('wallet')}
                className="ft-snap-card text-left bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 hover:border-[#2563EB]/60 rounded-2xl p-3.5 sm:p-5 min-w-0 transition-colors cursor-pointer"
              >
                <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">Service Wallet</p>
                <p
                  className={`font-mono-num text-lg sm:text-2xl font-bold mt-1 truncate ${
                    org.walletBalanceKes <= 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-[#2563EB] dark:text-[#60A5FA]'
                  }`}
                >
                  {formatKes(org.walletBalanceKes, true)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {org.walletBalanceKes <= 0 ? 'Top up for tx costs →' : 'For transaction costs'}
                </p>
              </button>
            </div>

            {/* One-tap WhatsApp Receipt Toggle */}
            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#0D9488]/12 text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold text-[#0B1026] dark:text-white">
                    WhatsApp receipts:{' '}
                    <span className={org.whatsappEnabled ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-slate-500 dark:text-slate-400'}>
                      {org.whatsappEnabled ? 'On' : 'Paused'}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    KES {waFee} per sent receipt from your service wallet. Toggle off anytime to pause fees.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={org.whatsappEnabled}
                aria-label="Toggle WhatsApp receipt updates"
                disabled={!canEditSettings || togglingWa}
                onClick={() => void handleToggleWhatsApp()}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#0D9488] focus:ring-offset-2 dark:focus:ring-offset-[#0F1629] ${
                  org.whatsappEnabled ? 'bg-[#0D9488]' : 'bg-slate-300 dark:bg-slate-700'
                } ${canEditSettings ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    org.whatsappEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Live Combined Goal Progress Bar */}
            {totalGoal > 0 && (
              <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1026] dark:text-white">
                      Live Goal Tracker
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Combined progress across {campaigns.length} active payment items
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-[#2563EB]/10 dark:bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA] font-mono-num text-xs sm:text-sm font-bold">
                    {goalPct}% of {formatKes(totalGoal)}
                  </span>
                </div>
                <div className="h-3.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden ft-shimmer-track">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#0D9488] transition-all duration-700 animate-ft-bar-grow"
                    style={{ width: `${goalPct}%` }}
                  />
                </div>
                <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs font-mono-num text-slate-600 dark:text-slate-300">
                  <span>Raised: {formatKes(totalRaised)}</span>
                  <span>Expenses: {formatKes(totalExpenses)}</span>
                  <span className="font-bold text-[#0B1026] dark:text-white">Net: {formatKes(netBalance)}</span>
                </div>
              </div>
            )}

            {/* Landlord Unit Rent Roll / Door Matrix */}
            {unitRentCampaigns.length > 0 && (
              <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1026] dark:text-white flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                      Unit / House Door Payment Roll
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Tenants pick their exact door on checkout—paid units mark automatically.
                    </p>
                  </div>
                </div>
                <div className="space-y-4">
                  {unitRentCampaigns.map((camp) => {
                    const units = camp.unitsList || [];
                    const paidMap = new Map<string, Transaction>();
                    paidTxs
                      .filter((t) => t.campaignId === camp.id && t.unitRef)
                      .forEach((t) => {
                        paidMap.set(String(t.unitRef).trim().toLowerCase(), t);
                      });
                    const paidCount = units.filter((u) => paidMap.has(u.toLowerCase())).length;
                    return (
                      <div key={camp.id} className="space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-[#0B1026] dark:text-white">{camp.title}</span>
                          <span className="font-mono-num text-[#0D9488] dark:text-[#2DD4BF]">
                            {paidCount} / {units.length} doors paid
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                          {units.map((u) => {
                            const match = paidMap.get(u.toLowerCase());
                            return (
                              <div
                                key={u}
                                className={`rounded-xl p-2.5 border text-xs ${
                                  match
                                    ? 'bg-[#0D9488]/10 dark:bg-[#0D9488]/15 border-[#0D9488]/40 text-[#0B1026] dark:text-white'
                                    : 'bg-[#F7F8FC] dark:bg-[#0B1122] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-mono-num font-bold">{u}</span>
                                  <span
                                    className={`text-[10px] font-bold uppercase ${
                                      match ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-amber-600 dark:text-amber-400'
                                    }`}
                                  >
                                    {match ? 'Paid' : 'Pending'}
                                  </span>
                                </div>
                                <p className="text-[11px] truncate text-slate-500 dark:text-slate-400 mt-0.5">
                                  {match ? `${match.payerName} · ${formatKes(match.grossAmountKes)}` : 'Awaiting rent'}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Recent Verified Receipts */}
            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1026] dark:text-white">
                  Recent verified payments
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('transactions')}
                  className="text-xs font-bold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer shrink-0"
                >
                  Full report &amp; CSV
                </button>
              </div>
              {/* Mobile cards */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/70">
                {transactions.slice(0, 6).map((tx) => (
                  <div key={tx.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B1026] dark:text-white truncate">{tx.payerName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{tx.campaignTitle}</p>
                      <p className="text-[11px] font-mono-num text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                        {tx.mpesaReceipt || tx.reference}
                        {tx.unitRef ? ` · ${tx.unitRef}` : ''}
                      </p>
                    </div>
                    <p className="font-mono-num text-sm font-bold text-[#0D9488] dark:text-[#2DD4BF] shrink-0">
                      {formatKes(tx.grossAmountKes)}
                    </p>
                  </div>
                ))}
              </div>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-4 font-semibold">Payer</th>
                      <th className="py-2 px-4 font-semibold">Item</th>
                      <th className="py-2 px-4 font-semibold">M-Pesa Ref</th>
                      <th className="py-2 pl-4 font-semibold text-right">Settled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.slice(0, 6).map((tx) => (
                      <tr key={tx.id} className="border-b border-slate-100 dark:border-slate-800/70">
                        <td className="py-3 pr-4 font-semibold text-[#0B1026] dark:text-white">
                          {tx.payerName}
                          {tx.unitRef && (
                            <span className="block text-xs text-slate-500 dark:text-slate-400 font-normal">
                              {tx.unitRef}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{tx.campaignTitle}</td>
                        <td className="py-3 px-4 font-mono-num text-xs text-[#0B1026] dark:text-slate-200">
                          {tx.mpesaReceipt || tx.reference}
                        </td>
                        <td className="py-3 pl-4 font-mono-num font-bold text-right text-[#0D9488] dark:text-[#2DD4BF]">
                          {formatKes(tx.grossAmountKes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {effectiveTab === 'campaigns' && (
          <div className="space-y-5 sm:space-y-6 ft-snap-view">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div>
                <h1 className="font-display text-xl sm:text-3xl font-bold text-[#0B1026] dark:text-white">
                  Payment links, customization &amp; QR
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  Customize how your payment link looks to buyers, set total ticket stock, and manage privacy.
                </p>
              </div>
              {canManageCampaigns ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowLinkPreview(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs sm:text-sm font-semibold cursor-pointer shrink-0"
                  >
                    <Smartphone className="w-4 h-4" />
                    Preview Link
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const defaultItemType: CampaignItemType =
                        org.category === 'event'
                          ? 'ticket'
                          : org.category === 'landlord'
                          ? 'unit_rent'
                          : 'collection';
                      setUnitsDraftText('A-101, A-102, B-201, B-202');
                      setEditingCamp({
                        title: '',
                        categoryLabel:
                          org.category === 'landlord'
                            ? 'Monthly Rent'
                            : org.category === 'event'
                            ? 'Event Ticket'
                            : org.category === 'church'
                            ? 'Project'
                            : 'Product',
                        itemType: defaultItemType,
                        summary: '',
                        description: '',
                        imageUrl: '/images/hero-qr.jpg',
                        imageUrls: ['/images/hero-qr.jpg'],
                        pricingMode: defaultItemType === 'ticket' || defaultItemType === 'unit_rent' ? 'fixed' : 'flexible',
                        unitAmountKes: defaultItemType === 'ticket' ? 1500 : defaultItemType === 'unit_rent' ? 18000 : 1000,
                        goalAmountKes: 0,
                        ticketCapacity: defaultItemType === 'ticket' ? 200 : undefined,
                        listedOnPublicEvents: defaultItemType === 'ticket',
                        eventVenue: '',
                        eventDateIso: '',
                        published: true,
                      });
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold cursor-pointer shadow-sm shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    New Link / Ticket / Unit Roll
                  </button>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 px-3 py-1.5 rounded-xl w-fit">
                  <Lock className="w-3.5 h-3.5" />
                  Locked by Owner
                </span>
              )}
            </div>

            {/* Public Link Customization & Privacy Studio */}
            <form
              onSubmit={handleSaveAppearance}
              className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1026] dark:text-white flex items-center gap-2">
                    <Palette className="w-4 h-4 text-[#2563EB]" />
                    Customize your public payment link
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pick your accent theme, layout style, cover banner, and choose whether money totals remain private in Analytics.
                  </p>
                </div>
                <span className="font-mono-num text-[11px] px-2.5 py-1 rounded-lg bg-[#F7F8FC] dark:bg-[#0B1122] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  /c/{org.slug}
                </span>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Brand Color Picker */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#0B1026] dark:text-white">
                    Brand accent color
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {BRAND_COLOR_PRESETS.map((preset) => {
                      const active = brandColorDraft.toUpperCase() === preset.hex.toUpperCase();
                      return (
                        <button
                          key={preset.hex}
                          type="button"
                          disabled={!canEditSettings}
                          title={preset.name}
                          aria-label={`Select ${preset.name}`}
                          onClick={() => setBrandColorDraft(preset.hex)}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-transform cursor-pointer ${
                            active ? 'ring-2 ring-offset-2 ring-[#0B1026] dark:ring-white scale-105' : 'opacity-90 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: preset.hex }}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-white" />}
                        </button>
                      );
                    })}
                    <input
                      type="color"
                      disabled={!canEditSettings}
                      value={brandColorDraft}
                      onChange={(e) => setBrandColorDraft(e.target.value.toUpperCase())}
                      aria-label="Custom accent hex color"
                      className="w-8 h-7 rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>

                {/* Layout Style Selector */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#0B1026] dark:text-white">
                    Page layout style
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'classic', label: 'Classic' },
                        { id: 'spotlight', label: 'Spotlight' },
                        { id: 'minimal', label: 'Minimal' },
                      ] as Array<{ id: PublicLinkStyle; label: string }>
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={!canEditSettings}
                        onClick={() => setLinkStyleDraft(s.id)}
                        className={`py-2 px-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                          linkStyleDraft === s.id
                            ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                            : 'border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Privacy Toggle */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#0B1026] dark:text-white">
                    Collected money visibility
                  </label>
                  <button
                    type="button"
                    disabled={!canEditSettings}
                    onClick={() => {
                      const next = !showPublicTotalsDraft;
                      setShowPublicTotalsDraft(next);
                      if (!next) setShowPublicExpensesDraft(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl border text-left text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer ${
                      showPublicTotalsDraft
                        ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                        : 'border-[#0D9488]/40 bg-[#0D9488]/10 text-[#0F766E] dark:text-[#2DD4BF]'
                    }`}
                  >
                    <span className="truncate">
                      {showPublicTotalsDraft ? 'Public KES Totals Shown' : 'Private (Analytics Only)'}
                    </span>
                    {showPublicTotalsDraft ? <Eye className="w-3.5 h-3.5 shrink-0" /> : <EyeOff className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                </div>

                {/* Tagline & Location */}
                <input
                  value={taglineDraft}
                  disabled={!canEditSettings}
                  onChange={(e) => setTaglineDraft(e.target.value)}
                  placeholder="Headline tagline shown under your name"
                  className={`sm:col-span-2 ${inputClass}`}
                />
                <input
                  value={locationDraft}
                  disabled={!canEditSettings}
                  onChange={(e) => setLocationDraft(e.target.value)}
                  placeholder="City / Location (e.g. Westlands, Nairobi)"
                  className={inputClass}
                />

                {/* Cover Banner Picker + Upload */}
                <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-[#0B1026] dark:text-white mr-1">
                      Header Cover:
                    </span>
                    {COVER_BANNER_PRESETS.map((preset) => {
                      const selected = (heroImageDraft || '') === preset.url;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          disabled={!canEditSettings}
                          onClick={() => setHeroImageDraft(preset.url)}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            selected
                              ? 'border-[#2563EB] bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA]'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                  {canEditSettings && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingHeroBanner ? 'Uploading...' : 'Upload Banner'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={uploadingHeroBanner}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleHeroBannerUpload(file);
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>

              {canEditSettings && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Your brand color &amp; cover banner automatically style your public link, preview, and QR posters.
                  </p>
                  <button
                    type="submit"
                    disabled={savingAppearance}
                    className="px-4 py-2 rounded-xl bg-[#0B1026] dark:bg-[#2563EB] hover:opacity-95 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    {savingAppearance ? 'Saving...' : 'Save Customization'}
                  </button>
                </div>
              )}
            </form>

            {editingCamp && canManageCampaigns && (
              <form
                onSubmit={handleSaveCampaign}
                className="bg-white dark:bg-[#0F1629] border-2 border-[#2563EB] rounded-3xl p-4 sm:p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                  {editingCamp.id ? 'Edit Item' : 'Create New Payment Item'}
                </h2>
                <div className="grid sm:grid-cols-2 gap-3 sm:gap-4">
                  <select
                    value={editingCamp.itemType || 'collection'}
                    onChange={(e) => {
                      const nextType = e.target.value as CampaignItemType;
                      setEditingCamp({
                        ...editingCamp,
                        itemType: nextType,
                        pricingMode:
                          nextType === 'ticket' || nextType === 'product'
                            ? 'fixed'
                            : editingCamp.pricingMode || 'flexible',
                        listedOnPublicEvents: nextType === 'ticket' ? true : false,
                        allowPickup: nextType === 'product' ? editingCamp.allowPickup ?? true : editingCamp.allowPickup,
                        allowDelivery: nextType === 'product' ? editingCamp.allowDelivery ?? true : editingCamp.allowDelivery,
                      });
                    }}
                    className={inputClass}
                  >
                    <option value="product">E-Commerce Product (Bag, Stock, Pickup/Delivery)</option>
                    <option value="collection">Standard Link / Offering / Deposit</option>
                    <option value="ticket">Event Ticket (Single-Use QR + Cam Check-In)</option>
                    <option value="unit_rent">Landlord / Property Rent (House / Door List)</option>
                  </select>
                  <input
                    required
                    type="text"
                    value={editingCamp.title || ''}
                    onChange={(e) => setEditingCamp({ ...editingCamp, title: e.target.value })}
                    placeholder={
                      editingCamp.itemType === 'product'
                        ? 'Product name (e.g. Arabica Coffee 500g)'
                        : editingCamp.itemType === 'ticket'
                        ? 'Ticket tier (e.g. Early Bird, VIP Pass)'
                        : editingCamp.itemType === 'unit_rent'
                        ? 'Block / Tier (e.g. 2-Bedroom Units)'
                        : 'Title (e.g. Roof Drive, Booking Deposit)'
                    }
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={editingCamp.categoryLabel || ''}
                    onChange={(e) =>
                      setEditingCamp({ ...editingCamp, categoryLabel: e.target.value })
                    }
                    placeholder="Category label"
                    className={inputClass}
                  />
                  <select
                    value={editingCamp.pricingMode || 'flexible'}
                    onChange={(e) =>
                      setEditingCamp({
                        ...editingCamp,
                        pricingMode: e.target.value as 'flexible' | 'fixed',
                      })
                    }
                    className={inputClass}
                  >
                    <option value="flexible">Flexible amount</option>
                    <option value="fixed">Fixed price</option>
                  </select>
                  <input
                    value={editingCamp.summary || ''}
                    onChange={(e) => setEditingCamp({ ...editingCamp, summary: e.target.value })}
                    placeholder="Short headline summary shown on the public QR payment page"
                    className={`sm:col-span-2 ${inputClass}`}
                  />
                  <textarea
                    rows={3}
                    value={editingCamp.description || ''}
                    onChange={(e) => setEditingCamp({ ...editingCamp, description: e.target.value })}
                    placeholder="Full product or event description (schedule, inclusions, venue directions, delivery/pickup info)"
                    className={`sm:col-span-2 ${inputClass}`}
                  />
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      {editingCamp.itemType === 'ticket'
                        ? 'Ticket Price KES (0 = Free RSVP)'
                        : 'Unit / Suggested Amount (KES)'}
                    </label>
                    <input
                      type="number"
                      min={editingCamp.itemType === 'ticket' ? 0 : 10}
                      value={editingCamp.unitAmountKes ?? 1000}
                      onChange={(e) =>
                        setEditingCamp({ ...editingCamp, unitAmountKes: Number(e.target.value) })
                      }
                      className={`${inputClass} font-mono-num`}
                    />
                  </div>
                  {showPublicTotalsDraft && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Public Target Goal (KES, 0 to hide)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editingCamp.goalAmountKes || 0}
                        onChange={(e) =>
                          setEditingCamp({ ...editingCamp, goalAmountKes: Number(e.target.value) })
                        }
                        className={`${inputClass} font-mono-num`}
                      />
                    </div>
                  )}

                  {editingCamp.itemType === 'ticket' && (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                          Event Venue / Location
                        </label>
                        <input
                          type="text"
                          value={editingCamp.eventVenue || ''}
                          onChange={(e) =>
                            setEditingCamp({ ...editingCamp, eventVenue: e.target.value })
                          }
                          placeholder="e.g. Carnivore Grounds, Nairobi"
                          className={inputClass}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Event Date
                          </label>
                          <input
                            type="date"
                            value={editingCamp.eventDateIso ? editingCamp.eventDateIso.slice(0, 10) : ''}
                            onChange={(e) =>
                              setEditingCamp({ ...editingCamp, eventDateIso: e.target.value })
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Total Tickets Available (e.g. 200)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editingCamp.ticketCapacity || ''}
                            onChange={(e) =>
                              setEditingCamp({
                                ...editingCamp,
                                ticketCapacity: e.target.value ? Number(e.target.value) : undefined,
                              })
                            }
                            placeholder="e.g. 200 (Unlimited if blank)"
                            className={`${inputClass} font-mono-num`}
                          />
                        </div>
                      </div>
                      <label className="sm:col-span-2 flex items-start gap-2.5 p-3 rounded-xl bg-[#0D9488]/10 border border-[#0D9488]/25 text-xs text-[#0B1026] dark:text-slate-100 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(editingCamp.listedOnPublicEvents)}
                          onChange={(e) =>
                            setEditingCamp({ ...editingCamp, listedOnPublicEvents: e.target.checked })
                          }
                          className="mt-0.5 rounded border-slate-300"
                        />
                        <span>
                          <strong>List on FundTracka Public Events Directory</strong> — Advertises this event on the homepage with zero extra per-ticket cut (included in your package; Free RSVP = KES 0 fee).
                        </span>
                      </label>
                    </>
                  )}

                  {editingCamp.itemType === 'unit_rent' && (
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        House / Unit Door Numbers (comma-separated — tenants select their exact door at checkout)
                      </label>
                      <input
                        type="text"
                        value={unitsDraftText}
                        onChange={(e) => setUnitsDraftText(e.target.value)}
                        placeholder="e.g. A-101, A-102, B-201, B-202, B-204"
                        className={`${inputClass} font-mono-num`}
                      />
                    </div>
                  )}

                  {editingCamp.itemType === 'product' && (
                    <div className="sm:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] p-3.5 space-y-3">
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Stock Quantity (blank = unlimited)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editingCamp.stockQuantity ?? ''}
                            onChange={(e) =>
                              setEditingCamp({
                                ...editingCamp,
                                stockQuantity: e.target.value === '' ? undefined : Number(e.target.value),
                              })
                            }
                            placeholder="e.g. 25"
                            className={`${inputClass} font-mono-num`}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            SKU / Product Code (optional)
                          </label>
                          <input
                            type="text"
                            value={editingCamp.sku || ''}
                            onChange={(e) =>
                              setEditingCamp({ ...editingCamp, sku: e.target.value })
                            }
                            placeholder="e.g. COF-500G"
                            className={`${inputClass} font-mono-num`}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-4 text-xs text-[#0B1026] dark:text-slate-200">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingCamp.allowPickup !== false}
                            onChange={(e) =>
                              setEditingCamp({ ...editingCamp, allowPickup: e.target.checked })
                            }
                            className="rounded border-slate-300"
                          />
                          <Package className="w-3.5 h-3.5 text-[#0D9488]" />
                          Allow store pickup
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingCamp.allowDelivery !== false}
                            onChange={(e) =>
                              setEditingCamp({ ...editingCamp, allowDelivery: e.target.checked })
                            }
                            className="rounded border-slate-300"
                          />
                          <Truck className="w-3.5 h-3.5 text-[#0D9488]" />
                          Allow delivery (county &amp; location)
                        </label>
                      </div>
                    </div>
                  )}

                  {(() => {
                    const editImgs = getEditingImages(editingCamp);
                    return (
                      <div className="sm:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[#0B1026] dark:text-white">
                              Item Photos ({editImgs.length} / 3) · Auto-compressed
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              First image is the cover photo shown on receipts and cards.
                            </p>
                          </div>
                          {editImgs.length < 3 && (
                            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-[#2563EB] bg-[#2563EB]/10 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] cursor-pointer">
                              <Upload className="w-3.5 h-3.5 shrink-0" />
                              <span>{uploadingImg ? 'Compressing...' : 'Upload Photo(s)'}</span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                multiple
                                className="sr-only"
                                disabled={uploadingImg}
                                onChange={(e) => {
                                  if (e.target.files?.length) void handlePhotoUploadBatch(e.target.files, 'edit');
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>
                          )}
                        </div>
                        {editImgs.length > 0 && (
                          <div className="grid grid-cols-3 gap-2.5">
                            {editImgs.map((url, idx) => (
                              <div
                                key={`edit-img-${idx}`}
                                className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 aspect-[4/3] bg-slate-100 dark:bg-slate-800"
                              >
                                <img src={url} alt={`Item photo ${idx + 1}`} className="w-full h-full object-cover" />
                                {idx === 0 && (
                                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#0B1026]/80 text-white text-[10px] font-bold">
                                    Cover
                                  </span>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Remove photo ${idx + 1}`}
                                  onClick={() =>
                                    setEditingCamp((prev) => {
                                      if (!prev) return prev;
                                      const next = getEditingImages(prev).filter((_, i) => i !== idx);
                                      return {
                                        ...prev,
                                        imageUrls: next,
                                        imageUrl: next[0] || '/images/hero-qr.jpg',
                                      };
                                    })
                                  }
                                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#0B1026]/80 text-white flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold cursor-pointer"
                  >
                    Save &amp; Publish
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCamp(null);
                      setUnitsDraftText('');
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {campaigns.map((c) => {
                const cap = c.ticketCapacity || 0;
                const sold = c.ticketsSold || 0;
                const seatsLeft = cap > 0 ? (c.ticketsRemaining ?? Math.max(0, cap - sold)) : null;
                const pct =
                  c.itemType === 'ticket' && cap > 0
                    ? Math.min(100, Math.round((seatsLeft! / cap) * 100))
                    : c.goalAmountKes > 0
                    ? Math.min(100, Math.round((c.raisedAmountKes / c.goalAmountKes) * 100))
                    : 0;
                return (
                  <div
                    key={c.id}
                    className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden flex flex-col min-w-0"
                  >
                    <div className="relative">
                      <img
                        src={c.imageUrl}
                        alt={c.title}
                        loading="lazy"
                        decoding="async"
                        className="h-40 w-full object-cover bg-slate-100 dark:bg-slate-800"
                      />
                      {(c.imageUrls?.length || 0) > 1 && (
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-[#070B19]/75 text-white text-[10px] font-bold inline-flex items-center gap-1">
                          <ImageIcon className="w-3 h-3" />
                          {c.imageUrls?.length} photos
                        </span>
                      )}
                    </div>
                    <div className="p-4 sm:p-5 flex-1 flex flex-col min-w-0">
                      <p className="text-xs text-[#2563EB] dark:text-[#60A5FA] font-bold break-words">
                        {c.categoryLabel} ·{' '}
                        {c.itemType === 'product'
                          ? `Product · ${formatKes(c.unitAmountKes)}`
                          : c.itemType === 'ticket'
                          ? 'QR Ticket'
                          : c.itemType === 'unit_rent'
                          ? `${c.unitsList?.length || 0} Doors`
                          : c.published
                          ? 'Published'
                          : 'Draft'}
                      </p>
                      <h3 className="font-display text-lg font-bold text-[#0B1026] dark:text-white mt-0.5 break-words">
                        {c.title}
                      </h3>
                      {c.itemType === 'ticket' && (c.eventDateIso || c.eventVenue) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {c.eventDateIso && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
                              {new Date(c.eventDateIso).toLocaleDateString('en-KE', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </span>
                          )}
                          {c.eventVenue && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                              {c.eventVenue}
                            </span>
                          )}
                        </div>
                      )}
                      <p className="font-mono-num text-xs text-slate-600 dark:text-slate-300 mt-2">
                        {c.itemType === 'product'
                          ? `${typeof c.stockQuantity === 'number' ? `${c.stockRemaining ?? Math.max(0, c.stockQuantity - (c.stockSold || 0))} / ${c.stockQuantity} in stock` : 'Unlimited stock'} · ${c.stockSold || 0} sold (${formatKes(c.raisedAmountKes)})`
                          : c.itemType === 'ticket'
                          ? cap > 0
                            ? `${seatsLeft} of ${cap} tickets left · ${sold} sold (${formatKes(c.raisedAmountKes)})`
                            : `${sold} passes issued · ${formatKes(c.raisedAmountKes)}`
                          : c.goalAmountKes > 0
                          ? `${formatKes(c.raisedAmountKes)} / ${formatKes(c.goalAmountKes)} (${pct}%)`
                          : `Collected (Analytics): ${formatKes(c.raisedAmountKes)}`}
                      </p>
                      {(c.itemType === 'ticket' ? cap > 0 : c.goalAmountKes > 0) && (
                        <div className="mt-2 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#0D9488]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                      <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setQrModalCamp(c)}
                          className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#0B1026] dark:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          QR &amp; Link
                        </button>
                        {canManageCampaigns && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCamp({
                                ...c,
                                imageUrls:
                                  c.imageUrls && c.imageUrls.length > 0
                                    ? c.imageUrls
                                    : c.imageUrl
                                    ? [c.imageUrl]
                                    : [],
                              });
                              setUnitsDraftText((c.unitsList || []).join(', '));
                            }}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0B1026] dark:text-white cursor-pointer"
                          >
                            Edit &amp; Photos
                          </button>
                        )}
                        {canManageCampaigns && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteCampaignApi(c.id);
                                await loadData();
                                showToast('Item removed.');
                              } catch (err) {
                                showToast(err instanceof Error ? err.message : 'Unable to remove item.');
                              }
                            }}
                            aria-label="Delete item"
                            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* DOOR CAM TICKET SCANNER TAB */}
        {effectiveTab === 'scanner' && (
          <div className="ft-snap-view">
            <DoorCamScanner
              tickets={tickets}
              canScan={canScanTickets}
              isOwner={isOwner}
              onChanged={loadData}
              onToast={showToast}
            />
          </div>
        )}

        {/* EXPENSES TAB */}
        {effectiveTab === 'expenses' && (
          <div className="space-y-5 sm:space-y-6 ft-snap-view">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Collected</p>
                <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#0D9488] dark:text-[#2DD4BF] mt-1">
                  {formatKes(totalRaised)}
                </p>
              </div>
              <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Expenses</p>
                <p className="font-mono-num text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                  {formatKes(totalExpenses)}
                </p>
              </div>
              <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Net Remaining</p>
                <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#0B1026] dark:text-white mt-1">
                  {formatKes(netBalance)}
                </p>
              </div>
            </div>

            {canRecordExpenses ? (
              <form
                onSubmit={handleAddExpense}
                className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                  Record an Expense
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    required
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                    placeholder="What was paid for?"
                    className={inputClass}
                  />
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className={inputClass}
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    type="number"
                    min={1}
                    value={expAmount}
                    onChange={(e) => setExpAmount(Number(e.target.value))}
                    placeholder="Amount (KES)"
                    className={`${inputClass} font-mono-num`}
                  />
                  <input
                    value={expVendor}
                    onChange={(e) => setExpVendor(e.target.value)}
                    placeholder="Vendor / payee (optional)"
                    className={inputClass}
                  />
                  <input
                    value={expRef}
                    onChange={(e) => setExpRef(e.target.value)}
                    placeholder="Receipt / invoice ref"
                    className={`${inputClass} font-mono-num`}
                  />
                  <select
                    value={expCampaignId}
                    onChange={(e) => setExpCampaignId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">General organization expense</option>
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  value={expNote}
                  onChange={(e) => setExpNote(e.target.value)}
                  placeholder="Optional note for auditors / team"
                  className={`w-full ${inputClass}`}
                />
                <button
                  type="submit"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Log Expense
                </button>
              </form>
            ) : (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-sm text-amber-800 dark:text-amber-200 flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                Your account has read-only access to expenses. Ask the owner to enable &ldquo;Log expenses&rdquo; under Team &amp; Access.
              </div>
            )}

            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6">
              <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white mb-4">
                Expense Ledger ({expenses.length})
              </h2>
              {expenses.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-4">No expenses logged yet.</p>
              ) : (
                <>
                  {/* Mobile cards */}
                  <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/70">
                    {expenses.map((ex) => (
                      <div key={ex.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0B1026] dark:text-white break-words">{ex.title}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {ex.category}
                            {ex.vendorName ? ` · ${ex.vendorName}` : ''}
                          </p>
                          {(ex.campaignTitle || ex.receiptRef) && (
                            <p className="text-[11px] font-mono-num text-[#2563EB] dark:text-[#60A5FA] mt-0.5 truncate">
                              {ex.campaignTitle || ''}
                              {ex.campaignTitle && ex.receiptRef ? ' · ' : ''}
                              {ex.receiptRef || ''}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <p className="font-mono-num text-sm font-bold text-amber-600 dark:text-amber-400">
                            − {formatKes(ex.amountKes)}
                          </p>
                          {canRecordExpenses && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteExpense(ex.id)}
                              aria-label="Delete expense"
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Desktop table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-4 font-semibold">Expense</th>
                          <th className="py-2 px-4 font-semibold">Category</th>
                          <th className="py-2 px-4 font-semibold">Vendor / Ref</th>
                          <th className="py-2 px-4 font-semibold text-right">Amount</th>
                          {canRecordExpenses && <th className="py-2 pl-4 font-semibold text-right">Action</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {expenses.map((ex) => (
                          <tr key={ex.id} className="border-b border-slate-100 dark:border-slate-800/70">
                            <td className="py-3 pr-4 font-semibold text-[#0B1026] dark:text-white">
                              {ex.title}
                              {ex.campaignTitle && (
                                <span className="block text-xs font-normal text-[#2563EB] dark:text-[#60A5FA]">
                                  {ex.campaignTitle}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-300 text-xs">{ex.category}</td>
                            <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                              {ex.vendorName || '—'}
                              {ex.receiptRef ? ` · ${ex.receiptRef}` : ''}
                            </td>
                            <td className="py-3 px-4 text-right font-mono-num font-bold text-amber-600 dark:text-amber-400">
                              − {formatKes(ex.amountKes)}
                            </td>
                            {canRecordExpenses && (
                              <td className="py-3 pl-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteExpense(ex.id)}
                                  aria-label="Delete expense"
                                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {effectiveTab === 'transactions' && (
          <div className="space-y-5 ft-snap-view print-surface bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="min-w-0">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B1026] dark:text-white">
                  Accountability &amp; reconciliation report
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-num break-words">
                  Raised: {formatKes(totalRaised)} · Expenses: {formatKes(totalExpenses)} · Net: {formatKes(netBalance)}
                </p>
              </div>
              <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
                {canExportReports && (
                  <>
                    <button
                      type="button"
                      disabled={exportingPdf}
                      onClick={() => void handleExportPdf()}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {exportingPdf ? 'Building PDF...' : 'Download PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={exportCsv}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export CSV
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Sheet
                </button>
              </div>
            </div>

            <div className="no-print grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="search"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Search payer, phone, M-Pesa receipt, or unit..."
                className={inputClass}
              />
              <select
                value={txCampaignFilter}
                onChange={(e) => setTxCampaignFilter(e.target.value)}
                className={inputClass}
              >
                <option value="all">All payments &amp; orders</option>
                <option value="__orders__">Store Orders Only (Pickup / Delivery)</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredTxs.map((tx) => (
                <div key={tx.id} className="py-3 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B1026] dark:text-white truncate">{tx.payerName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num truncate">
                        {tx.payerPhone}
                        {tx.unitRef ? ` · ${tx.unitRef}` : ''}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 truncate">{tx.campaignTitle}</p>
                      {tx.isProductOrder && tx.orderItems && tx.orderItems.length > 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                          {tx.orderItems.map((i) => `${i.quantity}× ${i.title}`).join(', ')}
                        </p>
                      )}
                      <p className="text-[11px] font-mono-num text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                        Ref: {tx.mpesaReceipt || tx.reference} · Fee {formatKes(tx.totalWalletFeeKes, true)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-num text-sm font-bold text-[#0B1026] dark:text-white">
                        {formatKes(tx.grossAmountKes)}
                      </p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-lg bg-[#0D9488]/10 text-[#0D9488] dark:text-[#2DD4BF] text-[10px] font-bold uppercase">
                        {tx.status}
                      </span>
                    </div>
                  </div>
                  {tx.isProductOrder && (
                    <div className="rounded-xl bg-[#F7F8FC] dark:bg-[#0B1122] border border-slate-200 dark:border-slate-700 p-2.5 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0B1026] dark:text-white">
                          {tx.fulfillmentMode === 'delivery' ? <Truck className="w-3.5 h-3.5 text-[#0D9488]" /> : <Package className="w-3.5 h-3.5 text-[#0D9488]" />}
                          {tx.fulfillmentMode === 'delivery' ? 'Delivery' : 'Pickup'}
                        </span>
                        <select
                          value={tx.fulfillmentStatus || 'pending'}
                          disabled={!canManageCampaigns && !canManageWallet || savingFulfillmentId === tx.id}
                          onChange={(e) => void handleUpdateOrderFulfillment(tx.id, e.target.value as FulfillmentStatus)}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1629] px-2 py-1 text-[11px] font-semibold"
                        >
                          <option value="pending">Pending</option>
                          <option value="preparing">Preparing</option>
                          <option value="ready_for_pickup">Ready for pickup</option>
                          <option value="out_for_delivery">Out for delivery</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>
                      {tx.fulfillmentMode === 'delivery' && tx.deliveryAddress && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 break-words">
                          {tx.deliveryAddress}
                          {tx.deliveryNotes ? ` · ${tx.deliveryNotes}` : ''}
                        </p>
                      )}
                      {typeof tx.deliveryLat === 'number' && typeof tx.deliveryLng === 'number' && (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${tx.deliveryLat.toFixed(6)},${tx.deliveryLng.toFixed(6)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
                        >
                          Open GPS pin
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-semibold">Payer</th>
                    <th className="py-2 px-3 font-semibold">Item / Fulfillment</th>
                    <th className="py-2 px-3 font-semibold">Receipt</th>
                    <th className="py-2 px-3 font-semibold text-right">Amount</th>
                    <th className="py-2 px-3 font-semibold text-right">Service Fee</th>
                    <th className="py-2 pl-3 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTxs.map((tx) => (
                    <tr key={tx.id} className="border-b border-slate-100 dark:border-slate-800/70 text-xs sm:text-sm align-top">
                      <td className="py-3 pr-3 font-semibold text-[#0B1026] dark:text-white">
                        {tx.payerName}
                        <span className="block text-xs text-slate-500 dark:text-slate-400 font-mono-num font-normal">
                          {tx.payerPhone}
                          {tx.unitRef ? ` · ${tx.unitRef}` : ''}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300 space-y-1">
                        <p className="font-medium text-[#0B1026] dark:text-slate-100">{tx.campaignTitle}</p>
                        {tx.isProductOrder && (
                          <div className="text-[11px] space-y-0.5 text-slate-500 dark:text-slate-400">
                            {tx.orderItems && tx.orderItems.length > 0 && (
                              <p>{tx.orderItems.map((i) => `${i.quantity}× ${i.title}`).join(', ')}</p>
                            )}
                            <p className="inline-flex items-center gap-1 font-semibold text-[#0D9488] dark:text-[#2DD4BF]">
                              {tx.fulfillmentMode === 'delivery' ? 'Delivery' : 'Store Pickup'}
                              {tx.fulfillmentMode === 'delivery' && tx.deliveryAddress ? ` · ${tx.deliveryAddress}` : ''}
                            </p>
                            {tx.deliveryNotes && <p>Note: {tx.deliveryNotes}</p>}
                            {typeof tx.deliveryLat === 'number' && typeof tx.deliveryLng === 'number' && (
                              <a
                                href={`https://www.google.com/maps/search/?api=1&query=${tx.deliveryLat.toFixed(6)},${tx.deliveryLng.toFixed(6)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
                              >
                                GPS pin
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono-num text-xs text-[#0B1026] dark:text-slate-200">
                        {tx.mpesaReceipt || tx.reference}
                      </td>
                      <td className="py-3 px-3 font-mono-num text-right font-bold text-[#0B1026] dark:text-white">
                        {formatKes(tx.grossAmountKes)}
                      </td>
                      <td className="py-3 px-3 font-mono-num text-right text-slate-500 dark:text-slate-400">
                        {formatKes(tx.totalWalletFeeKes, true)}
                      </td>
                      <td className="py-3 pl-3 text-right space-y-1">
                        <span className="block capitalize font-semibold text-[#0D9488] dark:text-[#2DD4BF]">
                          {tx.status}
                        </span>
                        {tx.isProductOrder && tx.status === 'paid' && (
                          <select
                            value={tx.fulfillmentStatus || 'pending'}
                            disabled={(!canManageCampaigns && !canManageWallet) || savingFulfillmentId === tx.id}
                            onChange={(e) => void handleUpdateOrderFulfillment(tx.id, e.target.value as FulfillmentStatus)}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1122] px-2 py-1 text-[11px] font-semibold text-[#0B1026] dark:text-white"
                          >
                            <option value="pending">Pending</option>
                            <option value="preparing">Preparing</option>
                            <option value="ready_for_pickup">Ready for pickup</option>
                            <option value="out_for_delivery">Out for delivery</option>
                            <option value="completed">Completed</option>
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {effectiveTab === 'wallet' && (
          <div className="space-y-5 sm:space-y-6 ft-snap-view">
            <div className="bg-gradient-to-br from-[#0B1026] via-[#132049] to-[#0D3B46] text-white rounded-3xl p-5 sm:p-8 flex flex-col gap-5 shadow-lg">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#2DD4BF]">Prepaid Service Wallet</p>
                  <p className="font-mono-num text-3xl sm:text-4xl font-bold mt-1">
                    {formatKes(org.walletBalanceKes, true)}
                  </p>
                  <p className="text-xs text-white/80 mt-2 max-w-md leading-relaxed">
                    Separate from your plan — top up this prepaid wallet strictly for <strong>transaction costs</strong>: per-payment M-Pesa STK processing fees (Free RSVP = KES 0) and KES {waFee} optional WhatsApp receipts. Includes a free <strong>KES 150 starter credit</strong> for your 7-day trial.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-[11px] font-semibold text-white/90 w-fit">
                  Min top-up: KES 200
                </span>
              </div>

              {canManageWallet && (
                <div className="pt-4 border-t border-white/15 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {[200, 500, 1000, 2500].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setTopupAmount(preset);
                          setTopupError(null);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-mono-num font-bold transition-colors cursor-pointer ${
                          topupAmount === preset
                            ? 'bg-[#2DD4BF] text-[#0B1026]'
                            : 'bg-white/10 text-white hover:bg-white/20'
                        }`}
                      >
                        KES {preset.toLocaleString()}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <input
                      type="number"
                      min={200}
                      max={100000}
                      step={50}
                      value={topupAmount}
                      onChange={(e) => {
                        setTopupAmount(Number(e.target.value));
                        if (topupError) setTopupError(null);
                      }}
                      aria-label="Top-up amount in KES"
                      className="w-full sm:w-32 px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/25 text-white font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-[#2DD4BF]"
                    />
                    <input
                      type="tel"
                      value={topupPhone}
                      onChange={(e) => setTopupPhone(e.target.value)}
                      placeholder={org.contactPhone || 'M-Pesa 07XX...'}
                      aria-label="M-Pesa phone number for wallet top-up"
                      className="w-full sm:w-44 px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/25 text-white placeholder:text-white/50 font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-[#2DD4BF]"
                    />
                    <button
                      type="button"
                      disabled={Boolean(topupTxId)}
                      onClick={handleTopUp}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {topupTxId ? 'Awaiting M-Pesa PIN...' : 'Top Up Wallet'}
                    </button>
                  </div>
                  {topupTxId && (
                    <p className="text-xs font-semibold text-[#2DD4BF]">
                      M-Pesa prompt sent — enter your PIN on your phone to credit {formatKes(topupAmount)}.
                    </p>
                  )}
                  {topupError && (
                    <p role="alert" className="text-xs font-semibold text-amber-300">
                      {topupError}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Package & Plan Billing (Paid via M-Pesa into FundTracka Billing Channel) */}
            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                    Package &amp; Plan Subscription
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Current plan:{' '}
                    <strong className="text-[#0B1026] dark:text-white">
                      {org.planType === 'event_800'
                        ? 'Event Pass'
                        : org.planType === 'business_2500'
                        ? 'Business Pro'
                        : 'Organization'}
                    </strong>{' '}
                    · Status:{' '}
                    <span
                      className={`uppercase font-bold ${
                        org.planStatus === 'active'
                          ? 'text-[#0D9488] dark:text-[#2DD4BF]'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {org.planStatus}
                    </span>
                  </p>
                </div>
                <div className="inline-flex rounded-xl bg-[#F7F8FC] dark:bg-[#0B1122] p-1 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setPlanBillingCycle('monthly')}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${
                      planBillingCycle === 'monthly'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlanBillingCycle('annual')}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${
                      planBillingCycle === 'annual'
                        ? 'bg-[#0D9488] text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Annual (−20%)
                  </button>
                </div>
              </div>

              {canManageWallet && (
                <div className="space-y-3">
                  <div className="grid sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          id: 'event_800' as PlanType,
                          title: 'Event Pass',
                          price: settings?.eventPlanKes ?? 800,
                          sub: 'Per event · QR tickets & Door Scanner',
                        },
                        {
                          id: 'monthly_1200' as PlanType,
                          title: 'Organization',
                          price:
                            planBillingCycle === 'annual'
                              ? Math.round((settings?.monthlyPlanKes ?? 1200) * 12 * 0.8)
                              : settings?.monthlyPlanKes ?? 1200,
                          sub: planBillingCycle === 'annual' ? 'Per year (20% off)' : 'Per month · Churches & Landlords',
                        },
                        {
                          id: 'business_2500' as PlanType,
                          title: 'Business Pro',
                          price:
                            planBillingCycle === 'annual'
                              ? Math.round((settings?.businessPlanKes ?? 2900) * 12 * 0.8)
                              : settings?.businessPlanKes ?? 2900,
                          sub: planBillingCycle === 'annual' ? 'Per year (20% off)' : 'Per month · Multi-team & Priority',
                        },
                      ]
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPlanChoice(p.id);
                          setPlanPayError(null);
                        }}
                        className={`p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                          planChoice === p.id
                            ? 'border-[#2563EB] bg-[#2563EB]/8 dark:bg-[#2563EB]/15'
                            : 'border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122]'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#0B1026] dark:text-white">{p.title}</p>
                        <p className="font-mono-num text-base font-bold text-[#2563EB] dark:text-[#60A5FA] mt-0.5">
                          {formatKes(p.price)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{p.sub}</p>
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <input
                      type="tel"
                      value={planPhone}
                      onChange={(e) => setPlanPhone(e.target.value)}
                      placeholder={org.contactPhone || 'M-Pesa 07XX...'}
                      aria-label="M-Pesa phone number for package payment"
                      className={`sm:w-52 ${inputClass} font-mono-num`}
                    />
                    <button
                      type="button"
                      disabled={Boolean(planTxId)}
                      onClick={() => void handlePayPlan()}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {planTxId ? 'Awaiting M-Pesa PIN...' : 'Pay & Activate Plan via M-Pesa'}
                    </button>
                  </div>
                  {planTxId && (
                    <p className="text-xs font-semibold text-[#0D9488] dark:text-[#2DD4BF]">
                      M-Pesa prompt sent — enter your PIN on your phone to activate your package.
                    </p>
                  )}
                  {planPayError && (
                    <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                      {planPayError}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Quick WhatsApp toggle right inside Service Wallet */}
            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#0D9488]/12 text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold text-[#0B1026] dark:text-white">
                    Automated WhatsApp receipts
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {org.whatsappEnabled
                      ? `Active — deducting KES ${waFee} per delivered message.`
                      : 'Paused — zero WhatsApp deductions until turned back on.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={org.whatsappEnabled}
                aria-label="Toggle automated WhatsApp receipts"
                disabled={!canEditSettings || togglingWa}
                onClick={() => void handleToggleWhatsApp()}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#0D9488] focus:ring-offset-2 dark:focus:ring-offset-[#0F1629] ${
                  org.whatsappEnabled ? 'bg-[#0D9488]' : 'bg-slate-300 dark:bg-slate-700'
                } ${canEditSettings ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    org.whatsappEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6">
              <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white mb-4">
                Wallet ledger
              </h2>
              {/* Mobile cards */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/70">
                {ledger.map((w) => (
                  <div key={w.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0B1026] dark:text-slate-100 break-words">{w.note}</p>
                      <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {w.reference} · Bal {formatKes(w.balanceAfterKes, true)}
                      </p>
                    </div>
                    <p
                      className={`font-mono-num text-sm font-bold shrink-0 ${
                        w.amountKes >= 0 ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-[#0B1026] dark:text-slate-200'
                      }`}
                    >
                      {w.amountKes >= 0 ? '+' : ''}
                      {formatKes(w.amountKes, true)}
                    </p>
                  </div>
                ))}
              </div>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-4 font-semibold">Description</th>
                      <th className="py-2 px-4 font-semibold">Reference</th>
                      <th className="py-2 px-4 font-semibold text-right">Change</th>
                      <th className="py-2 pl-4 font-semibold text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.map((w) => (
                      <tr key={w.id} className="border-b border-slate-100 dark:border-slate-800/70">
                        <td className="py-3 pr-4 text-[#0B1026] dark:text-slate-100">{w.note}</td>
                        <td className="py-3 px-4 font-mono-num text-xs text-slate-500 dark:text-slate-400">
                          {w.reference}
                        </td>
                        <td
                          className={`py-3 px-4 font-mono-num text-right font-bold ${
                            w.amountKes >= 0 ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-[#0B1026] dark:text-slate-200'
                          }`}
                        >
                          {w.amountKes >= 0 ? '+' : ''}
                          {formatKes(w.amountKes, true)}
                        </td>
                        <td className="py-3 pl-4 font-mono-num text-right text-slate-500 dark:text-slate-400">
                          {formatKes(w.balanceAfterKes, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TEAM & GRANULAR LEADER-CONTROLLED PERMISSIONS */}
        {effectiveTab === 'team' && (
          <div className="space-y-5 sm:space-y-6 ft-snap-view">
            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B1026] dark:text-white">
                Team accounts &amp; custom access control
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                As leader or owner, toggle exact permissions per member—for example, make a treasurer strictly read-only or allow expense logging only.
              </p>

              <div className="mt-5 sm:mt-6 space-y-4">
                {team.map((m) => {
                  const perms = computeFallbackPermissions(m);
                  const editable = canManageTeam && m.role !== 'owner';
                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl p-3.5 sm:p-5 bg-[#F7F8FC] dark:bg-[#0B1122] border border-slate-200 dark:border-slate-800 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <p className="text-sm font-bold text-[#0B1026] dark:text-white">{m.name}</p>
                            <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-lg bg-[#2563EB]/10 dark:bg-[#3B82F6]/20 text-[#2563EB] dark:text-[#60A5FA]">
                              {m.role}
                            </span>
                            {m.role !== 'owner' && perms.readOnly && (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                Read-Only
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-all">
                            {m.email} · {m.phone || 'No phone'}
                          </p>
                        </div>

                        {editable && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await removeTeamMemberApi(m.id);
                                await loadData();
                                showToast('Member removed.');
                              } catch (err) {
                                showToast(err instanceof Error ? err.message : 'Unable to remove team member.');
                              }
                            }}
                            className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      {m.role !== 'owner' && (
                        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                          {(
                            [
                              { key: 'readOnly', label: 'Read-Only' },
                              { key: 'manageCampaigns', label: 'Links & QR' },
                              { key: 'scanTickets', label: 'Door Scanner' },
                              { key: 'recordExpenses', label: 'Expenses' },
                              { key: 'exportReports', label: 'CSV Export' },
                              { key: 'manageWallet', label: 'Wallet' },
                              { key: 'manageTeam', label: 'Team' },
                            ] as Array<{ key: keyof MemberPermissions; label: string }>
                          ).map((flag) => {
                            const active = perms[flag.key];
                            return (
                              <button
                                key={flag.key}
                                type="button"
                                disabled={!editable}
                                onClick={() => void handleTogglePermission(m, flag.key)}
                                className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold transition-colors text-left flex items-center justify-between gap-1.5 ${
                                  editable ? 'cursor-pointer' : 'opacity-70 cursor-default'
                                } ${
                                  active
                                    ? flag.key === 'readOnly'
                                      ? 'border-amber-500 bg-amber-500/12 text-amber-800 dark:text-amber-300'
                                      : 'border-[#2563EB] bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA]'
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                <span className="truncate">{flag.label}</span>
                                <span className={`w-2 h-2 rounded-full shrink-0 ${active ? (flag.key === 'readOnly' ? 'bg-amber-500' : 'bg-[#2563EB]') : 'bg-slate-300 dark:bg-slate-600'}`} />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {canManageTeam && (
              <form
                onSubmit={handleAddMember}
                className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                  Add gate staff, treasurer, manager, or auditor
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="Full name"
                    className={inputClass}
                  />
                  <input
                    required
                    type="email"
                    value={newMemberEmail}
                    onChange={(e) => setNewMemberEmail(e.target.value)}
                    placeholder="Email address"
                    className={inputClass}
                  />
                  <input
                    value={newMemberPhone}
                    onChange={(e) => setNewMemberPhone(e.target.value)}
                    placeholder="Phone (optional)"
                    className={`${inputClass} font-mono-num`}
                  />
                  <select
                    value={newMemberRole}
                    onChange={(e) => setNewMemberRole(e.target.value as MemberRole)}
                    className={inputClass}
                  >
                    <option value="treasurer">Treasurer (customizable access)</option>
                    <option value="scanner">Gate Staff (Door Cam Scanner only)</option>
                    <option value="director">Director (full management)</option>
                    <option value="auditor">Auditor (read-only reports)</option>
                  </select>
                  <input
                    required
                    value={newMemberPass}
                    onChange={(e) => setNewMemberPass(e.target.value)}
                    placeholder="Initial password"
                    className={`${inputClass} font-mono-num`}
                  />
                </div>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
                >
                  Create Account
                </button>
              </form>
            )}
          </div>
        )}

        {effectiveTab === 'settings' && (
          <div className="space-y-5 sm:space-y-6 ft-snap-view">
            {/* Organization Logo Branding */}
            <section className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-16 h-16 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] flex items-center justify-center overflow-hidden shrink-0">
                  {org.logoUrl ? (
                    <img
                      src={org.logoUrl}
                      alt={`${org.name} logo`}
                      className="w-full h-full object-contain p-1.5 bg-white"
                    />
                  ) : (
                    <ImageIcon className="w-6 h-6 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                    Brand logo for receipts &amp; passes
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Shown on your public page, QR posters, PDF reconciliation reports, and every branded payer receipt or event pass.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingLogo ? 'Uploading...' : org.logoUrl ? 'Change Logo' : 'Upload Logo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    disabled={uploadingLogo || myPerms.readOnly}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleLogoUpload(file);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
                {org.logoUrl && !myPerms.readOnly && (
                  <button
                    type="button"
                    disabled={uploadingLogo}
                    onClick={() => void handleRemoveLogo()}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </section>

            <form
              onSubmit={handleSaveDestination}
              className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1026] dark:text-white">
                    Direct settlement account
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Payments settle directly to this account — status: <span className="capitalize font-semibold text-[#0D9488] dark:text-[#2DD4BF]">{org.destination.channelStatus}</span>.
                  </p>
                </div>
                <ShieldCheck className="w-6 h-6 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <select
                  value={destTypeDraft}
                  disabled={!canEditDestination}
                  onChange={(e) => setDestTypeDraft(e.target.value as DestinationType)}
                  className={inputClass}
                >
                  <option value="till">Buy Goods Till</option>
                  <option value="paybill">Paybill</option>
                </select>
                <input
                  value={destShortCodeDraft}
                  disabled={!canEditDestination}
                  onChange={(e) => setDestShortCodeDraft(e.target.value)}
                  placeholder="Till / Paybill number"
                  className={`${inputClass} font-mono-num`}
                />
                {destTypeDraft === 'paybill' && (
                  <input
                    value={destAccountDraft}
                    disabled={!canEditDestination}
                    onChange={(e) => setDestAccountDraft(e.target.value)}
                    placeholder="Account number / prefix"
                    className={`${inputClass} font-mono-num`}
                  />
                )}
                <input
                  value={destNameDraft}
                  disabled={!canEditDestination}
                  onChange={(e) => setDestNameDraft(e.target.value)}
                  placeholder="Registered account name"
                  className={inputClass}
                />
              </div>

              {canEditDestination && (
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#0B1026] dark:bg-[#2563EB] text-white text-sm font-semibold cursor-pointer"
                >
                  Update Payout Number
                </button>
              )}
            </form>

            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 space-y-5">
              {/* Public Money Totals Privacy Toggle (OFF by default) */}
              <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1026] dark:text-white">
                    Show collected money totals publicly
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Off by default for your privacy. Turn this on only if you want visitors to see total KES raised, goal progress bars, and recent payment amounts.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showPublicTotalsDraft}
                  aria-label="Show collected money totals publicly"
                  disabled={!canEditSettings}
                  onClick={() => setShowPublicTotalsDraft((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    showPublicTotalsDraft ? 'bg-[#2563EB]' : 'bg-slate-300 dark:bg-slate-700'
                  } ${canEditSettings ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      showPublicTotalsDraft ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Public Expenses Toggle (available when public totals are enabled) */}
              <div className={`flex items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800 ${showPublicTotalsDraft ? '' : 'opacity-50'}`}>
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1026] dark:text-white">
                    Show expenses &amp; net balance publicly
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Display Total Raised, Expenses, and Net Remaining cards on your public page (requires public totals turned on above).
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showPublicTotalsDraft && showPublicExpensesDraft}
                  aria-label="Show expenses and net balance publicly"
                  disabled={!canEditSettings || !showPublicTotalsDraft}
                  onClick={() => setShowPublicExpensesDraft((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    showPublicTotalsDraft && showPublicExpensesDraft ? 'bg-[#2563EB]' : 'bg-slate-300 dark:bg-slate-700'
                  } ${canEditSettings && showPublicTotalsDraft ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      showPublicTotalsDraft && showPublicExpensesDraft ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* WhatsApp Receipt Settings */}
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1026] dark:text-white flex items-center gap-2">
                    <MessageCircle className="w-5 h-5 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
                    <span>WhatsApp receipt updates</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Billed at KES {waFee} per delivered receipt from your service wallet.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={waEnabledDraft}
                  aria-label="Enable WhatsApp receipt updates"
                  disabled={!canEditSettings}
                  onClick={() => setWaEnabledDraft((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    waEnabledDraft ? 'bg-[#0D9488]' : 'bg-slate-300 dark:bg-slate-700'
                  } ${canEditSettings ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      waEnabledDraft ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              <textarea
                rows={3}
                disabled={!canEditSettings}
                value={waTemplateDraft}
                onChange={(e) => setWaTemplateDraft(e.target.value)}
                className={inputClass}
              />
              <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                Variables: <span className="font-mono-num">{'{name} {amount} {org} {campaign} {receipt} {destination}'}</span>
              </p>

              {/* Store Pickup & Delivery Settings */}
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white flex items-center gap-2">
                    <Truck className="w-5 h-5 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
                    <span>Online Store Pickup &amp; Delivery</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Applies to all products on your public storefront. Delivery buyers pick their county, enter their town or landmark, and can optionally attach a free GPS pin.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                    <label className="flex items-center justify-between gap-2 text-sm font-semibold text-[#0B1026] dark:text-white cursor-pointer">
                      <span className="inline-flex items-center gap-2">
                        <Package className="w-4 h-4 text-[#0D9488]" />
                        Enable Store Pickup
                      </span>
                      <input
                        type="checkbox"
                        disabled={!canEditSettings}
                        checked={storePickupEnabledDraft}
                        onChange={(e) => setStorePickupEnabledDraft(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                    </label>
                    <input
                      type="text"
                      disabled={!canEditSettings || !storePickupEnabledDraft}
                      value={storePickupAddressDraft}
                      onChange={(e) => setStorePickupAddressDraft(e.target.value)}
                      placeholder="Pickup address (e.g. Sarit Centre, 1st Floor)"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      disabled={!canEditSettings || !storePickupEnabledDraft}
                      value={storePickupHoursDraft}
                      onChange={(e) => setStorePickupHoursDraft(e.target.value)}
                      placeholder="Pickup hours (e.g. Mon–Sat 9am–6pm)"
                      className={inputClass}
                    />
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                    <label className="flex items-center justify-between gap-2 text-sm font-semibold text-[#0B1026] dark:text-white cursor-pointer">
                      <span className="inline-flex items-center gap-2">
                        <Truck className="w-4 h-4 text-[#0D9488]" />
                        Enable Delivery
                      </span>
                      <input
                        type="checkbox"
                        disabled={!canEditSettings}
                        checked={storeDeliveryEnabledDraft}
                        onChange={(e) => setStoreDeliveryEnabledDraft(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                    </label>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Flat Delivery Fee (KES, 0 = Free)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={50000}
                        disabled={!canEditSettings || !storeDeliveryEnabledDraft}
                        value={storeDeliveryFeeDraft}
                        onChange={(e) => setStoreDeliveryFeeDraft(Number(e.target.value))}
                        className={`${inputClass} font-mono-num`}
                      />
                    </div>
                    <input
                      type="text"
                      disabled={!canEditSettings || !storeDeliveryEnabledDraft}
                      value={storeDeliveryAreaDraft}
                      onChange={(e) => setStoreDeliveryAreaDraft(e.target.value)}
                      placeholder="Coverage area (e.g. Nairobi & Kiambu)"
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              {canEditSettings && (
                <button
                  type="button"
                  onClick={handleSavePreferences}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold cursor-pointer"
                >
                  Save Preferences
                </button>
              )}
            </div>
          </div>
        )}
      </main>

      {qrModalCamp !== undefined && (
        <QrPosterCard
          asModal
          org={org}
          campaign={qrModalCamp || undefined}
          shareUrl={shareUrl}
          onClose={() => setQrModalCamp(undefined)}
        />
      )}

      {showLinkPreview && (
        <PublicLinkPreview
          org={org}
          campaigns={campaigns}
          shareUrl={shareUrl}
          onClose={() => setShowLinkPreview(false)}
          onOpenLive={() => {
            setShowLinkPreview(false);
            onNavigate({ name: 'publicOrg', slug: org.slug });
          }}
          onOpenSettings={() => {
            setShowLinkPreview(false);
            if (isPlanActive) setTab('settings');
          }}
          onCustomizeAppearance={() => {
            setShowLinkPreview(false);
            if (isPlanActive) setTab('campaigns');
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 px-4 py-2.5 rounded-xl bg-[#0B1026] dark:bg-slate-800 text-white text-xs font-semibold shadow-xl inline-flex items-center gap-2 animate-ft-rise max-w-md"
        >
          <CheckCircle2 className="w-4 h-4 text-[#2DD4BF] shrink-0" />
          <span className="break-words">{toast}</span>
        </div>
      )}
    </div>
  );
}
