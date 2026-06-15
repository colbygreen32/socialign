# OpenAI Admin MCP

Local MCP server that exposes OpenAI REST API endpoints to Cursor using your admin API key.

## Setup

1. Add your key to the project `.env`:

```bash
OPENAI_ADMIN_API_KEY=sk-...
```

Optional:

```bash
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_ORG_ID=org_...
OPENAI_PROJECT_ID=proj_...
```

2. Install dependencies:

```bash
cd mcp/openai-admin
npm install
```

3. Register in `~/.cursor/mcp.json`:

```json
"openai-admin": {
  "command": "/Users/colbygreen/.nvm/versions/node/v20.19.2/bin/npx",
  "args": ["tsx", "/Users/colbygreen/Projects/socialign/mcp/openai-admin/src/index.ts"],
  "env": {
    "SOCIALIGN_ENV_FILE": "/Users/colbygreen/Projects/socialign/.env"
  }
}
```

Restart Cursor (or reload MCP servers) after updating the config.

## Tools

| Tool | Endpoint |
|------|----------|
| `openai_status` | Shows base URL and which env var supplied the key |
| `openai_list_models` | `GET /models` |
| `openai_get_model` | `GET /models/{model}` |
| `openai_chat_completions` | `POST /chat/completions` |
| `openai_responses` | `POST /responses` |
| `openai_embeddings` | `POST /embeddings` |
| `openai_images_generate` | `POST /images/generations` |
| `openai_audio_transcribe` | `POST /audio/transcriptions` |
| `openai_audio_speech` | `POST /audio/speech` |
| `openai_moderations` | `POST /moderations` |
| `openai_usage_costs` | `GET /organization/costs` (admin key) |
| `openai_usage_completions` | `GET /organization/usage/completions` (admin key) |
| `openai_api_request` | Any `/v1/*` path (batches, fine-tuning, files, etc.) |

Use `openai_api_request` for admin-only endpoints not wrapped above.
