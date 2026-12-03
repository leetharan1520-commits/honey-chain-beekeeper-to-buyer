export type Lang = 'en' | 'ta';

export const translations = {
  en: {
    brand: 'Honey Chain',
    navMarketplace: 'Marketplace',
    navWorkspace: 'Workspace',
    navPassport: 'Verify Passport',
    navAgentsLedger: 'Agents & Ledger',
    navSetupRd: 'Setup & R&D',
    demoBanner: 'DEMO PREVIEW — Firebase not configured. Sample records, simulated sensors, and demo accounts are fictional.',
    heroKicker: 'Beekeeper-to-Buyer Traceability',
    heroTitle: 'Honest honey records from hive frame to sealed jar.',
    heroSubtitle:
      'Small-scale beekeepers track apiaries, harvest maturity, moisture evidence, and shared extraction. Buyers scan a jar QR code to inspect exactly who supplied or verified every claim.',
    enterBeekeeper: 'Open Beekeeper Workspace',
    browseHoney: 'Browse Available Honey',
    scanLookupPlaceholder: 'Enter public QR token (e.g. demo-sat-2026-a1)',
    openPassport: 'View Passport',
    sellerPriceLabel: 'Seller-entered price',
    qrDisclaimer:
      'A QR code links to recorded batch history; it does not by itself prove honey purity or certify origin.',
    ledgerDisclaimer:
      'Tamper-evident prototype SHA-256 ledger: detects post-entry edits, not whether an initial manual claim was true.',
    langToggleLabel: 'தமிழ்',
    whatIsVerified: 'What is verified?',
    milestonesTitle: 'Batch Milestones',
    labAndMoisture: 'Moisture & Laboratory Evidence',
    originAndPacker: 'Origin, Handling & Packer Details',
    publicOriginNote: 'Exact apiary GPS is stored privately and never published on customer QR pages.',
    sendEnquiry: 'Send Purchase Enquiry / Feedback',
    signInRequiredForBuyer: 'Sign in with a Buyer or Demo account to submit a purchase enquiry or feedback.',
    signInAction: 'Sign In / Demo Role',
  },
  ta: {
    brand: 'ஹனி செயின்',
    navMarketplace: 'சந்தை',
    navWorkspace: 'பணியகம்',
    navPassport: 'கடவுச்சீட்டு சரிபார்ப்பு',
    navAgentsLedger: 'முகவர்கள் & பதிவேடு',
    navSetupRd: 'அமைப்பு & ஆராய்ச்சி',
    demoBanner: 'மாதிரி முன்னோட்டம் — Firebase இணைக்கப்படவில்லை. மாதிரி பதிவுகள் மற்றும் சென்சார் தரவுகள் கற்பனையானவை.',
    heroKicker: 'தேனீ வளர்ப்பாளர் முதல் நுகர்வோர் வரை',
    heroTitle: 'கூடு முதல் ஜாடி வரை வெளிப்படையான தேன் பதிவுகள்.',
    heroSubtitle:
      'தேனீ வளர்ப்பாளர்கள் பண்ணைகள், அறுவடை முதிர்ச்சி, ஈரப்பதம் மற்றும் செயலாக்க ஆதாரங்களை பதிவு செய்யலாம். நுகர்வோர் QR குறியீட்டை ஸ்கேன் செய்து யார் எந்த தகவலை சரிபார்த்தார்கள் என்பதை பார்க்கலாம்.',
    enterBeekeeper: 'தேனீ வளர்ப்பாளர் பணியகம்',
    browseHoney: 'தேன் பட்டியலைப் பார்க்க',
    scanLookupPlaceholder: 'QR டோக்கனை உள்ளிடவும் (எ.கா. demo-sat-2026-a1)',
    openPassport: 'பாஸ்போர்ட் பார்க்க',
    sellerPriceLabel: 'விற்பனையாளர் நிர்ணயித்த விலை',
    qrDisclaimer:
      'QR குறியீடு பதிவு செய்யப்பட்ட தொகுதி வரலாற்றை மட்டுமே காட்டும்; இது தேனின் தூய்மையை தானாக நிரூபிக்காது.',
    ledgerDisclaimer:
      'SHA-256 மாற்றம்-கண்டறியும் மாதிரி பதிவேடு: பதிவு செய்த பின் மாற்றப்பட்டதை மட்டுமே கண்டறியும்.',
    langToggleLabel: 'English',
    whatIsVerified: 'எது சரிபார்க்கப்பட்டது?',
    milestonesTitle: 'தொகுதி மைல்கற்கள்',
    labAndMoisture: 'ஈரப்பதம் & ஆய்வக ஆதாரம்',
    originAndPacker: 'பகுதி, கையாளுதல் & பேக்கர் விவரங்கள்',
    publicOriginNote: 'துல்லியமான GPS இருப்பிடம் தனிப்பட்டதாக பாதுகாக்கப்படும்; பொது QR பக்கத்தில் காட்டப்படாது.',
    sendEnquiry: 'கொள்முதல் விசாரணை / கருத்து அனுப்புக',
    signInRequiredForBuyer: 'விசாரணை அல்லது கருத்து அனுப்ப வாங்குபவர் கணக்கில் உள்நுழையவும்.',
    signInAction: 'உள்நுழைக / மாதிரி',
  },
} as const;

export function t(lang: Lang, key: keyof typeof translations.en): string {
  return translations[lang][key] || translations.en[key];
}
