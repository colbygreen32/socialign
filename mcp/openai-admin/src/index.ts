#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { asJsonText, getOpenAiConfig, openAiRequest } from "./openai-client.js";

const server = new McpServer({
  name: "openai-admin",
  version: "0.1.0"
});

server.tool(
  "openai_status",
  "Show which OpenAI credentials and base URL this MCP server is using (never returns the API key).",
  {},
  async () => {
    const { baseUrl, organization, project, loadedEnvPath } = getOpenAiConfig();
    return {
      content: [
        {
          type: "text",
          text: asJsonText({
            baseUrl,
            organization: organization ?? null,
            project: project ?? null,
            envFile: loadedEnvPath ?? null,
            keySource: process.env.OPENAI_ADMIN_API_KEY
              ? "OPENAI_ADMIN_API_KEY"
              : "OPENAI_API_KEY"
          })
        }
      ]
    };
  }
);

server.tool(
  "openai_list_models",
  "List models available to the API key (GET /models).",
  {
    after: z.string().optional().describe("Pagination cursor."),
    limit: z.number().int().min(1).max(1000).optional().describe("Maximum models to return.")
  },
  async ({ after, limit }) => {
    const result = await openAiRequest("GET", "/models", { query: { after, limit } });
    return { content: [{ type: "text", text: asJsonText(result.data) }] };
  }
);

server.tool(
  "openai_get_model",
  "Retrieve a single model (GET /models/{model}).",
  {
    model: z.string().describe("Model id, for example gpt-4o or gpt-image-1.")
  },
  async ({ model }) => {
    const result = await openAiRequest("GET", `/models/${encodeURIComponent(model)}`);
    return { content: [{ type: "text", text: asJsonText(result.data) }] };
  }
);

server.tool(
  "openai_chat_completions",
  "Create a chat completion (POST /chat/completions).",
  {
    model: z.string(),
    messages: z.array(
      z.object({
        role: z.enum(["system", "user", "assistant", "developer", "tool"]),
        content: z.union([z.string(), z.array(z.record(z.unknown()))]),
        name: z.string().optional(),
        tool_call_id: z.string().optional()
      })
    ),
    temperature: z.number().optional(),
    max_tokens: z.number().int().optional(),
    response_format: z.record(z.unknown()).optional(),
    tools: z.array(z.record(z.unknown())).optional(),
    tool_choice: z.union([z.string(), z.record(z.unknown())]).optional()
  },
  async (input) => {
    const result = await openAiRequest("POST", "/chat/completions", { body: input });
    return { content: [{ type: "text", text: asJsonText(result.data) }] };
  }
);

server.tool(
  "openai_responses",
  "Create a response with the Responses API (POST /responses).",
  {
    model: z.string(),
    input: z.union([z.string(), z.array(z.record(z.unknown()))]),
    instructions: z.string().optional(),
    temperature: z.number().optional(),
    max_output_tokens: z.number().int().optional(),
    tools: z.array(z.record(z.unknown())).optional(),
    tool_choice: z.union([z.string(), z.record(z.unknown())]).optional(),
    previous_response_id: z.string().optional(),
    store: z.boolean().optional()
  },
  async (input) => {
    const result = await openAiRequest("POST", "/responses", { body: input });
    return { content: [{ type: "text", text: asJsonText(result.data) }] };
  }
);

server.tool(
  "openai_embeddings",
  "Create embeddings (POST /embeddings).",
  {
    model: z.string(),
    input: z.union([z.string(), z.array(z.string())]),
    encoding_format: z.enum(["float", "base64"]).optional()
  },
  async (input) => {
    const result = await openAiRequest("POST", "/embeddings", { body: input });
    return { content: [{ type: "text", text: asJsonText(result.data) }] };
  }
);

server.tool(
  "openai_images_generate",
  "Generate an image (POST /images/generations).",
  {
    model: z.string().optional(),
    prompt: z.string(),
    n: z.number().int().min(1).max(10).optional(),
    size: z.string().optional(),
    quality: z.string().optional(),
    response_format: z.enum(["url", "b64_json"]).optional()
  },
  async (input) => {
    const result = await openAiRequest("POST", "/images/generations", { body: input });
    return { content: [{ type: "text", text: asJsonText(result.data) }] };
  }
);

