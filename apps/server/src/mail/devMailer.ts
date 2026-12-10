import type { Logger } from "../log";
import type { Mailer } from "./mailer";

// Prints the code to the console for local runs with no SMTP. Never selected in
// production or test (see selectMailer).
export function devMailer(logger: Logger): Mailer {
  logger.warn("dev mailer active: sign-in codes are printed to the console, not emailed");
  return {
    async sendOtp(email, code) {
      process.stdout.write(`[dev mailer] sign-in code for ${email}: ${code}\n`);
    },
  };
}
