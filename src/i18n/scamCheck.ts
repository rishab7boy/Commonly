import type { Language } from '../types/commonly';
import type { ScamRiskLevel, ScamSignalId } from '../utils/scamCheck/analyzer';

export interface ScamSampleItem {
  id: string;
  label: string;
  message: string;
}

export interface ScamPatternGuideItem {
  title: string;
  description: string;
  watchFor: string;
}

export interface ScamFaqItem {
  question: string;
  answer: string;
}

export interface ScamCheckCopy {
  badge: string;
  title: string;
  subtitle: string;
  privacyTitle: string;
  privacyBody: string;
  inputLabel: string;
  inputPlaceholder: string;
  inputHint: string;
  samplesLabel: string;
  samples: ScamSampleItem[];
  checkButton: string;
  clearButton: string;
  copySummaryButton: string;
  copiedSummaryLabel: string;
  copyFailedLabel: string;
  emptyError: string;
  resultHeading: string;
  scoreLabel: string;
  outOf: string;
  levelLabels: Record<ScamRiskLevel, string>;
  levelSummaries: Record<ScamRiskLevel, string>;
  lowScoreDisclaimer: string;
  signalsHeading: string;
  noSignalsText: string;
  matchedTextLabel: string;
  reasonLabel: string;
  pointsSuffix: string;
  signalReasons: Record<ScamSignalId, string>;
  nextStepsHeading: string;
  nextSteps: string[];
  helplineHeading: string;
  helplineBody: string;
  helplineNumberLabel: string;
  helplinePortalLabel: string;
  portalUrl: string;
  backToolsLabel: string;
  scoringHeading: string;
  scoringIntro: string;
  scoringThresholds: Array<{ range: string; label: string; meaning: string }>;
  scoringRulesHeading: string;
  scoringRuleLabels: Record<ScamSignalId, string>;
  patternsHeading: string;
  patternsIntro: string;
  patterns: ScamPatternGuideItem[];
  faqHeading: string;
  faqs: ScamFaqItem[];
  limitationsNote: string;
}