server.tool(
  "openai_audio_transcribe",
  "Transcribe audio (POST /audio/transcriptions). Pass base64 audio bytes.",
  {
    model: z.string(),
    audio_base64: z.string().describe("Base64-encoded audio file bytes."),
    filename: z.string().default("audio.webm"),
    mime_type: z.string().default("audio/webm"),
    language: z.string().optional(),
    prompt: z.string().optional(),
    response_format: z.enum(["json", "text", "srt", "verbose_json", "vtt"]).optional()
  },
  async ({ audio_base64, filename, mime_type, model, language, prompt, response_format }) => {
    const form = new FormData();
    form.append("file", new Blob([Buffer.from(audio_base64, "base64")], { type: mime_type }), filename);
    form.append("model", model);
    if (language) form.append("language", language);
    if (prompt) form.append("prompt", prompt);
    if (response_format) form.append("response_format", response_format);

    const result = await openAiRequest("POST", "/audio/transcriptions", { multipart: form });
    return { content: [{ type: "text", text: asJsonText(result.data) }] };
  }
);

server.tool(
  "openai_audio_speech",
  "Create speech from text (POST /audio/speech). Returns base64 audio.",
  {
    model: z.string(),
    input: z.string(),
    voice: z.string(),
    response_format: z.enum(["mp3", "opus", "aac", "flac", "wav", "pcm"]).optional(),
    speed: z.number().optional()
  },
  async (input) => {
    const { apiKey, baseUrl, organization, project } = getOpenAiConfig();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    };
    if (organization) headers["OpenAI-Organization"] = organization;
    if (project) headers["OpenAI-Project"] = project;

    const response = await fetch(`${baseUrl}/audio/speech`, {
      method: "POST",
      headers,
      body: JSON.stringify(input)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI POST /audio/speech failed (${response.status}): ${errorText}`);
    }

    const audioBase64 = Buffer.from(await response.arrayBuffer()).toString("base64");
    return {
      content: [
        {
          type: "text",
          text: asJsonText({
            mimeType: response.headers.get("content-type") ?? "audio/mpeg",
            audioBase64
          })
        }
      ]
    };
  }
);

server.tool(
  "openai_moderations",
  "Run moderation on text (POST /moderations).",
  {
    model: z.string().optional(),
    input: z.union([z.string(), z.array(z.string())])
  },
  async (input) => {
    const result = await openAiRequest("POST", "/moderations", { body: input });
    return { content: [{ type: "text", text: asJsonText(result.data) }] };
  }
);

server.tool(
  "openai_usage_costs",
  "Get organization spend (GET /organization/costs). Requires an admin API key.",
  {
    start_time: z.number().int().describe("Unix timestamp (seconds), inclusive."),
    end_time: z.number().int().optional().describe("Unix timestamp (seconds), exclusive."),
    limit: z.number().int().min(1).max(180).optional(),
    group_by: z
      .array(z.enum(["project_id", "line_item", "api_key_id"]))
      .optional()
      .describe("Optional grouping fields."),
    page: z.string().optional()
  },
  async (input) => {
    const result = await openAiRequest("GET", "/organization/costs", { query: input });
    return { content: [{ type: "text", text: asJsonText(result.data) }] };
  }
);

server.tool(
  "openai_usage_completions",
  "Get organization completion token usage (GET /organization/usage/completions). Requires an admin API key.",
  {
    start_time: z.number().int().describe("Unix timestamp (seconds), inclusive."),
    end_time: z.number().int().optional(),
    limit: z.number().int().min(1).max(180).optional(),
    group_by: z
      .array(z.enum(["project_id", "user_id", "api_key_id", "model", "batch", "service_tier"]))
      .optional(),
    page: z.string().optional()
  },
  async (input) => {
    const result = await openAiRequest("GET", "/organization/usage/completions", { query: input });
    return { content: [{ type: "text", text: asJsonText(result.data) }] };
  }
);

server.tool(
  "openai_api_request",
  "Call any OpenAI REST endpoint under /v1 using the configured admin key.",
  {
    method: z.enum(["GET", "POST", "DELETE", "PATCH", "PUT"]),
    path: z
      .string()
      .describe("Path relative to /v1, for example /batches or /fine_tuning/jobs."),
    query: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
    body: z.record(z.unknown()).optional().describe("JSON request body for POST, PUT, or PATCH.")
  },
  async ({ method, path: endpointPath, query, body }) => {
    const result = await openAiRequest(method, endpointPath, { query, body });
    return {
      content: [
        {
          type: "text",
          text: asJsonText({
            status: result.status,
            contentType: result.contentType,
            data: result.data
          })
        }
      ]
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
