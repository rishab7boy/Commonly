import type { Language } from '../types/commonly';

export interface Translations {
  brand: {
    name: string;
    statement: string;
    tagline: string;
  };
  nav: {
    home: string;
    forms: string;
    calculators: string;
    documents: string;
    tools: string;
    everydayHelp: string;
    about: string;
    privacy: string;
    terms: string;
    contact: string;
    menu: string;
    closeMenu: string;
  };
  controls: {
    themeLight: string;
    themeDark: string;
    switchLanguage: string;
    commandPalette: string;
  };
  home: {
    headline: string;
    subline: string;
    inputLabel: string;
    inputPlaceholder: string;
    rotatingPrompts: string[];
    findButton: string;
    findingButton: string;
    emptyError: string;
    chipsLabel: string;
    chips: string[];
    tickerLabel: string;
    tickerItems: string[];
    popularTitle: string;
    popularSubtitle: string;
    popularCards: Array<{
      id: string;
      kicker: string;
      title: string;
      description: string;
      actionLabel: string;
      route: '/forms' | '/calculators' | '/tools' | '/documents' | '/everyday-help';
      tab?: string;
    }>;
    howItWorksTitle: string;
    howItWorksSubtitle: string;
    steps: Array<{
      number: string;
      title: string;
      description: string;
    }>;
    trustTitle: string;
    trustSubtitle: string;
    trustPoints: Array<{
      title: string;
      description: string;
    }>;
  };
  footer: {
    controlNotice: string;
    copyright: string;
  };
}