const en: ScamCheckCopy = {
  badge: 'Browser-only safety tool',
  title: 'ScamCheck',
  subtitle:
    'Paste a suspicious SMS or WhatsApp message to spot common warning signs before you reply, click a link, or make a payment.',
  privacyTitle: 'Checked privately on your device',
  privacyBody:
    'On this ScamCheck page, your pasted message is analysed strictly inside your browser. It is never sent to our server or AI, and never saved in the database, recent-tool history, logs, or localStorage.',
  inputLabel: 'Paste the SMS or WhatsApp message',
  inputPlaceholder:
    'Example: Your account will be blocked. Update KYC immediately http://bit.ly/example',
  inputHint: 'Works with English, Hindi, and Hinglish messages.',
  samplesLabel: 'Try an example (runs in browser):',
  samples: [
    {
      id: 'kyc',
      label: 'Fake KYC SMS',
      message:
        'Your bank account will be blocked. Update KYC immediately http://bit.ly/verify-now',
    },
    {
      id: 'hindi',
      label: 'Hindi OTP threat',
      message: 'आपका खाता बंद हो जाएगा, तुरंत ओटीपी बताएं',
    },
    {
      id: 'prize',
      label: 'Prize / lottery link',
      message: 'Congratulations! You have won a lottery prize. Click here https://claim-prize.xyz',
    },
    {
      id: 'advice',
      label: 'Genuine OTP safety notice',
      message: '123456 is your OTP. Do not share the OTP with anyone.',
    },
  ],
  checkButton: 'Check message',
  clearButton: 'Clear',
  copySummaryButton: 'Copy check summary',
  copiedSummaryLabel: 'Summary copied',
  copyFailedLabel: 'Could not copy',
  emptyError: 'Please paste a message first.',
  resultHeading: 'Check result',
  scoreLabel: 'Risk score',
  outOf: '/ 100',
  levelLabels: {
    'High risk': 'High risk',
    'Be careful': 'Be careful',
    'Few warning signs': 'Few warning signs',
  },
  levelSummaries: {
    'High risk': 'Multiple strong warning signs were found in this message.',
    'Be careful': 'Some warning signs were found. Verify independently before acting.',
    'Few warning signs': 'No major pattern combination stood out in this automated check.',
  },
  lowScoreDisclaimer:
    'Important: A low score does not mean the message is safe. New scams may not match these rules.',
  signalsHeading: 'Warning signs found',
  noSignalsText: 'No listed warning signs were matched in this message.',
  matchedTextLabel: 'Matched text',
  reasonLabel: 'Why it matters',
  pointsSuffix: 'pts',
  signalReasons: {
    secret: 'Mentions an OTP, PIN, CVV or password. Never share these.',
    urgency: 'Pressures you to act quickly.',
    threat: 'Threatens to block, cut off or arrest.',
    reward: 'Promises money or a prize you did not expect.',
    action: 'Asks you to click, install, verify or pay.',
    'link-shortener': 'Uses a shortened link that hides the real website.',
    'link-domain': 'Link ends in a domain often seen in spam.',
    'link-http': 'Link is not encrypted (http).',
  },
  nextStepsHeading: 'What to do next',
  nextSteps: [
    'Do not click links in the message.',
    'Never share an OTP or PIN with anyone.',
    'Verify using the official phone number listed on the organisation’s official website.',
    'If money was lost, call 1930, tell your bank immediately, and report at https://cybercrime.gov.in.',
  ],
  helplineHeading: 'India Cyber Crime Helpline',
  helplineBody:
    'If you have lost money or shared sensitive banking details, act right away:',
  helplineNumberLabel: 'Call 1930',
  helplinePortalLabel: 'Report at cybercrime.gov.in',
  portalUrl: 'https://cybercrime.gov.in',
  backToolsLabel: 'Explore other Commonly tools',
  scoringHeading: 'How the risk score is calculated',
  scoringIntro:
    'ScamCheck checks your message against fixed phrase rules and link checks inside your browser. Points are added once per matched rule category plus each flagged link, capped at 100.',
  scoringThresholds: [
    {
      range: '0 – 29',
      label: 'Few warning signs',
      meaning: 'Does not mean the message is safe. Always verify unexpected requests directly.',
    },
    {
      range: '30 – 59',
      label: 'Be careful',
      meaning: 'One strong warning sign or a mix of smaller ones was detected.',
    },
    {
      range: '60 – 100',
      label: 'High risk',
      meaning: 'Multiple strong warning signs appeared together. Do not click or pay.',
    },
  ],
  scoringRulesHeading: 'Rule weights used on this page',
  scoringRuleLabels: {
    secret: 'OTP, PIN, CVV, or password request',
    threat: 'Threat to block, suspend, disconnect, or arrest',
    reward: 'Unexpected prize, lottery, cashback, or daily-earn offer',
    'link-shortener': 'Shortened link (bit.ly, tinyurl.com, etc.)',
    'link-domain': 'Domain often seen in spam (.xyz, .top, .click, .tk, .icu, .buzz)',
    urgency: 'Urgency pressure (urgent, immediately, 24 hours, today only)',
    action: 'Click, KYC/PAN update, app install, AnyDesk/TeamViewer, QR, or fee',
    'link-http': 'Unencrypted link (http://)',
  },
  patternsHeading: 'Common scam patterns to watch for',
  patternsIntro:
    'Real banks, government offices, and delivery services do not ask for OTPs or UPI PINs over SMS or WhatsApp.',
  patterns: [
    {
      title: 'Fake KYC or account-block alerts',
      description:
        'Claims your bank account, SIM, or electricity will be blocked today unless you click a link immediately.',
      watchFor: '“will be blocked”, “update KYC”, shortened links',
    },
    {
      title: 'OTP, UPI PIN, or password requests',
      description:
        'Asks you to read out, forward, or enter a one-time password, UPI PIN, CVV, or account password.',
      watchFor: '“share OTP”, “UPI PIN”, “CVV”, “ओटीपी बताएं”',
    },
    {
      title: 'Digital arrest & legal threats',
      description:
        'Uses fear of arrest warrants, police cases, or immediate legal action to stop you from thinking or verifying.',
      watchFor: '“digital arrest”, “arrest warrant”, “legal action”, “गिरफ्तार”',
    },
    {
      title: 'Unexpected prizes, jobs, or fees',
      description:
        'Promises lottery wins, free gifts, cashback, or easy daily earnings, often followed by a small processing fee.',
      watchFor: '“you have won”, “earn daily”, “processing fee”, “scan the QR”',
    },
    {
      title: 'Remote-access app traps',
      description:
        'Asks you to install screen-sharing software to “fix” a refund or KYC problem so scammers can see your phone.',
      watchFor: '“download the app”, “AnyDesk”, “TeamViewer”',
    },
  ],
  faqHeading: 'Frequently asked questions',
  faqs: [
    {
      question: 'Does ScamCheck send my pasted message to a server or AI?',
      answer:
        'No — on this ScamCheck page, analysis runs completely inside your browser memory. Note that text typed into the general AI assistant or homepage search bar is handled separately and can be sent to the server for routing or replies.',
    },
    {
      question: 'If the score is 0, is the message guaranteed safe?',
      answer:
        'No. A low score only means none of this page’s fixed phrases or link checks matched. Scammers regularly change wording, use voice calls, or copy official templates. Always verify independently.',
    },
    {
      question: 'Why did “Do not share the OTP with anyone” score 0?',
      answer:
        'Safety warnings starting with “do not”, “don’t”, or “never” followed by “share/send/tell” are skipped by the rule matcher so genuine bank OTP notices are not flagged as requests.',
    },
    {
      question: 'What should I do if I already clicked a link or sent money?',
      answer:
        'Disconnect suspicious remote-access apps, change affected passwords from a clean device, call your bank immediately, call 1930, and file a report at https://cybercrime.gov.in.',
    },
  ],
  limitationsNote:
    'ScamCheck looks for fixed phrases and link patterns locally in your browser. It cannot verify who sent a message or guarantee whether any message is genuine or fraudulent.',
};

