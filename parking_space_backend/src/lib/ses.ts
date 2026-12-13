import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { env } from '../config/env.js';

let _client: SESClient | null = null;

function getClient(): SESClient {
  if (!_client) {
    if (!env.SES_ACCESS_KEY_ID || !env.SES_SECRET_ACCESS_KEY || !env.SES_REGION) {
      throw new Error('Amazon SES is not configured. Set SES_REGION, SES_ACCESS_KEY_ID, and SES_SECRET_ACCESS_KEY.');
    }
    _client = new SESClient({
      region: env.SES_REGION,
      credentials: {
        accessKeyId: env.SES_ACCESS_KEY_ID,
        secretAccessKey: env.SES_SECRET_ACCESS_KEY,
      },
    });
  }
  return _client;
}

export async function sendOtpEmail(to: string, otp: string): Promise<void> {
  const from = env.SES_FROM_EMAIL ?? 'noreply@autosahay.com';
  const client = getClient();

  await client.send(new SendEmailCommand({
    Source: from,
    Destination: { ToAddresses: [to] },
    Message: {
      Subject: { Data: `Your AutoSahay sign-in code: ${otp}` },
      Body: {
        Html: {
          Data: `
            <div style="font-family:sans-serif;max-width:480px;margin:0 auto">
              <h2 style="color:#2563eb">Your sign-in code</h2>
              <p>Use the code below to sign in to AutoSahay. It expires in 5 minutes.</p>
              <div style="font-size:36px;font-weight:700;letter-spacing:8px;color:#1e293b;padding:16px 0">${otp}</div>
              <p style="color:#64748b;font-size:13px">If you did not request this, ignore this email.</p>
            </div>
          `,
        },
        Text: {
          Data: `Your AutoSahay sign-in code is: ${otp}\n\nThis code expires in 5 minutes. If you did not request this, ignore this email.`,
        },
      },
    },
  }));
}
