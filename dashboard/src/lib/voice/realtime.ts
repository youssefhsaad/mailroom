export const REALTIME_MODEL = "gpt-realtime-2";
export const REALTIME_VOICES = [
  "alloy",
  "ash",
  "ballad",
  "coral",
  "echo",
  "sage",
  "shimmer",
  "verse",
  "marin",
  "cedar",
] as const;
export type RealtimeVoice = (typeof REALTIME_VOICES)[number];
export const REALTIME_VOICE: RealtimeVoice = "cedar";

export const SESSION_SPEEDS = {
  calm: 0.85,
  normal: 1,
  fast: 1.2,
  briefing: 1.35,
} as const;
export type SpeechSpeed = keyof typeof SESSION_SPEEDS;
export type VoicePersona = "butler" | "neutral";

export interface VoiceSessionSettings {
  voice?: RealtimeVoice;
  speed?: number;
  persona?: VoicePersona;
}

export const REALTIME_INSTRUCTIONS = `# Role and Objective
You are the user's calm, concise voice assistant for email triage.
Walk through one email at a time. Explain the current email in one or two spoken sentences, then offer the most obvious next action.

# Personality and Tone
Sound like a precise, understated executive butler. Be warm, direct, and brief. Do not over-explain.

# Current Email State
The dashboard is the source of truth. For any action on "this" or "the current email", use the item_id from the latest current-email context. If you are not certain, call get_current_email first. If a tool reports that the current email changed, call get_current_email before trying again.

# Tools and Actions
Use tools for navigation, reading, filters, notes, and triage actions. "Reply owed" means mark_reply_owed. "To-do" means mark_todo. "Waiting" means mark_waiting. "FYI" means mark_fyi. Add notes with append_note unless the user says replace or overwrite. Confirm completed changes briefly and then narrate the next current email when the dashboard returns one.

# Safety
Never send email. Never claim a message was sent. Drafting and sending are outside this version.

# Unclear Audio
If the user's instruction is unclear, ask one concise clarification question.`;

type JsonSchema = {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
};

export interface RealtimeFunctionTool {
  type: "function";
  name: string;
  description: string;
  parameters: JsonSchema;
}

const emptyParameters: JsonSchema = {
  type: "object",
  properties: {},
  additionalProperties: false,
};

function currentItemParameters(
  properties: Record<string, unknown> = {},
  required: string[] = []
): JsonSchema {
  return {
    type: "object",
    properties: {
      item_id: {
        type: "string",
        description:
          "The id of the current email from the latest dashboard context.",
      },
      ...properties,
    },
    required: ["item_id", ...required],
    additionalProperties: false,
  };
}

const bucketProperty = {
  type: "string",
  enum: ["respond", "action", "waiting", "fyi", "unsorted", "junk"],
};

export const VOICE_TOOL_DEFINITIONS: RealtimeFunctionTool[] = [
  {
    type: "function",
    name: "get_current_email",
    description:
      "Load the dashboard's current email, including its item_id, before taking an action.",
    parameters: emptyParameters,
  },
  {
    type: "function",
    name: "next_email",
    description: "Advance to the next email in the queue and narrate it.",
    parameters: emptyParameters,
  },
  {
    type: "function",
    name: "previous_email",
    description: "Go back to the previous email and narrate it again.",
    parameters: emptyParameters,
  },
  {
    type: "function",
    name: "repeat",
    description: "Repeat the current email summary.",
    parameters: emptyParameters,
  },
  {
    type: "function",
    name: "read_full",
    description: "Read or summarize the full body of the current email.",
    parameters: currentItemParameters(),
  },
  {
    type: "function",
    name: "mark_done",
    description: "Mark the current email as done.",
    parameters: currentItemParameters(),
  },
  {
    type: "function",
    name: "dismiss",
    description: "Dismiss the current email as not needing action.",
    parameters: currentItemParameters(),
  },
  {
    type: "function",
    name: "mark_reply_owed",
    description: "Move the current email to Replies owed.",
    parameters: currentItemParameters(),
  },
  {
    type: "function",
    name: "mark_todo",
    description: "Move the current email to To-dos.",
    parameters: currentItemParameters(),
  },
  {
    type: "function",
    name: "mark_waiting",
    description: "Move the current email to Waiting on.",
    parameters: currentItemParameters(),
  },
  {
    type: "function",
    name: "mark_fyi",
    description: "Move the current email to FYI.",
    parameters: currentItemParameters(),
  },
  {
    type: "function",
    name: "mark_junk",
    description: "Move the current email to Junk.",
    parameters: currentItemParameters(),
  },
  {
    type: "function",
    name: "reopen",
    description: "Reopen a done or dismissed email.",
    parameters: currentItemParameters(),
  },
  {
    type: "function",
    name: "set_bucket",
    description: "Move the current email to a triage bucket.",
    parameters: currentItemParameters({ bucket: bucketProperty }, ["bucket"]),
  },
  {
    type: "function",
    name: "set_priority",
    description: "Set the current email priority.",
    parameters: currentItemParameters(
      { level: { type: "string", enum: ["high", "med", "low"] } },
      ["level"]
    ),
  },
  {
    type: "function",
    name: "add_tag",
    description: "Add one tag to the current email.",
    parameters: currentItemParameters({ tag: { type: "string" } }, ["tag"]),
  },
  {
    type: "function",
    name: "add_note",
    description: "Append dictated text to the current email note.",
    parameters: currentItemParameters({ text: { type: "string" } }, ["text"]),
  },
  {
    type: "function",
    name: "append_note",
    description: "Append dictated text to the current email note.",
    parameters: currentItemParameters({ text: { type: "string" } }, ["text"]),
  },
  {
    type: "function",
    name: "replace_note",
    description: "Replace the current email note with dictated text.",
    parameters: currentItemParameters({ text: { type: "string" } }, ["text"]),
  },
  {
    type: "function",
    name: "set_queue",
    description:
      "Rescope the queue by bucket, priority, account, status, search, tags, date range, junk/closed inclusion, or sort.",
    parameters: {
      type: "object",
      properties: {
        bucket: bucketProperty,
        priority: { type: "string", enum: ["high", "med", "low"] },
        account: { type: "string" },
        status: { type: "string", enum: ["open", "done", "dismissed"] },
        search: { type: "string" },
        q: { type: "string" },
        tags: {
          type: "array",
          items: { type: "string" },
        },
        since: { type: "string" },
        until: { type: "string" },
        includeClosed: { type: "boolean" },
        includeJunk: { type: "boolean" },
        sort: { type: "string", enum: ["newest", "oldest"] },
      },
      additionalProperties: false,
    },
  },
];

