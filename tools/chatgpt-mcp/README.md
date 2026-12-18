# ChatGPT connector for Claude Code

An MCP server that lets Claude talk to ChatGPT and make images through the
OpenAI API.

| Tool | What it does |
| --- | --- |
| `ask_chatgpt` | Sends ChatGPT a message. Pass back `conversation_id` to continue the same conversation. |
| `generate_image` | Makes an image (default model `gpt-image-2`) and saves it as a PNG in `generated-art/`. |

## Settings (environment variables)

- `OPENAI_API_KEY`: your key (required)
- `OPENAI_TEXT_MODEL`: default `chat-latest`, the model ChatGPT uses
- `OPENAI_IMAGE_MODEL`: default `gpt-image-2`
- `CHATGPT_IMAGE_DIR`: default `generated-art`

## In Claude Code cloud sessions (every project)

The Default cloud environment's setup script installs this server into
`/opt/chatgpt-mcp`, registers it with `claude mcp add --scope user`, and adds
the rules from `CLAUDE.md` to `~/.claude/CLAUDE.md`. So every cloud session,
in any repo, gets it. The script downloads a pinned commit of this folder;
after changing the server, update `REV` in the setup script.

The key is stored as a network secret for `api.openai.com` in the cloud
environment, and the proxy adds it to each request.

## On your own computer, for every project

1. Copy this folder somewhere permanent, e.g. `~/claude-tools/chatgpt-mcp`,
   then run `npm install` inside it.
2. Register it for all projects:

   ```sh
   claude mcp add chatgpt --scope user \
     --env OPENAI_API_KEY=sk-...your key... \
     -- node ~/claude-tools/chatgpt-mcp/server.mjs
   ```

3. Copy the rules from this repo's `CLAUDE.md` into `~/.claude/CLAUDE.md`
   so every project follows them.

Set a monthly budget at https://platform.openai.com/settings/organization/limits.
