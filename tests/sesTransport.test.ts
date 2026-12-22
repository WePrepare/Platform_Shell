/**
 * Amazon SES as a mail transport (server/sesTransport.ts, chosen in server/mail.ts by MAIL_TRANSPORT=ses).
 * SES is replaced by a stand-in client, so nothing here touches AWS.
 *
 *   npm test
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SendEmailCommand } from "@aws-sdk/client-sesv2";

import { createCodeDelivery } from "../server/mail.ts";
import { sesTransport } from "../server/sesTransport.ts";

let passed = 0;
async function test(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

const dir = mkdtempSync(join(tmpdir(), "weprepare-ses-"));
const outbox = join(dir, "auth_outbox.log");
const ses = { MAIL_TRANSPORT: "ses", MAIL_FROM: "no-reply@college.edu", AWS_REGION: "eu-north-1" };

try {
  await test("a message becomes one SES SendEmail with the sender, one recipient and a text body", async () => {
    const sent: SendEmailCommand[] = [];
    const transport = sesTransport({ region: "eu-north-1", configurationSet: "shell", client: { send: async (c) => void sent.push(c) } });
    await transport.sendMail({ from: "WePrepare <no-reply@college.edu>", to: "riya@college.edu", subject: "Your WePrepare sign-in code", text: "123456" });
    const input = sent[0]!.input;
    assert.equal(sent.length, 1);
    assert.equal(input.FromEmailAddress, "WePrepare <no-reply@college.edu>");
    assert.deepEqual(input.Destination?.ToAddresses, ["riya@college.edu"]);
    assert.equal(input.ConfigurationSetName, "shell");
    assert.equal(input.Content?.Simple?.Subject?.Data, "Your WePrepare sign-in code");
    assert.equal(input.Content?.Simple?.Body?.Text?.Data, "123456");
  });

  await test("an SES refusal reaches the caller", async () => {
    const transport = sesTransport({ region: "eu-north-1", client: { send: async () => { throw new Error("Email address is not verified."); } } });
    await assert.rejects(() => transport.sendMail({ from: "a@b.c", to: "d@e.f", subject: "s", text: "t" }), /not verified/);
  });

  await test("MAIL_TRANSPORT=ses sends through the transport with main's headers and logs no code on success", async () => {
    let sent: { from: string; to: string; subject: string; text: string } | undefined;
    const deliver = createCodeDelivery({ file: outbox, env: ses, transport: { sendMail: async (m) => void (sent = m) } });
    await deliver("  Riya@College.edu ", "654321");
    assert.equal(sent?.from, "WePrepare <no-reply@college.edu>");
    assert.equal(sent?.to, "riya@college.edu");
    assert.ok(sent?.text.includes("654321") && sent.text.includes("valid for 10 minutes"));
    assert.ok(!readFileSync(outbox, "utf8").includes("654321"));
  });

  await test("a failed SES send is logged and the code goes to the outbox, like SMTP", async () => {
    const warnings: string[] = [];
    const deliver = createCodeDelivery({
      file: outbox,
      env: ses,
      transport: { sendMail: async () => { throw new Error("MessageRejected"); } },
      warn: (line) => warnings.push(line),
    });
    await deliver("student@college.edu", "000111");
    assert.ok(warnings.some((l) => l.includes("MessageRejected")));
    assert.ok(readFileSync(outbox, "utf8").includes("sign-in code 000111"));
  });

  await test("SES needs MAIL_FROM and a Region, and the shell refuses to start without them", () => {
    assert.throws(() => createCodeDelivery({ file: outbox, env: { MAIL_TRANSPORT: "ses", AWS_REGION: "eu-north-1" } }), /MAIL_FROM and AWS_REGION/);
    assert.throws(() => createCodeDelivery({ file: outbox, env: { MAIL_TRANSPORT: "ses", MAIL_FROM: "no-reply@college.edu" } }), /MAIL_FROM and AWS_REGION/);
  });

  await test("MAIL_TRANSPORT=ses wins over SMTP_HOST, and without it SMTP and the outbox behave as before", async () => {
    let sent = 0;
    const both = createCodeDelivery({ file: outbox, env: { ...ses, SMTP_HOST: "smtp.example.test" }, transport: { sendMail: async () => void (sent += 1) } });
    await both("a@college.edu", "111111");
    assert.equal(sent, 1);
    const plain = createCodeDelivery({ file: outbox, env: { MAIL_FROM: "no-reply@college.edu" } });
    plain("b@college.edu", "222222");
    assert.ok(readFileSync(outbox, "utf8").includes("sign-in code 222222"), "MAIL_FROM alone still means the outbox");
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${passed} passed`);
