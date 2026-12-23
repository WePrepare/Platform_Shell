import nodemailer, { type Transporter } from "nodemailer";

import { deliverToOutbox, normaliseEmail, recordSentToOutbox } from "./auth.ts";
import { sesTransport } from "./sesTransport.ts";

type MailMessage = { from: string; to: string; subject: string; text: string };
type MailTransport = Pick<Transporter, "sendMail">;

export interface CodeDeliveryOptions {
  file: string;
  env?: Record<string, string | undefined>;
  transport?: MailTransport;
  warn?: (message: string) => void;
}

/**
 * Email through Amazon SES when MAIL_TRANSPORT=ses (needs MAIL_FROM and AWS_REGION; credentials come from
 * the AWS role), else through SMTP when SMTP_HOST is set; keep the current outbox delivery when neither is.
 * Either transport falls back to the outbox when a send fails.
 */
export function createCodeDelivery(
  options: CodeDeliveryOptions,
): (email: string, code: string) => Promise<void | false> | void {
  const env = options.env ?? process.env;
  const host = env.SMTP_HOST?.trim();
  const mailFrom = env.MAIL_FROM?.trim();
  let transport: MailTransport;

  if (env.MAIL_TRANSPORT?.trim().toLowerCase() === "ses") {
    const region = (env.AWS_REGION || env.AWS_DEFAULT_REGION)?.trim();
    if (!mailFrom || !region) throw new Error("MAIL_FROM and AWS_REGION are required when MAIL_TRANSPORT=ses.");
    transport = options.transport ?? sesTransport({ region, configurationSet: env.MAIL_CONFIGURATION_SET?.trim() || undefined });
  } else if (host) {
    const port = Number(env.SMTP_PORT);
    const user = env.SMTP_USER?.trim();
    const pass = env.SMTP_PASS;
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("SMTP_PORT must be a valid port number.");
    if (!user || !pass || !mailFrom) throw new Error("SMTP_USER, SMTP_PASS, and MAIL_FROM are required when SMTP_HOST is set.");
    transport = options.transport ?? nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
      auth: { user, pass },
    });
  } else {
    return deliverToOutbox(options.file);
  }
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
      // A86 (24 Dec audit, Codex CX37): a configured mail server that refused is a failed send, not a sent code.
      // The outbox copy stays for an operator; the student is told to try again instead of searching spam.
      return false;
    }
  };
}
