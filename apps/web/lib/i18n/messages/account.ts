import type { FeatureCatalog } from "../types";

const en = {
  "account.heading": "Account",
  "account.intro":
    "Signing in is optional. Sva works without an account, and your health records stay on this device.",
  "account.loading": "Checking account",
  "account.signIn.emailLabel": "Email address",
  "account.signIn.sendCode": "Send code",
  "account.signIn.codeSent":
    "We sent a 6-digit code to {email}. Enter it below. The code expires in 10 minutes.",
  "account.signIn.codeLabel": "6-digit code",
  "account.signIn.verify": "Sign in",
  "account.signIn.verifying": "Checking code",
  "account.signIn.changeEmail": "Change email",
  "account.signIn.processing":
    "Account sign-in runs on the Sva server. Your health records stay on this device.",
  "account.signedIn.asEmail": "Signed in as {email}",
  "account.signedIn.admin": "Admin",
  "account.signedIn.signOut": "Sign out",
  "account.signedIn.signingOut": "Signing out",
  "account.delete.start": "Delete my server account",
  "account.delete.copy":
    "Deletes your account, caregiver links, shared summaries, push/Telegram links and donor profile from the Sva server. Health records on this device are not touched. This cannot be undone.",
  "account.delete.confirm": "Yes, delete my server account",
  "account.delete.deleting": "Deleting server account",
  "account.delete.cancel": "Cancel",
  "account.delete.done":
    "Your server account was deleted. Health records on this device are still here.",
  "account.error.invalidEmail": "Enter a valid email address.",
  "account.error.invalidCode":
    "That code did not match. Check the newest email and try again.",
  "account.error.codeExpired":
    "That code can no longer be used. Send a new code.",
  "account.error.rateLimited":
    "Too many attempts. Wait a few minutes and try again.",
  "account.error.network":
    "Could not reach the Sva server. You can keep using Sva on this device and try again later.",
  "account.error.generic":
    "Something went wrong on the Sva server. Nothing on this device was changed.",
  "account.onboardingLink": "Sign in to connect your family (optional)",
} as const;

type K = keyof typeof en;

