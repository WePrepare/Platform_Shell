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

/** The configured way to send mail, or null when there is none. Throws on half a configuration. */
function mailTransport(
  env: Record<string, string | undefined>,
  given?: MailTransport,
): { transport: MailTransport; from: string } | null {
  const host = env.SMTP_HOST?.trim();
  const mailFrom = env.MAIL_FROM?.trim();
  if (env.MAIL_TRANSPORT?.trim().toLowerCase() === "ses") {
    const region = (env.AWS_REGION || env.AWS_DEFAULT_REGION)?.trim();
    if (!mailFrom || !region) throw new Error("MAIL_FROM and AWS_REGION are required when MAIL_TRANSPORT=ses.");
    const transport = given ?? sesTransport({ region, configurationSet: env.MAIL_CONFIGURATION_SET?.trim() || undefined });
    return { transport, from: `WePrepare <${mailFrom}>` };
  }
  if (!host) return null;
  const port = Number(env.SMTP_PORT);
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("SMTP_PORT must be a valid port number.");
  if (!user || !pass || !mailFrom) throw new Error("SMTP_USER, SMTP_PASS, and MAIL_FROM are required when SMTP_HOST is set.");
  const transport = given ?? nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    auth: { user, pass },
  });
  return { transport, from: `WePrepare <${mailFrom}>` };
}

/** Sends one message, and says whether it went. */
export type Mailer = (to: string, subject: string, text: string) => Promise<boolean>;

/** For messages that are not a sign-in code. Null without a mail transport: there is nobody to tell. */
export function createMailer(
  options: { env?: Record<string, string | undefined>; transport?: MailTransport; warn?: (message: string) => void } = {},
): Mailer | null {
  const mail = mailTransport(options.env ?? process.env, options.transport);
  if (!mail) return null;
  return async (to, subject, text) => {
    try {
      await mail.transport.sendMail({ from: mail.from, to: normaliseEmail(to), subject, text } satisfies MailMessage);
      return true;
    } catch (error) {
      (options.warn ?? console.warn)(`[shell] a message could not be sent: ${(error as Error).message}`);
      return false;
    }
  };
}

/**
 * Email through Amazon SES when MAIL_TRANSPORT=ses (needs MAIL_FROM and AWS_REGION; credentials come from
 * the AWS role), else through SMTP when SMTP_HOST is set; keep the current outbox delivery when neither is.
 * Either transport falls back to the outbox when a send fails.
 */
export function createCodeDelivery(
  options: CodeDeliveryOptions,
): (email: string, code: string) => Promise<void | false> | void {
  const mail = mailTransport(options.env ?? process.env, options.transport);
  if (!mail) return deliverToOutbox(options.file);
  const { transport, from } = mail;
  const fallback = deliverToOutbox(options.file);
  return async (email, code) => {
    const recipient = normaliseEmail(email);
    try {
      await transport.sendMail({
        from,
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
