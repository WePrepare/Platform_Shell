/**
 * Amazon SES as a mail transport for `createCodeDelivery` (./mail.ts): the same
 * `sendMail` the SMTP transport has, sent through the SESv2 API (AWS SDK v3).
 *
 * Credentials come from the SDK's default chain (the instance role on AWS), so no
 * password is kept in the shell's settings. The Region is passed in, never guessed:
 * the project has one assigned Region.
 *
 * While the SES account is in sandbox mode, SES refuses any recipient that is not a
 * verified identity; that error reaches `createCodeDelivery`, which logs it and falls
 * back to the outbox like any other failed send.
 */
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

export interface SesMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
}

/** The one method of the SDK client this module uses, so a test can stand in for SES. */
export interface SesClient {
  send(command: SendEmailCommand): Promise<unknown>;
}

export interface SesTransportOptions {
  region: string;
  /** Optional SES configuration set, for bounce and complaint tracking. */
  configurationSet?: string;
  client?: SesClient;
}

export function sesTransport(options: SesTransportOptions): { sendMail(message: SesMessage): Promise<void> } {
  const client: SesClient = options.client ?? new SESv2Client({ region: options.region });
  return {
    async sendMail(message) {
      await client.send(
        new SendEmailCommand({
          FromEmailAddress: message.from,
          Destination: { ToAddresses: [message.to] },
          ConfigurationSetName: options.configurationSet,
          Content: {
            Simple: {
              Subject: { Data: message.subject, Charset: "UTF-8" },
              Body: { Text: { Data: message.text, Charset: "UTF-8" } },
            },
          },
        }),
      );
    },
  };
}
