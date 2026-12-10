// SMS delivery for phone-number verification.
// Supports Twilio and Africa's Talking when configured via Worker env bindings,
// with a safe masked dev fallback when no SMS provider is configured.

import type { Env } from "../types";

export interface SmsMessage {
  /** Recipient in E.164 form, e.g. "+250788123456". */
  to: string;
  text: string;
}

function maskOtp(text: string): string {
  return text.replace(/\b\d{4,8}\b/g, "******");
}

/** Sends an SMS via Twilio, Africa's Talking, or masked console fallback. */
export async function sendSms(message: SmsMessage, env?: Partial<Env>): Promise<void> {
  if (env?.TWILIO_ACCOUNT_SID && env?.TWILIO_AUTH_TOKEN && env?.TWILIO_FROM_NUMBER) {
    const auth = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`);
    const body = new URLSearchParams({
      To: message.to,
      From: env.TWILIO_FROM_NUMBER,
      Body: message.text,
    });
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env.TWILIO_ACCOUNT_SID)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      },
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Twilio SMS failed (${res.status}): ${errText.slice(0, 200)}`);
    }
    return;
  }

  if (env?.AFRICAS_TALKING_API_KEY && env?.AFRICAS_TALKING_USERNAME) {
    const isSandbox = env.AFRICAS_TALKING_USERNAME.toLowerCase() === "sandbox";
    const endpoint = isSandbox
      ? "https://api.sandbox.africastalking.com/version1/messaging"
      : "https://api.africastalking.com/version1/messaging";
    const body = new URLSearchParams({
      username: env.AFRICAS_TALKING_USERNAME,
      to: message.to,
      message: message.text,
      ...(env.AFRICAS_TALKING_FROM ? { from: env.AFRICAS_TALKING_FROM } : {}),
    });
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        apiKey: env.AFRICAS_TALKING_API_KEY,
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Africa's Talking SMS failed (${res.status}): ${errText.slice(0, 200)}`);
    }
    return;
  }

  // Fallback when no provider credentials are set: never log the raw OTP code.
  console.log(`[SMS dev] To ${message.to}: ${maskOtp(message.text)}`);
}
