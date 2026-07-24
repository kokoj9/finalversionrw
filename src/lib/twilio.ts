// Twilio SMS integration.
// Sends REAL SMS when TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN are set.
// Falls back to a simulated send (logs + returns success) in demo mode so the
// app remains fully functional for demos and local dev.
import twilio from "twilio";
import { config } from "@/lib/config";

let client: twilio.Twilio | null = null;

function getClient(): twilio.Twilio | null {
  if (!config.twilio.configured) return null;
  if (!client) {
    client = twilio(config.twilio.accountSid, config.twilio.authToken);
  }
  return client;
}

export interface SendSmsResult {
  success: boolean;
  messageId: string | null;
  simulated: boolean;
  error?: string;
}

/**
 * Send an SMS. Uses the real Twilio API when configured, otherwise simulates.
 * `from` overrides the default Twilio number (used for per-client numbers).
 */
export async function sendSms(
  to: string,
  body: string,
  from?: string
): Promise<SendSmsResult> {
  const fromNumber = from || config.twilio.fromNumber;
  if (!fromNumber) {
    return {
      success: false,
      messageId: null,
      simulated: true,
      error: "No from-number configured (set TWILIO_FROM_NUMBER or pass a client twilioNumber)",
    };
  }

  const twilioClient = getClient();
  if (!twilioClient) {
    // Demo mode: simulate the send
    console.log(`[SMS SIMULATED] to=${to} from=${fromNumber} body="${body.slice(0, 60)}..."`);
    return {
      success: true,
      messageId: `SIM_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      simulated: true,
    };
  }

  try {
    const message = await twilioClient.messages.create({
      body,
      from: fromNumber,
      to,
    });
    return {
      success: message.errorCode === null || message.errorCode === undefined,
      messageId: message.sid,
      simulated: false,
      error: message.errorMessage || undefined,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Twilio send failed";
    console.error("[SMS ERROR]", msg);
    return { success: false, messageId: null, simulated: false, error: msg };
  }
}

/**
 * Parse an inbound SMS webhook (for STOP opt-out handling).
 * Twilio sends form-encoded data: From, Body, MessageSid.
 */
export function parseInboundSms(formData: URLSearchParams): {
  from: string;
  body: string;
  messageId: string;
} | null {
  const from = formData.get("From");
  const body = formData.get("Body");
  const messageId = formData.get("MessageSid");
  if (!from || !body) return null;
  return { from, body, messageId: messageId || "" };
}

/** Check if an inbound SMS body is an opt-out (STOP, UNSUBSCRIBE, etc.). */
export function isOptOut(body: string): boolean {
  const normalized = body.trim().toUpperCase();
  const optOutWords = ["STOP", "UNSUBSCRIBE", "CANCEL", "END", "QUIT", "STOPALL"];
  return optOutWords.includes(normalized);
}
