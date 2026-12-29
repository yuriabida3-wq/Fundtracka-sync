export interface GuideStep {
  title: string;
  body: string;
}

export interface GuideFaq {
  question: string;
  answer: string;
}

export interface GuideArticle {
  slug: string;
  path: string;
  kicker: string;
  title: string;
  seoTitle: string;
  description: string;
  directAnswer: string;
  whyItHelps: string[];
  steps: GuideStep[];
  faqs: GuideFaq[];
  ctaLabel: string;
  relatedSlug: string;
}

export const GUIDES: GuideArticle[] = [
  {
    slug: 'church-fundraising-mpesa-qr',
    path: '/guides/church-fundraising-mpesa-qr',
    kicker: 'Guide for Churches & Ministries',
    title: 'How to Run Church Fundraising with M-Pesa QR Codes in Kenya',
    seoTitle: 'Church Fundraising with M-Pesa QR Codes – FundTracka',
    description:
      'Step-by-step guide for Kenyan churches to collect offerings and building funds with M-Pesa QR posters, live goals, expenses, and read-only treasurer access.',
    directAnswer:
      'Connect your church M-Pesa Buy Goods Till, Paybill, or Bank account to a FundTracka page, create a fund with an optional goal bar, and share the link or print a QR poster for pews, noticeboards, and WhatsApp groups. Members pay straight to your church account while leaders track collected totals, expenses, and team roles in one place.',
    whyItHelps: [
      'Offerings and project gifts go directly into your church Till, Paybill, or Bank account.',
      'One simple link and printable QR poster reduces wrong Paybill or account number mistakes on phones.',
      'Separate funds keep tithes, missions, and building projects easy to follow.',
      'Read-only accounts let treasurers or auditors view records without changing them.',
    ],
    steps: [
      {
        title: 'Verify your church email and create a page',
        body: 'Go to the setup page, pick Church / Ministry, enter your church name and short link, and verify your email with the 6-digit OTP code.',
      },
      {
        title: 'Enter your existing Till, Paybill, or Bank details',
        body: 'Add the church M-Pesa Buy Goods Till number, Paybill business number and account prefix, or bank Paybill and account number so payments go straight to your church.',
      },
      {
        title: 'Create a fund with a goal bar',
        body: 'Add a project title such as Building & Mission Fund, choose flexible amount giving so members can give any amount, and turn on the optional target goal progress bar.',
      },
      {
        title: 'Print your QR poster and share in WhatsApp groups',
        body: 'Download or print your QR poster for the entrance desk, noticeboard, or church bulletin, and share the link in your church WhatsApp groups for members giving from home.',
      },
      {
        title: 'Log expenses and control what is shown publicly',
        body: 'Record vendor expenses inside the dashboard to see Collected, Expenses, and Net Remaining totals. You decide whether expenses appear publicly on your church page.',
      },
      {
        title: 'Invite your committee with custom permissions',
        body: 'Add leaders, treasurers, or auditors with individual access toggles—including read-only mode—and export CSV or print-ready audit reports anytime.',
      },
    ],
    faqs: [
      {
        question: 'Does FundTracka hold our church offering money?',
        answer:
          'No. Payments go directly into your church registered M-Pesa Till, Paybill, or Bank account. FundTracka does not hold or pool church funds in a middleman wallet.',
      },
      {
        question: 'Can members give any amount toward a church project?',
        answer:
          'Yes. When creating a church fund, choose the flexible amount option so members can enter any amount they wish to give.',
      },
      {
        question: 'Can we let our treasurer or auditor check records without editing anything?',
        answer:
          'Yes. Owners can create unlimited team accounts on the Organization plan and switch on read-only mode for any treasurer or auditor.',
      },
      {
        question: 'Can we make a quick M-Pesa QR poster before creating an account?',
        answer:
          'Yes. Use the free M-Pesa QR poster tool to enter your church name and Till or Paybill number and download a printable poster right away. Note that it is an independent payment guide, not an official Safaricom QR.',
      },
      {
        question: 'What does it cost for a church?',
        answer:
          'Free to sign up. Paid plans start at KES 800 (Event Pass one-time). The Organization plan is KES 1,200 per month (20% off when billed annually) with unlimited links and team seats. Prepaid service wallet top-ups start at KES 200, and optional WhatsApp receipts are KES 1.50 per message and can be turned off anytime.',
      },
    ],
    ctaLabel: 'Set up your church page',
    relatedSlug: 'track-rent-paid-by-mpesa',
  },
  {
    slug: 'track-rent-paid-by-mpesa',
    path: '/guides/track-rent-paid-by-mpesa',
    kicker: 'Guide for Landlords & Estates',
    title: 'How to Track Rent Paid by M-Pesa Without Checking SMS All Day',
    seoTitle: 'How to Track Rent Paid by M-Pesa in Kenya – FundTracka',
    description:
      'Learn how Kenyan landlords and caretakers track M-Pesa rent payments by house number, print a gate QR poster, log expenses, and export CSV records.',
    directAnswer:
      'Set up a FundTracka landlord page linked to your existing M-Pesa Paybill, Till, or Bank account, add a fixed-price rent item with your list of house numbers, and share the link or print a QR poster for tenants. Every payment is recorded with the payer name, phone number, house number, amount, and M-Pesa receipt code inside your dashboard.',
    whyItHelps: [
      'Tenants choose or enter their house number before paying, so rent is easier to match to the right unit.',
      'Payments are saved in one dashboard instead of scrolling through personal phone SMS messages.',
      'Caretakers or accountants can log in with only the permissions you allow.',
      'Maintenance and utility expenses sit beside collected rent so you can see your net balance clearly.',
    ],
    steps: [
      {
        title: 'Create your landlord or estate account',
        body: 'Open the setup page, pick Landlord / Estate, enter your apartment or estate name, and verify your email using the 6-digit OTP code.',
      },
      {
        title: 'Connect your rent Paybill, Till, or Bank account',
        body: 'Enter your existing M-Pesa Paybill business number and account prefix (for example RENT), your Buy Goods Till, or your bank Paybill and account number.',
      },
      {
        title: 'Set up monthly rent and add your house numbers',
        body: 'Create a fixed-price Monthly Apartment Rent item (you can leave the target goal bar off) and list your units inside the dashboard so tenants select their house number when paying.',
      },
      {
        title: 'Share the link or pin a QR poster at the gate',
        body: 'Send your payment page link to your tenant WhatsApp group or print the QR poster for the caretaker desk or estate noticeboard.',
      },
      {
        title: 'Review paid rent, expenses, and export CSV',
        body: 'Check incoming payments with payer name, house number, and receipt code. Log repair or utility expenses, then export a CSV report for monthly accounting.',
      },
      {
        title: 'Add your caretaker with controlled access',
        body: 'Invite caretakers or property managers with individual permission toggles so they can view records or log expenses without changing your payout account.',
      },
    ],
    faqs: [
      {
        question: 'Does rent money pass through a FundTracka bank account?',
        answer:
          'No. Rent paid through your page goes directly to your own registered M-Pesa Paybill, Till, or Bank account.',
      },
      {
        question: 'How do I tell which tenant paid for which house?',
        answer:
          'You can add a unit prompt label and list of house numbers on your rent item. Each payment records the payer name, phone number, unit reference, amount, and M-Pesa reference code.',
      },
      {
        question: 'Can I turn off the fundraising goal bar for monthly rent?',
        answer:
          'Yes. During setup, simply leave the optional target goal progress bar unchecked so tenants only see the rent amount and house number selection.',
      },
      {
        question: 'Can I print a simple Paybill QR poster for free first?',
        answer:
          'Yes. Use the free M-Pesa QR poster tool to enter your estate name, Paybill number, and optional account prefix, then download a printable PNG. It opens a simple instruction page and is not an official Safaricom QR.',
      },
      {
        question: 'Can tenants receive WhatsApp rent receipts?',
        answer:
          'Optional automated WhatsApp receipts are available at KES 1.50 per message from your prepaid service wallet (minimum top-up KES 200) and can be paused anytime inside your workspace.',
      },
    ],
    ctaLabel: 'Set up your landlord page',
    relatedSlug: 'church-fundraising-mpesa-qr',
  },
];

export function getGuideBySlug(slug: string): GuideArticle | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

export function getGuideByPath(pathname: string): GuideArticle | undefined {
  const clean = pathname.replace(/\/+$/, '');
  return GUIDES.find((g) => g.path === clean);
}
