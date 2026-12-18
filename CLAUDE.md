# Working with ChatGPT

A `chatgpt` MCP server (from jcrid4/jarvis-app, `tools/chatgpt-mcp`) provides two tools:
`ask_chatgpt` and `generate_image`. It calls OpenAI's API, which is billed
pay-as-you-go against a small monthly budget, so use it only as described here.

- **Ideas:** only consult ChatGPT when the user asks, e.g. "run this past ChatGPT".
  Then go a few rounds with it (pass `conversation_id` to keep the thread),
  push back where you disagree, and bring the user the best combined result,
  noting where the two of you differed.
- **Artwork:** whenever a task needs artwork (card art, illustrations, icons,
  sprites, backgrounds), first ask the user: "Do you want me to use ChatGPT to
  create the artwork?" Only call `generate_image` after they say yes. Use
  `quality: "low"` for drafts unless they ask for more, and show them the result.
