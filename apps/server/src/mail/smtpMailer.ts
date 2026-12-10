import nodemailer from "nodemailer";
import type { MailLocale, Mailer } from "./mailer";

// Malayalam and Hindi lines need native review before production use.
const COPY: Record<MailLocale, { subject: string; body: (code: string) => string }> = {
  "en-IN": {
    subject: "Your Sva sign-in code",
    body: (code) => `Your Sva sign-in code is ${code}. It works for 10 minutes. If you did not ask for it, ignore this email.`,
  },
  "ml-IN": {
    subject: "നിങ്ങളുടെ Sva സൈൻ-ഇൻ കോഡ്",
    body: (code) => `നിങ്ങളുടെ Sva സൈൻ-ഇൻ കോഡ് ${code} ആണ്. ഇത് 10 മിനിറ്റ് സാധുവാണ്. നിങ്ങൾ ആവശ്യപ്പെട്ടതല്ലെങ്കിൽ ഈ ഇമെയിൽ അവഗണിക്കുക.`,
  },
  "hi-IN": {
    subject: "आपका Sva साइन-इन कोड",
    body: (code) => `आपका Sva साइन-इन कोड ${code} है। यह 10 मिनट तक मान्य है। अगर आपने यह नहीं माँगा, तो इस ईमेल को अनदेखा करें।`,
  },
};

export function smtpMailer(smtpUrl: string, from: string): Mailer {
  const transport = nodemailer.createTransport(smtpUrl);
  return {
    async sendOtp(email, code, locale) {
      const c = COPY[locale];
      await transport.sendMail({ from, to: email, subject: c.subject, text: c.body(code) });
    },
  };
}