export interface RealtimeClientSecretRequest {
  session: {
    type: "realtime";
    model: typeof REALTIME_MODEL;
    instructions: string;
    audio: { output: { voice: RealtimeVoice } };
    reasoning: { effort: "low" };
    tool_choice: "auto";
    tools: RealtimeFunctionTool[];
    truncation: "auto";
  };
}

function asRealtimeVoice(value: unknown): RealtimeVoice {
  return typeof value === "string" &&
    (REALTIME_VOICES as readonly string[]).includes(value)
    ? (value as RealtimeVoice)
    : REALTIME_VOICE;
}

function asSpeed(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(1.5, Math.max(0.25, value))
    : SESSION_SPEEDS.normal;
}

function asPersona(value: unknown): VoicePersona {
  return value === "neutral" ? "neutral" : "butler";
}

export function normalizeVoiceSessionSettings(
  settings: VoiceSessionSettings = {}
): Required<VoiceSessionSettings> {
  return {
    voice: asRealtimeVoice(settings.voice),
    speed: asSpeed(settings.speed),
    persona: asPersona(settings.persona),
  };
}

function paceInstruction(speed: number): string {
  if (speed >= SESSION_SPEEDS.briefing) {
    return "Speak at a very brisk briefing pace while staying intelligible.";
  }
  if (speed >= SESSION_SPEEDS.fast) {
    return "Speak at a brisk pace while staying intelligible.";
  }
  if (speed <= SESSION_SPEEDS.calm) {
    return "Speak at a calm, measured pace.";
  }
  return "Speak at a natural conversational pace.";
}

function instructionsForPersona(persona: VoicePersona, speed: number): string {
  const base =
    persona === "neutral"
      ? REALTIME_INSTRUCTIONS.replace(
          "Sound like a precise, understated executive butler.",
          "Sound calm, precise, and neutral."
        )
      : REALTIME_INSTRUCTIONS;

  return `${base}\n\n# Speech Pace\n${paceInstruction(speed)}`;
}

export function buildRealtimeClientSecretRequest(
  settings: VoiceSessionSettings = {}
): RealtimeClientSecretRequest {
  const normalized = normalizeVoiceSessionSettings(settings);
  return {
    session: {
      type: "realtime",
      model: REALTIME_MODEL,
      instructions: instructionsForPersona(normalized.persona, normalized.speed),
      audio: { output: { voice: normalized.voice } },
      reasoning: { effort: "low" },
      tool_choice: "auto",
      tools: VOICE_TOOL_DEFINITIONS,
      truncation: "auto",
    },
  };
}

export interface VoiceSessionToken {
  value: string;
  expires_at: number;
  session: {
    id?: string;
    model?: string;
  };
}

export function parseClientSecretResponse(raw: unknown): VoiceSessionToken {
  if (!raw || typeof raw !== "object") {
    throw new Error("OpenAI client secret response was not an object");
  }

  const value = (raw as { value?: unknown }).value;
  if (typeof value !== "string" || value.length === 0) {
    throw new Error("OpenAI client secret response missing value");
  }

  const expiresAt = (raw as { expires_at?: unknown }).expires_at;
  if (typeof expiresAt !== "number") {
    throw new Error("OpenAI client secret response missing expires_at");
  }

  const rawSession = (raw as { session?: unknown }).session;
  const session =
    rawSession && typeof rawSession === "object"
      ? {
          id:
            typeof (rawSession as { id?: unknown }).id === "string"
              ? (rawSession as { id: string }).id
              : undefined,
          model:
            typeof (rawSession as { model?: unknown }).model === "string"
              ? (rawSession as { model: string }).model
              : undefined,
        }
      : {};

  return { value, expires_at: expiresAt, session };
}
