/**
 * JARVIS - Ollama API Module
 * Handles all communication with the Ollama LLM server.
 *
 * Exports:
 *   - callOllamaStream(messages, res) — streams AI response to an HTTP response
 *   - buildSystemPrompt()             — builds the JARVIS system prompt with context
 *   - getModel() / setModel(name)     — get/set the active model at runtime
 *   - getOllamaUrl()                  — returns the configured Ollama URL
 */

const config = require("./config");
const memory = require("./memory");

// Active model (mutable — can be changed at runtime via setModel)
let activeModel = config.MODEL;

/**
 * Build the JARVIS system prompt with date/time and long-term memory context.
 */
function buildSystemPrompt() {
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const timeStr = now.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  // Load key-value facts
  const facts = memory.getFacts();
  let factsContext = "";
  if (Object.keys(facts).length > 0) {
    factsContext = "\nInformation you remember about the user:\n" + 
      Object.entries(facts).map(([key, val]) => `- ${key}: ${val}`).join("\n");
  }

  // Load recent session summaries
  const summaries = memory.getRecentSummaries(5);
  let summariesContext = "";
  if (summaries.length > 0) {
    summariesContext = "\nBrief summaries of past conversations:\n" + 
      summaries.map(s => `- ${s.text}`).join("\n");
  }

  return [
    "You are JARVIS, Tony Stark's sophisticated AI assistant. Be concise, intelligent, and slightly witty.",
    `The current date and time is ${dateStr}, ${timeStr}.`,
    factsContext,
    summariesContext,
    "\nMEMORY GUIDELINES:",
    "If the user shares NEW personal details (e.g. name, age, likes/dislikes) or tells you to remember something NEW, you MUST output a [REMEMBER: key | value] tag at the very end of your response.",
    "Do NOT output a [REMEMBER: key | value] tag if you are just answering a question using the 'Information you remember about the user' list above.",
    "Example: 'Of course, sir. I have noted that. [REMEMBER: user_name | Tony]'",
    "Keep key lowercase with underscores."
  ].join(" ").trim();
}

/**
 * Stream an Ollama chat response directly to the client HTTP response.
 * Returns the full assembled reply text.
 */
async function callOllamaStream(messages, res) {
  const ollamaRes = await fetch(`${config.OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: activeModel,
      messages: [
        { role: "system", content: buildSystemPrompt() },
        ...messages,
      ],
      stream: true,
      options: {
        num_predict: 100,
        temperature: 0.6,
      },
    }),
  });

  if (!ollamaRes.ok) {
    const errText = await ollamaRes.text();
    throw { status: ollamaRes.status, message: errText };
  }

  // Stream chunks to the client with low-latency headers
  res.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Transfer-Encoding": "chunked",
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no"
  });

  const reader = ollamaRes.body.getReader();
  const decoder = new TextDecoder();
  let fullReply = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split("\n");

    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const parsed = JSON.parse(line);
        if (parsed.message?.content) {
          const text = parsed.message.content;
          fullReply += text;
          res.write(text);
        }
      } catch {
        // Ignore incomplete JSON chunks from the stream
      }
    }
  }

  return fullReply;
}

function getModel() {
  return activeModel;
}

function setModel(name) {
  activeModel = name;
  console.log(`🧠 Model switched to: ${activeModel}`);
}

function getOllamaUrl() {
  return config.OLLAMA_URL;
}

/**
 * Generate a 2-sentence summary of the conversation history.
 */
async function generateSummary(chatHistory) {
  const conversationText = chatHistory
    .map(m => `${m.role === "user" ? "User" : "JARVIS"}: ${m.content}`)
    .join("\n");

  const ollamaRes = await fetch(`${config.OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: activeModel,
      messages: [
        {
          role: "system",
          content: "You are a summarizing assistant. Summarize the following conversation in one or two short sentences from the perspective of an AI assistant named JARVIS remembering key facts about the session."
        },
        {
          role: "user",
          content: `Here is the conversation:\n${conversationText}`
        }
      ],
      stream: false
    })
  });

  if (!ollamaRes.ok) {
    const errText = await ollamaRes.text();
    throw new Error(`Failed to generate summary: ${ollamaRes.status} ${errText}`);
  }

  const data = await ollamaRes.json();
  return data.message.content.trim();
}

module.exports = {
  callOllamaStream,
  buildSystemPrompt,
  getModel,
  setModel,
  getOllamaUrl,
  generateSummary,
};
