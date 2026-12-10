import type { ServerEnv } from "../env";
import type { Logger } from "../log";
import { devMailer } from "./devMailer";
import { smtpMailer } from "./smtpMailer";

export type MailLocale = "en-IN" | "ml-IN" | "hi-IN";

export interface Mailer {
  sendOtp(email: string, code: string, locale: MailLocale): Promise<void>;
}

// SMTP when configured; the console dev mailer only for keyless or development runs.
// Tests always inject their own Mailer so codes never reach CI output.
export function selectMailer(env: ServerEnv, logger: Logger): Mailer {
  if (env.SMTP_URL && env.MAIL_FROM) return smtpMailer(env.SMTP_URL, env.MAIL_FROM);
  if (env.SVA_KEYLESS_DEV || env.NODE_ENV === "development") return devMailer(logger);
  throw new Error("No mailer: set SMTP_URL and MAIL_FROM");
}
