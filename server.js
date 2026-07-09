/**
 * JARVIS - Web Server
 * Provides HTTP server with web UI and Ollama AI integration
 *
 * Usage:
 *   node server.js
 *
 * Server runs at: http://localhost:3000
 * API Endpoint: POST /ask
 *
 * Environment Variables:
 *   JARVIS_MODEL - Ollama model to use (default: phi3:mini)
 *   OLLAMA_URL   - Ollama server URL (default: http://127.0.0.1:11434)
 *   PORT         - Port to listen on (default: 3000)
 */

const http = require("http");
const fs = require("fs");
const path = require("path");

// ─────────────────────────────────────────────
// CONFIGURATION
// ─────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
const MODEL = process.env.JARVIS_MODEL || "phi3:mini";
const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const MEMORY_FILE = path.join(__dirname, "memory.json");
const HTML_FILE = path.join(__dirname, "index.html");
const MAX_HISTORY = 6; // rolling window per session

// ─────────────────────────────────────────────
// CACHE: Serve index.html from memory (non-blocking)
// ─────────────────────────────────────────────
let cachedHTML = null;
try {
  cachedHTML = fs.readFileSync(HTML_FILE);
  console.log("✅ index.html cached successfully.");
} catch (err) {
  console.error("❌ Failed to load index.html:", err.message);
  process.exit(1);
}

// ─────────────────────────────────────────────
// SESSION STORE: Per-client conversation history
// Keyed by sessionId sent by the client.
// Falls back to "default" for backward compatibility.
// ─────────────────────────────────────────────
const sessions = {};

// Seed the "default" session from memory.json (legacy support)
try {
  const saved = JSON.parse(fs.readFileSync(MEMORY_FILE, "utf-8"));
  if (Array.isArray(saved) && saved.length > 0) {
    sessions["default"] = saved;
    console.log("✅ Loaded previous conversation from memory.json");
  }
} catch {
  sessions["default"] = [];
}

// ─────────────────────────────────────────────
// HELPER: Async memory persist (non-blocking)
// ─────────────────────────────────────────────
function persistMemory(sessionId, history) {
  // Only persist the "default" session to disk for backward compatibility.
  if (sessionId !== "default") return;
  fs.writeFile(MEMORY_FILE, JSON.stringify(history, null, 2), (err) => {
    if (err) console.error("⚠️  Failed to persist memory:", err.message);
  });
}

// ─────────────────────────────────────────────
// SERVER
// ─────────────────────────────────────────────
const server = http.createServer(async (req, res) => {

  // ── Serve UI ──────────────────────────────
  if (req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/html" });
    return res.end(cachedHTML);
  }

  // ── Handle AI request ─────────────────────
  if (req.method === "POST" && req.url === "/ask") {
    let body = "";

    req.on("data", (chunk) => { body += chunk; });

    req.on("end", async () => {

      // ── 1. Parse & validate payload ───────
      let message, sessionId;
      try {
        const parsed = JSON.parse(body);
        message = parsed.message;
        sessionId = parsed.sessionId || "default";

        if (!message || typeof message !== "string" || !message.trim()) {
          res.writeHead(400, { "Content-Type": "text/plain" });
          return res.end("Bad Request: 'message' field is required.");
        }
      } catch (err) {
        res.writeHead(400, { "Content-Type": "text/plain" });
        return res.end("Bad Request: Invalid JSON payload.");
      }

      // ── 2. Retrieve / initialise session ──
      if (!sessions[sessionId]) {
        sessions[sessionId] = [];
      }
      const chatHistory = sessions[sessionId];

      // ── 3. Append user turn & trim ────────
      chatHistory.push({ role: "user", content: message });
      while (chatHistory.length > MAX_HISTORY) chatHistory.shift();

      console.log(`[${sessionId}] User: ${message}`);

      // ── 4. Call Ollama ────────────────────
      try {
        console.log(`Sending to Ollama (model: ${MODEL})…`);

        const ollamaRes = await fetch(`${OLLAMA_URL}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: MODEL,
            messages: [
              {
                role: "system",
                content: "You are JARVIS, Tony Stark's sophisticated AI assistant. Be concise, intelligent, and slightly witty."
              },
              ...chatHistory
            ],
            stream: true,
            options: {
              num_predict: 100,
              temperature: 0.6
            }
          })
        });

        if (!ollamaRes.ok) {
          const errText = await ollamaRes.text();
          console.error("Ollama error:", ollamaRes.status, errText);
          res.writeHead(502, { "Content-Type": "text/plain" });
          return res.end(`Ollama returned an error: ${ollamaRes.status}`);
        }

        // ── 5. Stream response to client ──
        res.writeHead(200, {
          "Content-Type": "text/plain",
          "Transfer-Encoding": "chunked"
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

        // ── 6. Append assistant turn & persist ──
        chatHistory.push({ role: "assistant", content: fullReply });
        while (chatHistory.length > MAX_HISTORY) chatHistory.shift();
        persistMemory(sessionId, chatHistory);

        console.log(`[${sessionId}] JARVIS: ${fullReply.substring(0, 80)}…`);
        res.end();

      } catch (err) {
        console.error("SERVER ERROR:", err.message);
        if (!res.headersSent) {
          res.writeHead(500, { "Content-Type": "text/plain" });
        }
        res.end("Internal Server Error: " + err.message);
      }
    });

    return;
  }

  // ── 404 for everything else ────────────────
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not Found");
});

server.listen(PORT, () => {
  console.log(`🚀 JARVIS Server running at http://localhost:${PORT}`);
  console.log(`🧠 Model: ${MODEL}  |  Ollama: ${OLLAMA_URL}`);
});