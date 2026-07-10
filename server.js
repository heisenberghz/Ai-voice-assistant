/**
 * JARVIS - Web Server (Refactored)
 * Provides HTTP server with web UI and Ollama AI integration.
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const config = require("./modules/config");
const memory = require("./modules/memory");
const ollama = require("./modules/ollama");

// Seed the session memory from disk on startup
memory.loadFromDisk();

// Helper: Serve static files from the public directory
function serveStaticFile(reqPath, res) {
  // Default to index.html if root path is requested
  const safePath = reqPath === "/" ? "/index.html" : reqPath;
  const filePath = path.join(config.PUBLIC_DIR, safePath);

  // Security check: Ensure the file is actually inside the public directory
  if (!filePath.startsWith(config.PUBLIC_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain" });
    return res.end("Forbidden");
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("Not Found");
    }

    // Determine content type
    const ext = path.extname(filePath).toLowerCase();
    let contentType = "text/plain";
    if (ext === ".html") contentType = "text/html";
    else if (ext === ".css") contentType = "text/css";
    else if (ext === ".js") contentType = "text/javascript";
    else if (ext === ".json") contentType = "application/json";
    else if (ext === ".png") contentType = "image/png";
    else if (ext === ".jpg" || ext === ".jpeg") contentType = "image/jpeg";
    else if (ext === ".ico") contentType = "image/x-icon";

    res.writeHead(200, { "Content-Type": contentType });
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
}

// Helper: Parse and process [REMEMBER: key | value] tags
function processMemoryTags(fullReply) {
  const rememberRegex = /\[REMEMBER:\s*([^|]+?)\s*\|\s*([^\]]+?)\s*\]/gi;
  let match;
  while ((match = rememberRegex.exec(fullReply)) !== null) {
    const key = match[1].trim();
    const val = match[2].trim();
    memory.saveFact(key, val);
  }
  // Strip tags from the reply before saving to history
  return fullReply.replace(/\[REMEMBER:.*?\]/gi, "").trim();
}

// ─────────────────────────────────────────────
// SERVER INSTANCE
// ─────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  const reqUrl = req.url;
  const reqMethod = req.method;

  // ── Route: API Status ─────────────────────
  if (reqMethod === "GET" && reqUrl === "/api/status") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({
      status: "online",
      model: ollama.getModel(),
      ollamaUrl: ollama.getOllamaUrl()
    }));
  }

  // ── Route: Get Remembered Facts ───────────
  if (reqMethod === "GET" && reqUrl === "/api/memory") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(memory.getFacts()));
  }

  // ── Route: Change Active Core Model ────────
  if (reqMethod === "POST" && reqUrl === "/api/model") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      try {
        const parsed = JSON.parse(body);
        if (parsed.model) {
          ollama.setModel(parsed.model);
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ success: true, model: ollama.getModel() }));
        }
      } catch (err) {}
      res.writeHead(400, { "Content-Type": "text/plain" });
      res.end("Bad Request");
    });
    return;
  }

  // ── Route: Handle AI Request ──────────────
  if (reqMethod === "POST" && reqUrl === "/ask") {
    let body = "";

    req.on("data", (chunk) => { body += chunk; });

    req.on("end", async () => {
      let message, sessionId;

      // 1. Parse & validate payload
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

      // 2. Append user turn to history
      const chatHistory = memory.appendToSession(sessionId, "user", message);
      console.log(`[${sessionId}] User: ${message}`);

      // 3. Call Ollama (Streams response directly to client)
      try {
        console.log(`Sending to Ollama (model: ${ollama.getModel()})…`);
        const fullReply = await ollama.callOllamaStream(chatHistory, res);

        // Process memory tags and clean up the reply
        const cleanReply = processMemoryTags(fullReply);

        // 4. Append assistant response and persist history
        memory.appendToSession(sessionId, "assistant", cleanReply);
        memory.persistMemory(sessionId);

        console.log(`[${sessionId}] JARVIS: ${cleanReply.substring(0, 80)}…`);
        res.end();
      } catch (err) {
        console.error("SERVER ERROR:", err.message || err);
        if (!res.headersSent) {
          const statusCode = err.status || 500;
          res.writeHead(statusCode, { "Content-Type": "text/plain" });
          res.end("Ollama API Error: " + (err.message || err));
        } else {
          res.end();
        }
      }
    });

    return;
  }

  // ── Serve Static Assets (HTML, CSS, JS) ───
  if (reqMethod === "GET") {
    return serveStaticFile(reqUrl, res);
  }

  // ── 404 fallback ──────────────────────────
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not Found");
});

// ─────────────────────────────────────────────
// BACKGROUND JOBS
// ─────────────────────────────────────────────
// Idle session background summarizer (Phase 3)
setInterval(async () => {
  const idleTimeLimit = 10 * 60 * 1000; // 10 minutes in milliseconds
  try {
    const idleSessions = memory.getIdleSessions(idleTimeLimit);

    for (const sessionId of idleSessions) {
      const history = memory.getSession(sessionId);
      if (history.length > 0) {
        console.log(`⏳ Session [${sessionId}] is idle. Generating summary...`);
        try {
          const summary = await ollama.generateSummary(history);
          memory.saveSummary(summary);
          memory.clearSession(sessionId); // Reset chat history so next interaction starts clean
          console.log(`✅ Session [${sessionId}] summarized and cleared.`);
        } catch (err) {
          console.error(`⚠️  Failed to summarize session [${sessionId}]:`, err.message || err);
        }
      }
    }
  } catch (err) {
    console.error("⚠️ Error in background summarizer loop:", err.message || err);
  }
}, 30000); // Check every 30 seconds

server.listen(config.PORT, () => {
  console.log(`🚀 JARVIS Server running at http://localhost:${config.PORT}`);
  console.log(`🧠 Model: ${ollama.getModel()}  |  Ollama: ${ollama.getOllamaUrl()}`);
});