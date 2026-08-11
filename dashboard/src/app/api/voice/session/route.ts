import { NextResponse } from "next/server";
import {
  buildRealtimeClientSecretRequest,
  parseClientSecretResponse,
  type VoiceSessionSettings,
} from "../../../../lib/voice/realtime";

export const dynamic = "force-dynamic";

async function readSettings(req: Request): Promise<VoiceSessionSettings> {
  try {
    const body = (await req.json()) as unknown;
    return body && typeof body === "object"
      ? (body as VoiceSessionSettings)
      : {};
  } catch {
    return {};
  }
}

export async function POST(req: Request): Promise<NextResponse> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY is required to start voice mode" },
      { status: 500 }
    );
  }

  const upstream = await fetch(
    "https://api.openai.com/v1/realtime/client_secrets",
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        "OpenAI-Safety-Identifier":
          process.env.OPENAI_SAFETY_IDENTIFIER ?? "local-email-triage",
      },
      body: JSON.stringify(
        buildRealtimeClientSecretRequest(await readSettings(req))
      ),
      cache: "no-store",
    }
  );

  const text = await upstream.text();
  if (!upstream.ok) {
    return NextResponse.json(
      {
        error: "OpenAI Realtime client secret request failed",
        status: upstream.status,
        detail: text.slice(0, 500),
      },
      { status: 502 }
    );
  }

  try {
    return NextResponse.json(parseClientSecretResponse(JSON.parse(text)));
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "OpenAI Realtime client secret response was invalid",
      },
      { status: 502 }
    );
  }
}