export const account: FeatureCatalog<K> = {
  en,
  ml: {
    "account.heading": { text: "അക്കൗണ്ട്", reviewed: false },
    "account.intro": {
      text: "സൈൻ ഇൻ ചെയ്യുന്നത് ഐച്ഛികമാണ്. അക്കൗണ്ട് ഇല്ലാതെയും Sva ഉപയോഗിക്കാം, നിങ്ങളുടെ ആരോഗ്യ രേഖകൾ ഈ ഉപകരണത്തിൽ തന്നെ സൂക്ഷിക്കും.",
      reviewed: false,
    },
    "account.loading": { text: "അക്കൗണ്ട് പരിശോധിക്കുന്നു", reviewed: false },
    "account.signIn.emailLabel": { text: "ഇമെയിൽ വിലാസം", reviewed: false },
    "account.signIn.sendCode": { text: "കോഡ് അയയ്ക്കുക", reviewed: false },
    "account.signIn.codeSent": {
      text: "{email} എന്ന വിലാസത്തിലേക്ക് 6 അക്ക കോഡ് അയച്ചിട്ടുണ്ട്. ഇത് താഴെ നൽകുക. കോഡിന്റെ കാലാവധി 10 മിനിറ്റാണ്.",
      reviewed: false,
    },
    "account.signIn.codeLabel": { text: "6 അക്ക കോഡ്", reviewed: false },
    "account.signIn.verify": { text: "സൈൻ ഇൻ ചെയ്യുക", reviewed: false },
    "account.signIn.verifying": { text: "കോഡ് പരിശോധിക്കുന്നു", reviewed: false },
    "account.signIn.changeEmail": { text: "ഇമെയിൽ മാറ്റുക", reviewed: false },
    "account.signIn.processing": {
      text: "അക്കൗണ്ട് സൈൻ ഇൻ Sva സെർവറിലാണ് നടക്കുന്നത്. നിങ്ങളുടെ ആരോഗ്യ രേഖകൾ ഈ ഉപകരണത്തിൽ തന്നെ തുടരും.",
      reviewed: false,
    },
    "account.signedIn.asEmail": {
      text: "സൈൻ ഇൻ ചെയ്തത്: {email}",
      reviewed: false,
    },
    "account.signedIn.admin": { text: "അഡ്മിൻ", reviewed: false },
    "account.signedIn.signOut": { text: "സൈൻ ഔട്ട് ചെയ്യുക", reviewed: false },
    "account.signedIn.signingOut": { text: "സൈൻ ഔട്ട് ചെയ്യുന്നു", reviewed: false },
    "account.delete.start": {
      text: "എന്റെ സെർവർ അക്കൗണ്ട് ഇല്ലാതാക്കുക",
      reviewed: false,
    },
    "account.delete.copy": {
      text: "Sva സെർവറിൽ നിന്ന് നിങ്ങളുടെ അക്കൗണ്ട്, കെയർഗിവർ ലിങ്കുകൾ, പങ്കിട്ട സംഗ്രഹങ്ങൾ, പുഷ്/Telegram ലിങ്കുകൾ, ഡോണർ പ്രൊഫൈൽ എന്നിവ ഇല്ലാതാകും. ഈ ഉപകരണത്തിലെ ആരോഗ്യ രേഖകൾക്ക് മാറ്റമൊന്നുമില്ല. ഇത് പഴയപടിയാക്കാനാവില്ല.",
      reviewed: false,
    },
    "account.delete.confirm": {
      text: "അതെ, എന്റെ സെർവർ അക്കൗണ്ട് ഇല്ലാതാക്കുക",
      reviewed: false,
    },
    "account.delete.deleting": {
      text: "സെർവർ അക്കൗണ്ട് ഇല്ലാതാക്കുന്നു",
      reviewed: false,
    },
    "account.delete.cancel": { text: "റദ്ദാക്കുക", reviewed: false },
    "account.delete.done": {
      text: "നിങ്ങളുടെ സെർവർ അക്കൗണ്ട് ഇല്ലാതാക്കി. ഈ ഉപകരണത്തിലെ ആരോഗ്യ രേഖകൾ ഇപ്പോഴും ഉണ്ട്.",
      reviewed: false,
    },
    "account.error.invalidEmail": {
      text: "സാധുവായ ഇമെയിൽ വിലാസം നൽകുക.",
      reviewed: false,
    },
    "account.error.invalidCode": {
      text: "കോഡ് ചേരുന്നില്ല. ഏറ്റവും പുതിയ ഇമെയിൽ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.",
      reviewed: false,
    },
    "account.error.codeExpired": {
      text: "ഈ കോഡ് ഇനി ഉപയോഗിക്കാനാവില്ല. പുതിയ കോഡ് അയയ്ക്കുക.",
      reviewed: false,
    },
    "account.error.rateLimited": {
      text: "ശ്രമങ്ങൾ കൂടുതലായി. കുറച്ച് മിനിറ്റ് കാത്തിരുന്ന് വീണ്ടും ശ്രമിക്കുക.",
      reviewed: false,
    },
    "account.error.network": {
      text: "Sva സെർവറുമായി ബന്ധപ്പെടാനായില്ല. ഈ ഉപകരണത്തിൽ Sva തുടർന്നും ഉപയോഗിക്കാം, പിന്നീട് വീണ്ടും ശ്രമിക്കുക.",
      reviewed: false,
    },
    "account.error.generic": {
      text: "Sva സെർവറിൽ എന്തോ പിഴവ് സംഭവിച്ചു. ഈ ഉപകരണത്തിൽ ഒന്നും മാറ്റിയിട്ടില്ല.",
      reviewed: false,
    },
    "account.onboardingLink": {
      text: "കുടുംബത്തെ ബന്ധിപ്പിക്കാൻ സൈൻ ഇൻ ചെയ്യുക (ഐച്ഛികം)",
      reviewed: false,
    },
  },
  hi: {
    "account.heading": { text: "खाता", reviewed: false },
    "account.intro": {
      text: "साइन इन करना वैकल्पिक है। बिना खाते के भी Sva चलता है, और आपके स्वास्थ्य रिकॉर्ड इसी डिवाइस पर रहते हैं।",
      reviewed: false,
    },
    "account.loading": { text: "खाता जाँचा जा रहा है", reviewed: false },
    "account.signIn.emailLabel": { text: "ईमेल पता", reviewed: false },
    "account.signIn.sendCode": { text: "कोड भेजें", reviewed: false },
    "account.signIn.codeSent": {
      text: "हमने {email} पर 6 अंकों का कोड भेजा है। इसे नीचे दर्ज करें। कोड 10 मिनट में समाप्त हो जाएगा।",
      reviewed: false,
    },
    "account.signIn.codeLabel": { text: "6 अंकों का कोड", reviewed: false },
    "account.signIn.verify": { text: "साइन इन करें", reviewed: false },
    "account.signIn.verifying": { text: "कोड जाँचा जा रहा है", reviewed: false },
    "account.signIn.changeEmail": { text: "ईमेल बदलें", reviewed: false },
    "account.signIn.processing": {
      text: "खाता साइन-इन Sva सर्वर पर चलता है। आपके स्वास्थ्य रिकॉर्ड इसी डिवाइस पर रहते हैं।",
      reviewed: false,
    },
    "account.signedIn.asEmail": {
      text: "इस खाते से साइन इन है: {email}",
      reviewed: false,
    },
    "account.signedIn.admin": { text: "एडमिन", reviewed: false },
    "account.signedIn.signOut": { text: "साइन आउट करें", reviewed: false },
    "account.signedIn.signingOut": {
      text: "साइन आउट हो रहा है",
      reviewed: false,
    },
    "account.delete.start": { text: "मेरा सर्वर खाता हटाएँ", reviewed: false },
    "account.delete.copy": {
      text: "Sva सर्वर से आपका खाता, केयरगिवर लिंक, साझा सारांश, पुश/Telegram लिंक और डोनर प्रोफ़ाइल हट जाएंगे। इस डिवाइस के स्वास्थ्य रिकॉर्ड नहीं बदले जाएंगे। यह वापस नहीं हो सकता।",
      reviewed: false,
    },
    "account.delete.confirm": {
      text: "हाँ, मेरा सर्वर खाता हटाएँ",
      reviewed: false,
    },
    "account.delete.deleting": {
      text: "सर्वर खाता हटाया जा रहा है",
      reviewed: false,
    },
    "account.delete.cancel": { text: "रद्द करें", reviewed: false },
    "account.delete.done": {
      text: "आपका सर्वर खाता हटा दिया गया है। इस डिवाइस के स्वास्थ्य रिकॉर्ड अब भी मौजूद हैं।",
      reviewed: false,
    },
    "account.error.invalidEmail": {
      text: "मान्य ईमेल पता दर्ज करें।",
      reviewed: false,
    },
    "account.error.invalidCode": {
      text: "कोड मेल नहीं खाया। सबसे नया ईमेल देखें और फिर कोशिश करें।",
      reviewed: false,
    },
    "account.error.codeExpired": {
      text: "यह कोड अब इस्तेमाल नहीं किया जा सकता। नया कोड भेजें।",
      reviewed: false,
    },
    "account.error.rateLimited": {
      text: "बहुत ज़्यादा प्रयास हो गए। कुछ मिनट बाद फिर कोशिश करें।",
      reviewed: false,
    },
    "account.error.network": {
      text: "Sva सर्वर तक नहीं पहुँच सके। आप इस डिवाइस पर Sva चलाते रह सकते हैं, बाद में फिर कोशिश करें।",
      reviewed: false,
    },
    "account.error.generic": {
      text: "Sva सर्वर पर कुछ गड़बड़ हुई। इस डिवाइस पर कुछ नहीं बदला गया।",
      reviewed: false,
    },
    "account.onboardingLink": {
      text: "परिवार को जोड़ने के लिए साइन इन करें (वैकल्पिक)",
      reviewed: false,
    },
  },
};