const hi: ScamCheckCopy = {
  badge: 'केवल ब्राउज़र में चलने वाला सुरक्षा टूल',
  title: 'ScamCheck (स्कैमचेक)',
  subtitle:
    'किसी संदिग्ध SMS या WhatsApp संदेश को यहाँ पेस्ट करें और जवाब देने, लिंक खोलने या भुगतान करने से पहले आम चेतावनी संकेत देखें।',
  privacyTitle: 'आपके डिवाइस पर ही निजी जाँच',
  privacyBody:
    'इस ScamCheck पेज पर आपका पेस्ट किया गया संदेश केवल आपके ब्राउज़र के अंदर ही जाँचा जाता है। इसे कभी भी हमारे सर्वर या AI पर नहीं भेजा जाता, और न ही डेटाबेस, रीसेंट-टूल हिस्ट्री, लॉग्स या localStorage में सेव किया जाता है।',
  inputLabel: 'SMS या WhatsApp संदेश पेस्ट करें',
  inputPlaceholder:
    'उदाहरण: आपका खाता बंद हो जाएगा, तुरंत ओटीपी बताएं http://bit.ly/example',
  inputHint: 'अंग्रेज़ी, हिंदी और हिंग्लिश संदेशों पर काम करता है।',
  samplesLabel: 'उदाहरण आज़माएँ (केवल ब्राउज़र में चलता है):',
  samples: [
    {
      id: 'kyc',
      label: 'नकली KYC SMS',
      message:
        'Your bank account will be blocked. Update KYC immediately http://bit.ly/verify-now',
    },
    {
      id: 'hindi',
      label: 'हिंदी OTP धमकी',
      message: 'आपका खाता बंद हो जाएगा, तुरंत ओटीपी बताएं',
    },
    {
      id: 'prize',
      label: 'इनाम / लॉटरी लिंक',
      message: 'Congratulations! You have won a lottery prize. Click here https://claim-prize.xyz',
    },
    {
      id: 'advice',
      label: 'असली OTP सुरक्षा सूचना',
      message: '123456 is your OTP. Do not share the OTP with anyone.',
    },
  ],
  checkButton: 'संदेश जाँचें',
  clearButton: 'साफ़ करें',
  copySummaryButton: 'जाँच का सारांश कॉपी करें',
  copiedSummaryLabel: 'सारांश कॉपी हुआ',
  copyFailedLabel: 'कॉपी नहीं हो सका',
  emptyError: 'कृपया पहले कोई संदेश पेस्ट करें।',
  resultHeading: 'जाँच का परिणाम',
  scoreLabel: 'जोखिम स्कोर',
  outOf: '/ 100',
  levelLabels: {
    'High risk': 'अधिक जोखिम',
    'Be careful': 'सावधान रहें',
    'Few warning signs': 'कम चेतावनी संकेत',
  },
  levelSummaries: {
    'High risk': 'इस संदेश में कई गंभीर चेतावनी संकेत पाए गए हैं।',
    'Be careful': 'कुछ चेतावनी संकेत पाए गए हैं। कोई कदम उठाने से पहले अलग से पुष्टि करें।',
    'Few warning signs': 'इस स्वचालित जाँच में कोई बड़ा चेतावनी संयोजन नहीं मिला।',
  },
  lowScoreDisclaimer:
    'महत्वपूर्ण: कम स्कोर का मतलब यह नहीं है कि संदेश सुरक्षित है। नए तरीके के स्कैम इन नियमों में पकड़ में नहीं आ सकते।',
  signalsHeading: 'पाए गए चेतावनी संकेत',
  noSignalsText: 'इस संदेश में सूचीबद्ध चेतावनी संकेतों में से कोई मेल नहीं मिला।',
  matchedTextLabel: 'मिला हुआ टेक्स्ट',
  reasonLabel: 'यह क्यों महत्वपूर्ण है',
  pointsSuffix: 'अंक',
  signalReasons: {
    secret: 'OTP, PIN, CVV या पासवर्ड का ज़िक्र है। इन्हें कभी किसी से साझा न करें।',
    urgency: 'जल्दी कार्रवाई करने का दबाव डाला जा रहा है।',
    threat: 'खाता बंद करने, कनेक्शन काटने या गिरफ़्तारी की धमकी दी गई है।',
    reward: 'बिना उम्मीद वाले पैसे या इनाम का लालच दिया गया है।',
    action: 'लिंक पर क्लिक करने, ऐप इंस्टॉल करने, वेरिफ़ाई करने या पैसे देने को कहा गया है।',
    'link-shortener': 'छोटा किया गया (शॉर्ट) लिंक है जो असली वेबसाइट को छिपाता है।',
    'link-domain': 'लिंक ऐसे डोमेन पर समाप्त होता है जो अक्सर स्पैम में दिखता है।',
    'link-http': 'लिंक एन्क्रिप्टेड (सुरक्षित) नहीं है (http)।',
  },
  nextStepsHeading: 'आगे क्या करें',
  nextSteps: [
    'संदेश में दिए गए किसी भी लिंक पर क्लिक न करें।',
    'किसी के साथ भी अपना OTP या PIN कभी साझा न करें।',
    'संस्था की आधिकारिक वेबसाइट पर दिए गए नंबर से अलग से पुष्टि करें।',
    'अगर पैसे चले गए हैं, तो तुरंत 1930 पर कॉल करें, अपने बैंक को सूचित करें और https://cybercrime.gov.in पर रिपोर्ट करें।',
  ],
  helplineHeading: 'भारत साइबर क्राइम हेल्पलाइन',
  helplineBody:
    'अगर आपके पैसे कट गए हैं या आपने संवेदनशील बैंक जानकारी साझा कर दी है, तो तुरंत कदम उठाएँ:',
  helplineNumberLabel: '1930 पर कॉल करें',
  helplinePortalLabel: 'cybercrime.gov.in पर रिपोर्ट करें',
  portalUrl: 'https://cybercrime.gov.in',
  backToolsLabel: 'Commonly के अन्य टूल देखें',
  scoringHeading: 'जोखिम स्कोर कैसे निकाला जाता है',
  scoringIntro:
    'ScamCheck आपके संदेश को ब्राउज़र में ही तय शब्दों और लिंक जाँचों से मिलाता है। हर मिले हुए नियम वर्ग और हर चिह्नित लिंक के अंक जोड़कर स्कोर निकाला जाता है (अधिकतम 100)।',
  scoringThresholds: [
    {
      range: '0 – 29',
      label: 'कम चेतावनी संकेत',
      meaning: 'इसका मतलब यह नहीं है कि संदेश सुरक्षित है। अनपेक्षित संदेश की अलग से पुष्टि करें।',
    },
    {
      range: '30 – 59',
      label: 'सावधान रहें',
      meaning: 'एक बड़ा चेतावनी संकेत या कुछ छोटे संकेत मिले हैं।',
    },
    {
      range: '60 – 100',
      label: 'अधिक जोखिम',
      meaning: 'कई गंभीर चेतावनी संकेत एक साथ मिले हैं। क्लिक या भुगतान न करें।',
    },
  ],
  scoringRulesHeading: 'इस पेज पर उपयोग किए गए नियम अंक',
  scoringRuleLabels: {
    secret: 'OTP, PIN, CVV या पासवर्ड की माँग',
    threat: 'खाता बंद, सस्पेंड, डिस्कनेक्ट या गिरफ़्तारी की धमकी',
    reward: 'अप्रत्याशित इनाम, लॉटरी, कैशबैक या रोज़ाना कमाई का वादा',
    'link-shortener': 'शॉर्ट लिंक (bit.ly, tinyurl.com आदि)',
    'link-domain': 'स्पैम में आम डोमेन (.xyz, .top, .click, .tk, .icu, .buzz)',
    urgency: 'जल्दी करने का दबाव (तुरंत, urgent, 24 घंटे, आज ही)',
    action: 'क्लिक, KYC/PAN अपडेट, ऐप इंस्टॉल, AnyDesk/TeamViewer, QR या फ़ीस',
    'link-http': 'असुरक्षित लिंक (http://)',
  },
  patternsHeading: 'आम स्कैम पैटर्न जिनसे बचें',
  patternsIntro:
    'असली बैंक, सरकारी विभाग और डिलीवरी कंपनियाँ SMS या WhatsApp पर कभी भी OTP या UPI PIN नहीं माँगतीं।',
  patterns: [
    {
      title: 'नकली KYC या खाता बंद होने की चेतावनी',
      description:
        'दावा करता है कि अगर आपने तुरंत लिंक पर क्लिक नहीं किया तो बैंक खाता, सिम या बिजली बंद हो जाएगी।',
      watchFor: '“बंद हो जाएगा”, “केवाईसी अपडेट”, शॉर्ट लिंक',
    },
    {
      title: 'OTP, UPI PIN या पासवर्ड माँगना',
      description:
        'आपसे OTP, UPI PIN, CVV या पासवर्ड बताने, भेजने या कहीं दर्ज करने को कहता है।',
      watchFor: '“share OTP”, “UPI PIN”, “CVV”, “ओटीपी बताएं”',
    },
    {
      title: 'डिजिटल अरेस्ट और कानूनी धमकी',
      description:
        'गिरफ़्तारी वारंट, पुलिस केस या तुरंत कानूनी कार्रवाई का डर दिखाकर सोचने का समय नहीं देता।',
      watchFor: '“digital arrest”, “arrest warrant”, “legal action”, “गिरफ्तार”',
    },
    {
      title: 'अप्रत्याशित इनाम, नौकरी या फ़ीस',
      description:
        'लॉटरी, मुफ़्त गिफ़्ट, कैशबैक या रोज़ कमाई का वादा करता है और अक्सर छोटी प्रोसेसिंग फ़ीस या QR स्कैन करने को कहता है।',
      watchFor: '“लॉटरी”, “इनाम”, “processing fee”, “scan the QR”',
    },
    {
      title: 'रिमोट-एक्सेस ऐप का जाल',
      description:
        'रिफ़ंड या KYC ठीक करने के नाम पर स्क्रीन-शेयरिंग ऐप इंस्टॉल करने को कहता है।',
      watchFor: '“download the app”, “AnyDesk”, “TeamViewer”',
    },
  ],
  faqHeading: 'अक्सर पूछे जाने वाले सवाल',
  faqs: [
    {
      question: 'क्या ScamCheck मेरा संदेश सर्वर या AI पर भेजता है?',
      answer:
        'नहीं — इस ScamCheck पेज पर जाँच पूरी तरह आपके ब्राउज़र की मेमोरी में होती है। ध्यान दें कि सामान्य AI असिस्टेंट या होमपेज सर्च बार में टाइप किया गया टेक्स्ट अलग तरीके से प्रोसेस होता है और रूटिंग/जवाब के लिए सर्वर पर भेजा जा सकता है।',
    },
    {
      question: 'अगर स्कोर 0 आए, तो क्या संदेश पक्का सुरक्षित है?',
      answer:
        'नहीं। कम स्कोर का मतलब केवल इतना है कि इस पेज के तय शब्द या लिंक नियम नहीं मिले। ठग भाषा बदलते रहते हैं। किसी भी संदिग्ध संदेश की हमेशा आधिकारिक स्रोत से पुष्टि करें।',
    },
    {
      question: '“Do not share the OTP with anyone” का स्कोर 0 क्यों आया?',
      answer:
        'जो वाक्य “do not”, “don’t” या “never” के बाद “share/send/tell” से शुरू होते हैं उन्हें सुरक्षा चेतावनी माना जाता है, ताकि असली बैंक OTP संदेश ग़लत रूप से चिह्नित न हों।',
    },
    {
      question: 'अगर मैंने पहले ही लिंक खोल दिया या पैसे भेज दिए तो क्या करूँ?',
      answer:
        'किसी भी संदिग्ध स्क्रीन-शेयरिंग ऐप को हटाएँ, दूसरे सुरक्षित डिवाइस से पासवर्ड बदलें, तुरंत अपने बैंक से संपर्क करें, 1930 पर कॉल करें और https://cybercrime.gov.in पर रिपोर्ट दर्ज करें।',
    },
  ],
  limitationsNote:
    'ScamCheck आपके ब्राउज़र में तय शब्दों और लिंक पैटर्न की जाँच करता है। यह यह पुष्टि नहीं कर सकता कि संदेश किसने भेजा है या कोई संदेश पूरी तरह असली है या नकली।',
};

export function getScamCheckCopy(language: Language): ScamCheckCopy {
  return language === 'hi' ? hi : en;
}
