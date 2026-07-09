/**
 * JARVIS - Voice Module
 * Handles text-to-speech and AI interactions with voice support.
 *
 * Features:
 *   - OS check: exits gracefully on non-Windows systems
 *   - Text-to-speech output via system say command
 *   - Ollama API integration
 *   - Persistent PowerShell process for low-latency speech recognition
 *
 * Environment Variables:
 *   OLLAMA_URL   - Ollama server URL (default: http://localhost:11434)
 *   JARVIS_MODEL - Model to use (default: neural-chat)
 *
 * Usage:
 *   node jarvis-voice.js
 */

const readline = require("readline");
const http = require("http");
const say = require("say");
const { spawn } = require("child_process");

// ─────────────────────────────────────────────
// OS CHECK: Windows-only feature
// ─────────────────────────────────────────────
if (process.platform !== "win32") {
  console.error(
    "❌ Native speech recognition in jarvis-voice.js requires Windows.\n" +
    "   On macOS/Linux, use jarvis-ollama.js for text-based interaction instead.\n" +
    "   Alternatively, set up a cross-platform STT solution and update listenOnce()."
  );
  process.exit(1);
}

class JarvisVoice {
  constructor() {
    this.ollamaUrl = process.env.OLLAMA_URL || "http://localhost:11434";
    this.model = process.env.JARVIS_MODEL || "neural-chat";

    // Parse OLLAMA_URL once for the http.request options.
    try {
      const parsed = new URL(this.ollamaUrl);
      this._ollamaHostname = parsed.hostname;
      this._ollamaPort = parseInt(parsed.port, 10) || (parsed.protocol === "https:" ? 443 : 80);
    } catch {
      console.error(`❌ Invalid OLLAMA_URL: "${this.ollamaUrl}". Using localhost:11434.`);
      this._ollamaHostname = "localhost";
      this._ollamaPort = 11434;
    }

    // Single persistent PowerShell process for speech recognition.
    // Avoids spawning a new process (with its 1.5–3s startup cost) per query.
    this._psProcess = null;
    this._psCallback = null;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Start a long-lived PowerShell process that listens for a single
  // recognition result when prompted and writes the transcript to stdout.
  // ──────────────────────────────────────────────────────────────────────────
  _initPowerShell() {
    const psScript = `
Add-Type -AssemblyName System.Speech
$recognizer = New-Object System.Speech.Recognition.SpeechRecognitionEngine
$recognizer.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
$recognizer.SetInputToDefaultAudioDevice()

while ($true) {
  $trigger = [Console]::ReadLine()
  if ($trigger -eq "LISTEN") {
    $result = $recognizer.Recognize([TimeSpan]::FromSeconds(10))
    if ($result -ne $null) {
      Write-Output ("RESULT:" + $result.Text)
    } else {
      Write-Output "RESULT:"
    }
    [Console]::Out.Flush()
  } elseif ($trigger -eq "EXIT") {
    break
  }
}
`;

    this._psProcess = spawn("powershell", ["-NoProfile", "-NonInteractive", "-Command", psScript], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    this._psProcess.stdout.on("data", (data) => {
      const lines = data.toString().split("\n");
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith("RESULT:") && this._psCallback) {
          const transcript = trimmed.slice("RESULT:".length).trim();
          const cb = this._psCallback;
          this._psCallback = null;
          cb(transcript || null);
        }
      }
    });

    this._psProcess.stderr.on("data", (data) => {
      // Suppress PowerShell assembly loading noise.
      const msg = data.toString().trim();
      if (msg) console.warn("⚠️  PS stderr:", msg);
    });

    this._psProcess.on("close", (code) => {
      console.log(`PowerShell process exited (code ${code}).`);
      this._psProcess = null;
    });
  }

  speak(text) {
    console.log("\n🤖 JARVIS:\n" + text + "\n");
    say.speak(text);
  }

  async callOllama(prompt) {
    return new Promise((resolve, reject) => {
      const payload = JSON.stringify({
        model: this.model,
        messages: [
          {
            role: "system",
            content: "You are JARVIS, Tony Stark's AI. Be concise, witty, and helpful.",
          },
          { role: "user", content: prompt },
        ],
        stream: false,
      });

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
            const parsed = JSON.parse(data);
            resolve(parsed.message.content);
          } catch {
            reject(new Error("Failed to parse Ollama response."));
          }
        });
      });

      req.on("error", (err) => reject(err));
      req.write(payload);
      req.end();
    });
  }

  // Trigger a single recognition pass via the persistent PowerShell process.
  listenOnce() {
    return new Promise((resolve) => {
      if (!this._psProcess) {
        console.log("❌ PowerShell process not running.");
        return resolve(null);
      }

      console.log("\n🎤 Speak now…");
      this._psCallback = resolve;

      // Signal the persistent PS loop to start recognizing.
      this._psProcess.stdin.write("LISTEN\n");
    });
  }

  async start() {
    console.log("🤖 Voice JARVIS initializing…");
    console.log(`🧠 Model: ${this.model}  |  Ollama: ${this.ollamaUrl}`);

    // Start the persistent PowerShell recognition engine once.
    this._initPowerShell();

    // Give PowerShell a moment to load the Speech assembly on first run.
    await new Promise((resolve) => setTimeout(resolve, 2000));

    console.log("✅ Voice JARVIS Ready! Press ENTER to speak.\n");

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    const loop = async () => {
      rl.question("Press Enter to talk… (or type 'exit' to quit): ", async (input) => {
        if (input.trim().toLowerCase() === "exit") {
          console.log("Goodbye, sir.");
          if (this._psProcess) {
            this._psProcess.stdin.write("EXIT\n");
          }
          rl.close();
          process.exit(0);
        }

        const text = await this.listenOnce();

        if (!text) {
          console.log("Didn't catch that. Please try again.");
          return loop();
        }

        console.log("🗣️  You said:", text);

        try {
          const response = await this.callOllama(text);
          this.speak(response);
        } catch (err) {
          console.error("❌ Ollama error:", err.message);
        }

        loop();
      });
    };

    loop();
  }
}

new JarvisVoice().start();