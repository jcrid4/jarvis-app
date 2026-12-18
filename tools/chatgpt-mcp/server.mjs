#!/usr/bin/env node
// ChatGPT connector for Claude Code: an MCP server with two tools.
//   ask_chatgpt     - send ChatGPT a message, optionally continuing a conversation
//   generate_image  - make an image with OpenAI's image model and save it as a file
//
// Configuration (environment variables):
//   OPENAI_API_KEY        your OpenAI API key (required)
//   OPENAI_TEXT_MODEL     text model, default "chat-latest" (the model ChatGPT uses)
//   OPENAI_IMAGE_MODEL    image model, default "gpt-image-2"
//   CHATGPT_IMAGE_DIR     where images are saved, default "./generated-art"

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const API = "https://api.openai.com/v1";
const TEXT_MODEL = process.env.OPENAI_TEXT_MODEL || "chat-latest";
const IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || "gpt-image-2";
const IMAGE_DIR = process.env.CHATGPT_IMAGE_DIR || "generated-art";

const DEFAULT_SYSTEM =
  "You are ChatGPT, collaborating with Claude (another AI assistant) on a user's project. " +
  "Give your honest, specific opinion. Disagree when you think Claude is wrong, and offer " +
  "concrete alternatives. Keep replies focused and reasonably brief.";

async function openai(endpoint, body) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not set.");
  const res = await fetch(`${API}/${endpoint}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`OpenAI error ${res.status}: ${data?.error?.message || res.statusText}`);
  }
  return data;
}

function outputText(resp) {
  if (resp.output_text) return resp.output_text;
  return (resp.output || [])
    .flatMap((o) => o.content || [])
    .filter((c) => c.type === "output_text" && c.text)
    .map((c) => c.text)
    .join("\n");
}

const fail = (err) => ({ isError: true, content: [{ type: "text", text: String(err.message || err) }] });

const server = new McpServer({ name: "chatgpt", version: "1.0.0" });

server.registerTool(
  "ask_chatgpt",
  {
    title: "Ask ChatGPT",
    description:
      "Send a message to ChatGPT (OpenAI) and get its reply. Use it to get a second opinion or to " +
      "go back and forth on ideas. To continue the same conversation, pass the conversation_id " +
      "from the previous reply; ChatGPT then remembers what was said before.",
    inputSchema: {
      message: z.string().describe("What to say to ChatGPT."),
      conversation_id: z
        .string()
        .optional()
        .describe("conversation_id from an earlier ask_chatgpt reply, to continue that conversation."),
      instructions: z
        .string()
        .optional()
        .describe("Optional role or instructions for ChatGPT, replacing the default collaborator role."),
    },
  },
  async ({ message, conversation_id, instructions }) => {
    try {
      const resp = await openai("responses", {
        model: TEXT_MODEL,
        instructions: instructions || DEFAULT_SYSTEM,
        input: message,
        ...(conversation_id ? { previous_response_id: conversation_id } : {}),
        store: true,
      });
      const text = outputText(resp) || "(ChatGPT returned no text.)";
      const usage = resp.usage ? `, ${resp.usage.total_tokens} tokens` : "";
      return {
        content: [
          { type: "text", text },
          { type: "text", text: `conversation_id: ${resp.id} (model ${resp.model}${usage})` },
        ],
      };
    } catch (err) {
      return fail(err);
    }
  }
);

server.registerTool(
  "generate_image",
  {
    title: "Generate image with ChatGPT",
    description:
      "Create an image with OpenAI's image model and save it as a PNG file. Costs more than text, " +
      "so only use it after the user has agreed. Returns the saved file path(s).",
    inputSchema: {
      prompt: z.string().describe("Detailed description of the image."),
      size: z
        .enum(["1024x1024", "1024x1536", "1536x1024", "auto"])
        .optional()
        .describe("Image size. 1024x1536 is portrait (good for cards). Default 1024x1024."),
      quality: z
        .enum(["low", "medium", "high"])
        .optional()
        .describe("Higher quality costs more. Default medium."),
      background: z
        .enum(["auto", "transparent", "opaque"])
        .optional()
        .describe("Use transparent for sprites or assets with no background."),
      n: z.number().int().min(1).max(4).optional().describe("How many variations, 1-4. Default 1."),
      filename: z.string().optional().describe("Base file name without extension. Default from the time."),
      output_dir: z.string().optional().describe(`Folder to save into. Default ${IMAGE_DIR}.`),
    },
  },
  async ({ prompt, size, quality, background, n, filename, output_dir }) => {
    try {
      const resp = await openai("images/generations", {
        model: IMAGE_MODEL,
        prompt,
        size: size || "1024x1024",
        quality: quality || "medium",
        ...(background ? { background } : {}),
        n: n || 1,
      });
      const dir = path.resolve(output_dir || IMAGE_DIR);
      await mkdir(dir, { recursive: true });
      const base = (filename || `image-${new Date().toISOString().replace(/[:.]/g, "-")}`).replace(
        /[^\w.-]+/g,
        "_"
      );
      const saved = [];
      for (const [i, img] of (resp.data || []).entries()) {
        if (!img.b64_json) continue;
        const file = path.join(dir, (resp.data.length > 1 ? `${base}-${i + 1}` : base) + ".png");
        await writeFile(file, Buffer.from(img.b64_json, "base64"));
        saved.push(file);
      }
      if (!saved.length) throw new Error("OpenAI returned no image data.");
      return { content: [{ type: "text", text: `Saved ${saved.length} image(s):\n${saved.join("\n")}` }] };
    } catch (err) {
      return fail(err);
    }
  }
);

await server.connect(new StdioServerTransport());
