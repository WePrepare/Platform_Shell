import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock } from "node:test";
import nodemailer from "nodemailer";

import { createCodeDelivery } from "../server/mail.ts";

const dir = mkdtempSync(join(tmpdir(), "weprepare-mail-"));
const outbox = join(dir, "auth_outbox.log");
try {
  let sent: unknown;
  const env = { SMTP_HOST: "smtp.example.test", SMTP_PORT: "587", SMTP_USER: "sender", SMTP_PASS: "secret", MAIL_FROM: "sender@example.test" };
  const factory = mock.method(nodemailer, "createTransport");
  try {
    for (const port of [587, 465, 2525]) {
      createCodeDelivery({ file: outbox, env: { ...env, SMTP_PORT: String(port) } });
      const config = factory.mock.calls.at(-1)!.arguments[0];
      assert.equal(config.secure, port === 465);
      assert.equal(config.requireTLS, port !== 465);
      assert.equal(config.connectionTimeout, 10000);
      assert.equal(config.greetingTimeout, 10000);
      assert.equal(config.socketTimeout, 20000);
    }
    console.log("✓ SMTP enforces TLS and limits connection, greeting and socket waits");
  } finally {
    factory.mock.restore();
  }
  const delivery = createCodeDelivery({ file: outbox, env, transport: { sendMail: async (message) => { sent = message; } } });
  await delivery("  Person@Gmail.com ", "123456");
  const message = sent as { from: string; to: string; subject: string; text: string };
  if (message.from !== "WePrepare <sender@example.test>" || message.to !== "person@gmail.com") throw new Error("SMTP message headers are wrong");
  if (message.subject !== "Your WePrepare sign-in code" || !message.text.includes("123456") || !message.text.includes("valid for 10 minutes") || !message.text.includes("If you did not ask for this, ignore this email.")) throw new Error("SMTP message body is incomplete");
  const successLog = readFileSync(outbox, "utf8");
  if (!successLog.includes("sent to person@gmail.com") || successLog.includes("123456")) throw new Error("successful delivery log must not contain the code");
  console.log("✓ configured SMTP sends the required email and logs no code on success");

  const warnings: string[] = [];
  const failed = createCodeDelivery({
    file: outbox,
    env,
    transport: { sendMail: async () => { throw new Error("connection refused"); } },
    warn: (message) => warnings.push(message),
  });
  await failed("student@gmail.com", "654321");
  const failureLog = readFileSync(outbox, "utf8");
  if (!warnings.some((line) => line.includes("connection refused")) || !failureLog.includes("sign-in code 654321")) throw new Error("SMTP failure was not logged and backed up");
  console.log("✓ SMTP failure is logged and its code is written to the outbox");

  const fallback = createCodeDelivery({ file: outbox, env: {} });
  fallback("fallback@gmail.com", "000007");
  if (!readFileSync(outbox, "utf8").includes("sign-in code 000007")) throw new Error("SMTP unset did not preserve outbox delivery");
  console.log("✓ SMTP unset keeps the existing outbox transport");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
