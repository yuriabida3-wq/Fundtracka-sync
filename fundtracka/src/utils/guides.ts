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
    slug: 'sell-event-tickets-mpesa-qr-kenya',
    path: '/guides/sell-event-tickets-mpesa-qr-kenya',
    kicker: 'Guide for Event Hosts & Promoters',
    title: 'How to Sell Event Tickets Online with M-Pesa & QR Codes in Kenya',
    seoTitle: 'Sell Event Tickets Online with M-Pesa Kenya – FundTracka',
    description:
      'Learn how to sell concert, gala, and workshop tickets with a shareable M-Pesa payment link, single-use QR tickets, and phone door scanning that stops fake SMS screenshots.',
    directAnswer:
      'Create a FundTracka event page, connect your own M-Pesa Buy Goods Till or Paybill with the guided setup wizard, add your ticket tiers (Early Bird, Regular, VIP, or Free RSVP), and share one link on WhatsApp and Instagram. Every buyer pays via M-Pesa STK push and gets a single-use QR ticket scanned at the gate on any phone camera.',
    whyItHelps: [
      'Stops gate crashers using edited M-Pesa SMS screenshots or forwarded PDF tickets.',
      'Ticket revenue settles directly into your own Till or Paybill—no waiting days for payouts.',
      'Keep total ticket revenue private from the public page while showing available passes and event details.',
      'Branded receipts carry your event logo and double as the attendee door pass.',
      'Assign door staff their own scanner-only login so they can check in guests without seeing finances.',
    ],
    steps: [
      {
        title: 'Create your free account and connect your Till or Paybill',
        body: 'Verify your email with the 6-digit code, then use the Setup Wizard inside your dashboard to link your M-Pesa Buy Goods Till or Paybill. New accounts get a 7-day free launch trial once connected.',
      },
      {
        title: 'Add your event ticket tiers, photos, and venue details',
        body: 'Choose Event Tickets & Passes, upload up to 3 compressed event posters or venue photos, set ticket prices (or KES 0 for Free RSVP), ticket capacity, event date, and venue.',
      },
      {
        title: 'Preview your public link before sharing',
        body: 'Use the built-in Public Link Preview inside your workspace to confirm how your event page looks on phones and computers. Revenue totals stay hidden publicly unless you turn them on.',
      },
      {
        title: 'Share your click-and-pay link everywhere',
        body: 'Post your FundTracka link on Instagram bio, WhatsApp status, TikTok, and event flyers, or print the QR poster so attendees buy straight from their phones.',
      },
      {
        title: 'Scan QR passes at the door on event day',
        body: 'Open the built-in Door Camera Scanner on any smartphone. Each ticket flips from Valid to Checked In on the first scan and warns staff instantly if a duplicate code is presented.',
      },
    ],
    faqs: [
      {
        question: 'How does FundTracka compare to Ticketsasa or Hustlesasa?',
        answer:
          'FundTracka focuses on direct M-Pesa settlement into your own Till or Paybill with a flat KES 800 Event Pass (or monthly plans) instead of holding your money until after the event.',
      },
      {
        question: 'Can attendees reuse the same QR ticket screenshot twice?',
        answer:
          'No. Every ticket receives a unique code. The first scan checks the guest in; any second attempt shows an immediate Already Used warning with the original check-in time.',
      },
      {
        question: 'Does my public event page display how much money I have made?',
        answer:
          'No. Collected sales, expenses, and net profit stay strictly inside your dashboard unless you explicitly choose to make totals public.',
      },
      {
        question: 'Can I offer free RSVP tickets alongside paid VIP tiers?',
        answer:
          'Yes. Set a ticket price of KES 0 to issue instant free RSVP QR passes that still check in through the same door scanner.',
      },
      {
        question: 'What happens after the 7-day free trial?',
        answer:
          'Your saved event setup and tickets stay intact, while public payment links pause until you activate an Event Pass or monthly plan (promo coupons supported at checkout).',
      },
    ],
    ctaLabel: 'Start 7-day free trial',
    relatedSlug: 'mpesa-payment-link-kenya',
  },
  {
    slug: 'mpesa-payment-link-kenya',
    path: '/guides/mpesa-payment-link-kenya',
    kicker: 'Guide for Shops, Salons & Freelancers',
    title: 'How to Create a Click-and-Pay M-Pesa Payment Link in Kenya',
    seoTitle: 'M-Pesa Payment Link Generator Kenya – FundTracka',
    description:
      'Turn your M-Pesa Buy Goods Till or Paybill into one simple link where customers click, enter their phone number, pay by STK push, and get a branded receipt.',
    directAnswer:
      'With FundTracka, you connect your existing M-Pesa Buy Goods Till or Paybill via the setup wizard, add your product or service with up to 3 photos and a clear description, and receive a permanent short link (fundtracka.store/c/your-name) plus a printable QR code poster. Customers tap the link, pay via M-Pesa STK prompt, and get a receipt with your logo.',
    whyItHelps: [
      'No more typing out Till or Paybill numbers in WhatsApp chats or hoping buyers enter the right reference.',
      'Instant M-Pesa STK confirmation replaces manual SMS scrolling and fake screenshot checks.',
      'Your logo appears on every customer payment receipt and downloadable report.',
      'Gross revenue stays private inside your workspace rather than visible to competitors on your public link.',
    ],
    steps: [
      {
        title: 'Sign up and verify your email',
        body: 'Create your FundTracka account with your business name and short link, then confirm your email with the 6-digit code. You receive a free WhatsApp welcome alert with your workspace link.',
      },
      {
        title: 'Connect your Till or Paybill using the Setup Wizard',
        body: 'Launch the guided Nagato Setup Wizard from Step 2 in your workspace. Connect your Safaricom Buy Goods Till or Paybill with no manual gateway IDs or paper forms required.',
      },
      {
        title: 'Add products, services, or deposits with photos',
        body: 'Upload your business logo and up to 3 compressed images per item so buyers immediately recognize what they are paying for.',
      },
      {
        title: 'Share your link or print a counter QR poster',
        body: 'Send your payment link on WhatsApp, Instagram, or invoices—or print your QR poster for the reception desk or shop counter.',
      },
    ],
    faqs: [
      {
        question: 'Do customers need to install an app to pay?',
        answer:
          'No. They click your link in any phone browser, enter their M-Pesa number, confirm their PIN on the STK prompt, and receive an instant receipt.',
      },
      {
        question: 'Where does the customer payment go?',
        answer:
          'Directly into your own M-Pesa Buy Goods Till or Paybill connected via the setup wizard.',
      },
      {
        question: 'What is the prepaid Service Wallet used for?',
        answer:
          'Every account includes a free KES 150 starter Service Wallet credit for the 7-day trial. Top up afterward from KES 200 strictly to cover per-transaction processing fees and optional customer WhatsApp receipts (KES 1.50/message).',
      },
      {
        question: 'Can I preview my payment page before going live?',
        answer:
          'Yes. Every workspace includes a mobile and desktop Public Link Preview right beside your editor.',
      },
    ],
    ctaLabel: 'Create your payment link',
    relatedSlug: 'sell-event-tickets-mpesa-qr-kenya',
  },
  {
    slug: 'church-fundraising-mpesa-qr',
    path: '/guides/church-fundraising-mpesa-qr',
    kicker: 'Guide for Churches & Ministries',
    title: 'How to Run Church Fundraising with M-Pesa QR Codes in Kenya',
    seoTitle: 'Church Fundraising with M-Pesa QR Codes – FundTracka',
    description:
      'Step-by-step guide for Kenyan churches to collect offerings and building funds with M-Pesa QR posters, optional public goal progress, and read-only treasurer access.',
    directAnswer:
      'Connect your church M-Pesa Buy Goods Till or Paybill through the FundTracka setup wizard, create a fund with flexible giving amounts, and share the link or print a QR poster for pews and WhatsApp groups. Members pay straight to your church account while leaders track income, expenses, and team roles privately—or opt in to show goal progress publicly.',
    whyItHelps: [
      'Offerings and building gifts go directly into your church Till or Paybill.',
      'One link and printable QR poster reduces wrong Paybill or account number mistakes.',
      'Separate funds keep tithes, missions, and building projects easy to follow.',
      'Read-only accounts let treasurers or auditors view reports without editing anything.',
    ],
    steps: [
      {
        title: 'Verify your church email and create a page',
        body: 'Sign up with your church name and short link, then confirm your email with the 6-digit OTP code.',
      },
      {
        title: 'Link your Till or Paybill with the Setup Wizard',
        body: 'Launch the guided Setup Wizard in your dashboard to connect your church M-Pesa Buy Goods Till or Paybill securely.',
      },
      {
        title: 'Create a fund and choose public visibility',
        body: 'Add a project title such as Building & Mission Fund with flexible giving. Revenue totals remain private by default, or you can toggle public progress totals on for congregation transparency.',
      },
      {
        title: 'Print your QR poster and invite your committee',
        body: 'Print the QR poster for noticeboards and pews, share the link in WhatsApp groups, log vendor expenses, and add treasurers or auditors with read-only access.',
      },
    ],
    faqs: [
      {
        question: 'Does FundTracka hold our church offering money?',
        answer:
          'No. Payments go directly into your church Till or Paybill connected through the setup wizard.',
      },
      {
        question: 'Can we let our treasurer or auditor check records without editing anything?',
        answer:
          'Yes. Switch on read-only mode for any treasurer or auditor seat on the Organization plan.',
      },
      {
        question: 'Can we export PDF reports for committee meetings?',
        answer:
          'Yes. Generate print-ready branded PDF and CSV reports covering collected funds, expenses, and net balance.',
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
      'Learn how Kenyan landlords and caretakers track M-Pesa rent payments by house number, print a gate QR poster, log expenses, and export CSV and PDF records.',
    directAnswer:
      'Set up a FundTracka landlord page connected to your existing M-Pesa Paybill or Till via the setup wizard, add a fixed-price rent item with your list of house numbers, and share the link or print a gate QR poster. Every payment records the payer name, phone number, house number, amount, and M-Pesa receipt code inside your private dashboard.',
    whyItHelps: [
      'Tenants pick or enter their house number before paying, keeping reconciliation fast.',
      'Collected rent stays private on your dashboard—never visible on your public tenant link.',
      'Caretakers or accountants get restricted accounts with only the permissions you grant.',
      'Maintenance and utility expenses sit beside rent totals for clean monthly net reporting.',
    ],
    steps: [
      {
        title: 'Create your landlord or estate account',
        body: 'Sign up with your apartment or estate name and verify your email using the 6-digit code.',
      },
      {
        title: 'Connect your rent Paybill or Till',
        body: 'Use the Setup Wizard in Step 2 to connect your M-Pesa Paybill or Buy Goods Till.',
      },
      {
        title: 'Add house numbers and share your tenant link',
        body: 'Create a fixed-price Monthly Rent item with your house numbers listed, preview the public link, and share it in your tenant WhatsApp group or print the QR poster for the gate.',
      },
      {
        title: 'Review payments and export monthly reports',
        body: 'Track paid units, log repairs or utility expenses, and export clean PDF or CSV statements for accounting.',
      },
    ],
    faqs: [
      {
        question: 'Does rent money pass through a FundTracka account?',
        answer:
          'No. Rent paid through your page goes directly to your own M-Pesa Paybill or Till.',
      },
      {
        question: 'Can tenants see how much total rent other tenants have paid?',
        answer:
          'No. Collected rent totals and unit logs stay private inside your dashboard by default.',
      },
      {
        question: 'Can tenants receive WhatsApp rent receipts?',
        answer:
          'Optional automated WhatsApp receipts are available at KES 1.50 per message from your prepaid Service Wallet (minimum top-up KES 200) and can be toggled off anytime.',
      },
    ],
    ctaLabel: 'Set up your landlord page',
    relatedSlug: 'sell-event-tickets-mpesa-qr-kenya',
  },
];

export function getGuideBySlug(slug: string): GuideArticle | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

export function getGuideByPath(pathname: string): GuideArticle | undefined {
  const clean = pathname.replace(/\/+$/, '');
  return GUIDES.find((g) => g.path === clean);
}
