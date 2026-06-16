/**
 * JARVIS - Voice Module
 * Handles text-to-speech and AI interactions with voice support
 * 
 * Features:
 *   - Text-to-speech output via system say command
 *   - Ollama API integration
 *   - Voice input/output capabilities
 */

const readline = require("readline");
const http = require("http");
const say = require("say");
const { exec } = require("child_process");

class JarvisVoice {
  constructor() {
    this.ollamaUrl = "http://localhost:11434";
    this.model = "neural-chat";
  }

  speak(text) {
    console.log("\n🤖 JARVIS:\n" + text + "\n");
    say.speak(text);
  }

  async callOllama(prompt) {
    return new Promise((resolve, reject) => {
      const payload = JSON.stringify({
        model: this.model,
        messages: [{ role: "user", content: prompt }],
        stream: false,
      });

      const options = {
        hostname: "localhost",
        port: 11434,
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
            const parsed = JSON.parse(data);
            resolve(parsed.message.content);
          } catch {
            reject("Parse error");
          }
        });
      });

      req.on("error", reject);
      req.write(payload);
      req.end();
    });
  }

  listenOnce() {
    return new Promise((resolve) => {
      console.log("\n🎤 Speak now...");

      // Windows speech recognition via PowerShell
      const command = `
      powershell -Command "
      Add-Type -AssemblyName System.Speech;
      $recognizer = New-Object System.Speech.Recognition.SpeechRecognitionEngine;
      $recognizer.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar));
      $recognizer.SetInputToDefaultAudioDevice();
      Write-Host 'Listening...';
      $result = $recognizer.Recognize();
      if ($result -ne $null) {
        Write-Output $result.Text;
      }
      "
      `;

      exec(command, (error, stdout, stderr) => {
        if (error) {
          console.log("❌ Mic error");
          resolve(null);
        } else {
          resolve(stdout.trim());
        }
      });
    });
  }

  async start() {
    console.log("🤖 Voice JARVIS Ready!");
    console.log("Press ENTER to speak\n");

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    const loop = async () => {
      rl.question("Press Enter to talk...", async () => {
        const text = await this.listenOnce();

        if (!text) {
          console.log("Didn't catch that.");
          return loop();
        }

        console.log("🗣️ You said:", text);

        const response = await this.callOllama(text);
        this.speak(response);

        loop();
      });
    };

    loop();
  }
}

new JarvisVoice().start();