const en: Translations = {
  brand: {
    name: 'COMMONLY',
    statement: 'SOLUTIONS BUILT FOR EVERYONE.',
    tagline: 'Made for everyday life.',
  },
  nav: {
    home: 'Home',
    forms: 'Form Assistant',
    calculators: 'Calculators',
    documents: 'Documents',
    tools: 'Tools',
    everydayHelp: 'Everyday Help',
    about: 'About',
    privacy: 'Privacy',
    terms: 'Terms',
    contact: 'Contact',
    menu: 'Menu',
    closeMenu: 'Close',
  },
  controls: {
    themeLight: 'Light mode',
    themeDark: 'Dark mode',
    switchLanguage: 'हिन्दी',
    commandPalette: 'Quick search',
  },
  home: {
    headline: "Got a problem? Let's solve it.",
    subline:
      'From filling out applications and planning CGPA to handling everyday tasks, find practical solutions in one place.',
    inputLabel: 'Describe your task or problem',
    inputPlaceholder: 'Describe what you need help with...',
    rotatingPrompts: [
      'I need help filling out a scholarship form.',
      'I want 9 CGPA, how much SGPA do I need?',
      'I want to turn an image into a PDF.',
      'Help me write an application letter.',
      'Check my 75% attendance requirement.',
      'I need to prepare a resume for an internship.',
    ],
    findButton: 'Find my solution',
    findingButton: 'Searching your solution...',
    emptyError: 'Please describe what you need help with before continuing.',
    chipsLabel: 'Common requests',
    chips: [
      'I need help filling out a scholarship form.',
      'I want 9 CGPA, how much SGPA do I need?',
      'I want to turn an image into a PDF.',
      'Help me write an application letter.',
      'I need to prepare a resume for an internship.',
      'Attendance 75% calculator',
    ],
    tickerLabel: 'Everyday tasks supported',
    tickerItems: [
      'Scholarship application letter',
      'SGPA & CGPA calculator',
      'Target CGPA planner',
      '75% attendance tracker',
      'Exam countdown & study plan',
      'Fillable PDF reader',
      'Image to PDF in browser',
      'Merge & compress PDFs',
      'Application & cover letters',
      'Internship resume builder',
      'Document checklist builder',
      'Complaint & bill explainer',
    ],
    popularTitle: 'Popular solutions',
    popularSubtitle: 'Open any working tool directly, or describe your task above.',
    popularCards: [
      {
        id: 'scholarship-letter',
        kicker: 'Form Assistant',
        title: 'Scholarship application letter',
        description:
          'Step-by-step guided builder with field checks, live preview, and A4 PDF export.',
        actionLabel: 'Start guided form',
        route: '/forms',
        tab: 'scholarship',
      },
      {
        id: 'student-calculators',
        kicker: 'Student Calculators',
        title: 'SGPA, CGPA & target planner',
        description:
          'Editable grade scales, semester trend charts, what-if target slider, 75% attendance, and CGPA to % converter.',
        actionLabel: 'Open Calculators',
        route: '/calculators',
        tab: 'target',
      },
      {
        id: 'upload-pdf',
        kicker: 'Form Assistant',
        title: 'Upload & fill a blank PDF',
        description:
          'Inspect fillable PDF fields in your browser, read plain-language explanations, and download a filled copy.',
        actionLabel: 'Upload a PDF',
        route: '/forms',
        tab: 'upload',
      },
      {
        id: 'image-to-pdf',
        kicker: 'Browser Tools',
        title: 'Image to PDF & PDF tools',
        description:
          'Turn JPG/PNG into PDF, merge pages, compress structure, or resize photos locally without uploading files.',
        actionLabel: 'Open Tools',
        route: '/tools',
        tab: 'image-to-pdf',
      },
      {
        id: 'letters-resume',
        kicker: 'Documents',
        title: 'Letters & internship resume',
        description:
          'Write formal application letters, cover letters, or an editable resume and download as A4 PDF.',
        actionLabel: 'Open Documents',
        route: '/documents',
        tab: 'resume',
      },
      {
        id: 'complaint-bill',
        kicker: 'Everyday Help',
        title: 'Complaints & bill explainer',
        description:
          'Draft refund or warranty letters and break down confusing utility bills or fee notices.',
        actionLabel: 'Open Everyday Help',
        route: '/everyday-help',
        tab: 'complaint',
      },
    ],
    howItWorksTitle: 'How it works',
    howItWorksSubtitle: 'Four straightforward steps from question to finished document.',
    steps: [
      {
        number: '01',
        title: 'Describe',
        description:
          'Write what you are trying to complete in plain everyday words, or pick a tool directly.',
      },
      {
        number: '02',
        title: 'Understand',
        description:
          'See what information is needed, plain-language field help, and any official portal links.',
      },
      {
        number: '03',
        title: 'Complete',
        description:
          'Answer one clear step at a time with instant checks, or process images and PDFs locally.',
      },
      {
        number: '04',
        title: 'Review and use',
        description:
          'Inspect every detail in full preview, download your A4 PDF, and complete any official step yourself.',
      },
    ],
    trustTitle: 'Built for privacy and clarity',
    trustSubtitle: 'Simple safeguards so you stay in control of your personal details.',
    trustPoints: [
      {
        title: 'No sensitive credentials',
        description:
          'Commonly never asks for passwords, OTPs, PINs, or payment card details.',
      },
      {
        title: 'Stays in your browser',
        description:
          'Form answers remain in browser memory only and file tools process locally on your device. Delete everything with one click.',
      },
      {
        title: 'Clear official boundaries',
        description:
          'Guidance and prepared drafts are clearly separated from official submissions, with direct links to official portals.',
      },
    ],
  },
  footer: {
    controlNotice:
      'You stay in control. Review your information before downloading or submitting. Commonly helps prepare and understand tasks; final submission and approval remain subject to the relevant authority.',
    copyright: 'COMMONLY — Solutions built for everyone. Made for everyday life.',
  },
};

