/**
 * JARVIS - Web Server
 * Provides HTTP server with web UI and Ollama AI integration
 * 
 * Usage:
 *   node server.js
 * 
 * Server runs at: http://localhost:3000
 * API Endpoint: POST /ask
 */

const http = require("http");
const fs = require("fs");

// 🧠 MEMORY
let chatHistory = [];
try {
  chatHistory = JSON.parse(fs.readFileSync("memory.json", "utf-8"));
} catch {
  chatHistory = [];
}

let importantMemory = {};
try {
  importantMemory = JSON.parse(fs.readFileSync("important_memory.json", "utf-8"));
} catch {
  importantMemory = {};
}

const server = http.createServer(async (req, res) => {

  // Serve UI
  if (req.method === "GET") {
    const file = fs.readFileSync("index.html");
    res.writeHead(200, { "Content-Type": "text/html" });
    return res.end(file);
  }

  // Handle AI
  if (req.method === "POST" && req.url === "/ask") {
  let body = "";

  req.on("data", chunk => body += chunk);

  req.on("end", async () => {
    const { message } = JSON.parse(body);

    console.log("User message:", message); // 🔍 DEBUG

    chatHistory.push({ role: "user", content: message });
    if (chatHistory.length > 6) chatHistory.shift();

    try {
      console.log("Sending request to Ollama...");

      const ollamaRes = await fetch("http://127.0.0.1:11434/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "phi3:mini",
          messages: [
            {
              role: "system",
              content: "You are JARVIS. Speak clearly with proper spacing."
            },
            ...chatHistory
          ],
          stream: true,
          options: {
            num_predict: 40,
            temperature: 0.6
          }
        })
      });

      console.log("Ollama response status:", ollamaRes.status);

      // 🚨 SAFETY CHECK
      if (!ollamaRes.ok) {
        res.writeHead(500);
        return res.end("Ollama error: " + ollamaRes.status);
      }

      // 🔥 STREAM RESPONSE
      res.writeHead(200, {
        "Content-Type": "text/plain",
        "Transfer-Encoding": "chunked"
      });

      const reader = ollamaRes.body.getReader();
      const decoder = new TextDecoder();

      let fullReply = "";

      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          console.log("Stream finished"); // 🔍 DEBUG
          break;
        }

        const chunk = decoder.decode(value);
        console.log("Chunk received:", chunk); // 🔍 DEBUG

        const lines = chunk.split("\n");

        for (let line of lines) {
          if (!line.trim()) continue;

          try {
            const parsed = JSON.parse(line);

            if (parsed.message?.content) {
              const text = parsed.message.content;

              fullReply += text;
              res.write(text);
            }
          } catch (e) {
            console.log("JSON parse error:", line);
          }
        }
      }

      // 🧠 SAVE MEMORY
      chatHistory.push({ role: "assistant", content: fullReply });
      fs.writeFileSync("memory.json", JSON.stringify(chatHistory, null, 2));

      res.end();

    } catch (err) {
      console.log("SERVER ERROR:", err);
      res.writeHead(500);
      res.end("Error: " + err.message);
    }
  });
}

});

server.listen(3000, () => {
  console.log("🚀 Server running at http://localhost:3000");
});