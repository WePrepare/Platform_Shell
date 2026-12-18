import nodemailer, { type Transporter } from "nodemailer";

import { deliverToOutbox, normaliseEmail, recordSentToOutbox } from "./auth.ts";

type MailMessage = { from: string; to: string; subject: string; text: string };
type MailTransport = Pick<Transporter, "sendMail">;

export interface CodeDeliveryOptions {
  file: string;
  env?: Record<string, string | undefined>;
  transport?: MailTransport;
  warn?: (message: string) => void;
}

/** Use SMTP when configured; keep the current outbox delivery when it is not. */
export function createCodeDelivery(options: CodeDeliveryOptions): (email: string, code: string) => Promise<void> | void {
  const env = options.env ?? process.env;
  const host = env.SMTP_HOST?.trim();
  if (!host) return deliverToOutbox(options.file);

  const port = Number(env.SMTP_PORT);
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  const mailFrom = env.MAIL_FROM?.trim();
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("SMTP_PORT must be a valid port number.");
  if (!user || !pass || !mailFrom) throw new Error("SMTP_USER, SMTP_PASS, and MAIL_FROM are required when SMTP_HOST is set.");

  const transport = options.transport ?? nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    auth: { user, pass },
  });
  const fallback = deliverToOutbox(options.file);
  return async (email, code) => {
    const recipient = normaliseEmail(email);
    try {
      await transport.sendMail({
        from: `WePrepare <${mailFrom}>`,
        to: recipient,
        subject: "Your WePrepare sign-in code",
        text: `${code}\n\nThis code is valid for 10 minutes.\n\nIf you did not ask for this, ignore this email.`,
      } satisfies MailMessage);
      recordSentToOutbox(options.file, recipient);
    } catch (error) {
      (options.warn ?? console.warn)(`[auth] email delivery failed to ${recipient}: ${(error as Error).message}`);
      fallback(recipient, code);
    }
  };
}