const hi: Translations = {
  brand: {
    name: 'COMMONLY',
    statement: 'SOLUTIONS BUILT FOR EVERYONE.',
    tagline: 'रोज़मर्रा की ज़िंदगी के लिए बनाया गया।',
  },
  nav: {
    home: 'होम',
    forms: 'फ़ॉर्म सहायक',
    calculators: 'कैलकुलेटर',
    documents: 'दस्तावेज़',
    tools: 'टूल्स',
    everydayHelp: 'रोज़मर्रा सहायता',
    about: 'हमारे बारे में',
    privacy: 'गोपनीयता',
    terms: 'शर्तें',
    contact: 'संपर्क',
    menu: 'मेनू',
    closeMenu: 'बंद करें',
  },
  controls: {
    themeLight: 'लाइट मोड',
    themeDark: 'डार्क मोड',
    switchLanguage: 'English',
    commandPalette: 'त्वरित खोज',
  },
  home: {
    headline: 'कोई समस्या है? आइए हल करें।',
    subline:
      'आवेदन फ़ॉर्म भरने और CGPA गणना से लेकर रोज़मर्रा के कामों तक, एक ही जगह पर व्यावहारिक समाधान पाएं।',
    inputLabel: 'अपनी समस्या या काम लिखें',
    inputPlaceholder: 'बताएं कि आपको किस काम में मदद चाहिए...',
    rotatingPrompts: [
      'मुझे छात्रवृत्ति फ़ॉर्म भरने में मदद चाहिए।',
      'I want 9 CGPA, how much SGPA do I need?',
      'मैं एक छवि को PDF में बदलना चाहता हूँ।',
      'आवेदन पत्र लिखने में मेरी मदद करें।',
      'मुझे इंटर्नशिप के लिए रिज्यूमे तैयार करना है।',
    ],
    findButton: 'समाधान खोजें',
    findingButton: 'समाधान खोज रहे हैं...',
    emptyError: 'कृपया आगे बढ़ने से पहले लिखें कि आपको किस काम में मदद चाहिए।',
    chipsLabel: 'आम अनुरोध',
    chips: [
      'I need help filling out a scholarship form.',
      'I want 9 CGPA, how much SGPA do I need?',
      'I want to turn an image into a PDF.',
      'Help me write an application letter.',
      'I need to prepare a resume for an internship.',
      'Attendance 75% calculator',
    ],
    tickerLabel: 'उपलब्ध रोज़मर्रा के कार्य',
    tickerItems: [
      'छात्रवृत्ति आवेदन पत्र',
      'SGPA और CGPA कैलकुलेटर',
      'लक्ष्य CGPA प्लानर',
      '75% उपस्थिति कैलकुलेटर',
      'फ़ॉर्म PDF रीडर',
      'ब्राउज़र में छवि से PDF',
      'PDF जोड़ें या संपीड़ित करें',
      'आवेदन और कवर लेटर',
      'इंटर्नशिप रिज्यूमे बिल्डर',
      'दस्तावेज़ चेकलिस्ट',
      'शिकायत और बिल व्याख्या',
    ],
    popularTitle: 'लोकप्रिय समाधान',
    popularSubtitle: 'सीधे किसी टूल को खोलें या ऊपर अपना काम लिखें।',
    popularCards: [
      {
        id: 'scholarship-letter',
        kicker: 'फ़ॉर्म सहायक',
        title: 'छात्रवृत्ति आवेदन पत्र',
        description:
          'फ़ील्ड जाँच, लाइव प्रीव्यू और A4 PDF डाउनलोड के साथ 10-चरणीय मार्गदर्शित पत्र निर्माण।',
        actionLabel: 'फ़ॉर्म शुरू करें',
        route: '/forms',
        tab: 'scholarship',
      },
      {
        id: 'student-calculators',
        kicker: 'छात्र कैलकुलेटर',
        title: 'SGPA, CGPA और लक्ष्य प्लानर',
        description:
          'संपादन योग्य ग्रेड स्केल, सेमेस्टर ट्रेंड चार्ट, लक्ष्य स्लाइडर, 75% उपस्थिति और CGPA से % रूपांतरण।',
        actionLabel: 'कैलकुलेटर खोलें',
        route: '/calculators',
        tab: 'target',
      },
      {
        id: 'upload-pdf',
        kicker: 'फ़ॉर्म सहायक',
        title: 'खाली PDF अपलोड करें और भरें',
        description:
          'ब्राउज़र में PDF फ़ील्ड पढ़ें, सरल भाषा में अर्थ समझें और भरा हुआ PDF डाउनलोड करें।',
        actionLabel: 'PDF अपलोड करें',
        route: '/forms',
        tab: 'upload',
      },
      {
        id: 'image-to-pdf',
        kicker: 'ब्राउज़र टूल्स',
        title: 'छवि से PDF और PDF टूल्स',
        description:
          'बिना सर्वर पर भेजे, अपने डिवाइस पर ही छवि को PDF बनाएं, PDF जोड़ें या फ़ाइल संरचना संपीड़ित करें।',
        actionLabel: 'टूल्स खोलें',
        route: '/tools',
        tab: 'image-to-pdf',
      },
      {
        id: 'letters-resume',
        kicker: 'दस्तावेज़',
        title: 'पत्र और इंटर्नशिप रिज्यूमे',
        description:
          'आवेदन पत्र, कवर लेटर या संपादन योग्य रिज्यूमे लिखें और A4 PDF डाउनलोड करें।',
        actionLabel: 'दस्तावेज़ खोलें',
        route: '/documents',
        tab: 'resume',
      },
      {
        id: 'complaint-bill',
        kicker: 'रोज़मर्रा सहायता',
        title: 'शिकायत पत्र और बिल व्याख्या',
        description:
          'रिफ़ंड या वारंटी पत्र तैयार करें और कठिन बिल या नोटिस को सरल भाषा में समझें।',
        actionLabel: 'सहायता खोलें',
        route: '/everyday-help',
        tab: 'complaint',
      },
    ],
    howItWorksTitle: 'यह कैसे काम करता है',
    howItWorksSubtitle: 'समस्या से तैयार दस्तावेज़ तक चार स्पष्ट चरण।',
    steps: [
      {
        number: '01',
        title: 'बताएं',
        description: 'सरल शब्दों में लिखें कि आपको क्या पूरा करना है, या सीधे टूल चुनें।',
      },
      {
        number: '02',
        title: 'समझें',
        description: 'जानें कि कौन-सी जानकारी आवश्यक है, सरल निर्देश और आधिकारिक पोर्टल लिंक देखें।',
      },
      {
        number: '03',
        title: 'पूरा करें',
        description: 'सही जाँच के साथ एक-एक करके विवरण भरें या ब्राउज़र में फ़ाइल प्रोसेस करें।',
      },
      {
        number: '04',
        title: 'जांचें और उपयोग करें',
        description: 'पूरा प्रीव्यू देखें, A4 PDF डाउनलोड करें और आधिकारिक पोर्टल पर अंतिम चरण पूरा करें।',
      },
    ],
    trustTitle: 'गोपनीयता और स्पष्टता के लिए निर्मित',
    trustSubtitle: 'सरल सुरक्षा नियम ताकि आपकी जानकारी हमेशा आपके नियंत्रण में रहे।',
    trustPoints: [
      {
        title: 'कोई संवेदनशील विवरण नहीं',
        description: 'Commonly कभी भी पासवर्ड, OTP, PIN या कार्ड विवरण नहीं मांगता।',
      },
      {
        title: 'आपके ब्राउज़र में सुरक्षित',
        description:
          'फ़ॉर्म के उत्तर केवल मेमोरी में रहते हैं और फ़ाइल टूल्स आपके डिवाइस पर चलते हैं। एक क्लिक में सब हटाएं।',
      },
      {
        title: 'आधिकारिक सीमाएं स्पष्ट हैं',
        description:
          'तैयार ड्राफ्ट और मार्गदर्शन आधिकारिक सबमिशन से अलग हैं, और आधिकारिक पोर्टल के सीधे लिंक दिए जाते हैं।',
      },
    ],
  },
  footer: {
    controlNotice:
      'नियंत्रण आपके हाथ में है। डाउनलोड या जमा करने से पहले अपनी जानकारी जांच लें। Commonly कार्यों को तैयार करने और समझने में मदद करता है; अंतिम सबमिशन और स्वीकृति संबंधित प्राधिकरण के अधीन है।',
    copyright: 'COMMONLY — Solutions built for everyone. रोज़मर्रा की ज़िंदगी के लिए।',
  },
};

export function getTranslations(lang: Language): Translations {
  return lang === 'hi' ? hi : en;
}
