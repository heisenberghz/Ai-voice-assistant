#!/usr/bin/env node

/**
 * JARVIS - Command Line Interface
 * Interactive CLI for conversing with JARVIS using Ollama models
 * 
 * Usage:
 *   node jarvis-ollama.js
 * 
 * Environment Variables:
 *   OLLAMA_URL - Ollama server URL (default: http://localhost:11434)
 *   JARVIS_MODEL - Model to use (default: neural-chat)
 * 
 * Features:
 *   - Natural conversation with AI
 *   - Maintains conversation history
 *   - JARVIS personality from Iron Man
 */

const readline = require("readline");
const http = require("http");
const say = require("say");

class JarvisOllama {
  constructor() {
    this.conversationHistory = [];
    this.ollamaUrl = process.env.OLLAMA_URL || "http://localhost:11434";
    this.model = process.env.JARVIS_MODEL || "neural-chat";

    // Parse the URL once so downstream methods use the correct host/port.
    try {
      const parsed = new URL(this.ollamaUrl);
      this._ollamaHostname = parsed.hostname;
      this._ollamaPort = parseInt(parsed.port, 10) || (parsed.protocol === "https:" ? 443 : 80);
    } catch {
      console.error(`❌ Invalid OLLAMA_URL: "${this.ollamaUrl}". Using localhost:11434.`);
      this._ollamaHostname = "localhost";
      this._ollamaPort = 11434;
    }

    this.systemPrompt = `You are JARVIS, Tony Stark's AI assistant from Iron Man.
Be sophisticated, intelligent, slightly witty, and helpful.
Keep responses concise but informative.`;

    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
  }

  async checkOllamaConnection() {
    return new Promise((resolve) => {
      const req = http.get(`${this.ollamaUrl}/api/tags`, (res) => {
        // Consume response body to avoid socket hang.
        res.resume();
        resolve(res.statusCode === 200);
      });
      req.on("error", () => resolve(false));
    });
  }

  async callOllama(messages) {
    return new Promise((resolve, reject) => {
      const payload = JSON.stringify({
        model: this.model,
        messages: messages,
        stream: false,
      });

      // Use the parsed hostname/port from OLLAMA_URL so remote servers work.
      const options = {
        hostname: this._ollamaHostname,
        port: this._ollamaPort,
        path: "/api/chat",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        },
      };

      const req = http.request(options, (res) => {
        let data = "";

        res.on("data", (chunk) => (data += chunk));

        res.on("end", () => {
          try {
            const response = JSON.parse(data);
            resolve(response.message.content);
          } catch {
            reject("Error parsing response");
          }
        });
      });

      req.on("error", reject);
      req.write(payload);
      req.end();
    });
  }

  async processWithOllama(userInput) {
    try {
      this.conversationHistory.push({
        role: "user",
        content: userInput,
      });

      const messages = [
        { role: "system", content: this.systemPrompt },
        ...this.conversationHistory,
      ];

      console.log("⏳ Processing...\n");

      const response = await this.callOllama(messages);

      this.conversationHistory.push({
        role: "assistant",
        content: response,
      });

      console.log("🤖 JARVIS:\n" + response + "\n");

      // 🔊 Speak response
      say.speak(response);

    } catch (err) {
      console.error("❌ Error:", err);
    }
  }

  async processInput(input) {
    input = input.trim();

    if (!input) return;

    if (input.toLowerCase() === "exit") {
      console.log("Goodbye sir.");
      process.exit(0);
    }

    await this.processWithOllama(input);
  }

  async start() {
    const connected = await this.checkOllamaConnection();

    if (!connected) {
      console.log("❌ Ollama not running. Start with: ollama serve");
      process.exit(1);
    }

    console.log("🤖 JARVIS Voice Edition Ready!\n");

    const ask = () => {
      this.rl.question("You: ", async (input) => {
        await this.processInput(input);
        ask();
      });
    };

    ask();
  }
}

new JarvisOllama().start();