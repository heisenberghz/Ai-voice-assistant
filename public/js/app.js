/**
 * JARVIS V3 — Frontend Application Logic
 * Handles speech recognition, TTS, split-layout UI, diagnostics, and server communication.
 */

window.onload = () => {
  // ── Session ID ───────────────────────────────────────────────────────────
  const sessionId = crypto.randomUUID ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

  // ── DOM References ───────────────────────────────────────────────────────
  const statusText = document.getElementById("statusText");
  const statusDot = document.getElementById("statusDot");
  const conversationDisplay = document.getElementById("conversationDisplay");
  const audioWave = document.getElementById("audioWave");
  const startBtn = document.getElementById("startBtn");
  const textInput = document.getElementById("textInput");
  const sendBtn = document.getElementById("sendBtn");
  const modelSelect = document.getElementById("modelSelect");
  
  // HUD Sidebar References
  const micStatusText = document.getElementById("micStatusText");
  const sysStateText = document.getElementById("sysStateText");
  const latencyVal = document.getElementById("latencyVal");
  const diskUsageVal = document.getElementById("diskUsageVal");
  const notesList = document.getElementById("notesList");
  const remindersList = document.getElementById("remindersList");
  const footerHint = document.getElementById("footerHint");

  // Modal References
  const confirmModal = document.getElementById("confirmModal");
  const modalCommandText = document.getElementById("modalCommandText");
  const denyActionBtn = document.getElementById("denyActionBtn");
  const allowActionBtn = document.getElementById("allowActionBtn");

  // ── Browser Compatibility Check ──────────────────────────────────────────
  const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognitionAPI) {
    statusText.innerText = "Unsupported Browser";
    startBtn.disabled = true;
    startBtn.title = "Voice recognition requires Chrome or a Chromium-based browser.";
    addMessage("> Speech Recognition is not supported in this browser. Please use Chrome.", "system");
  }

  // ── Speech Recognition Setup ─────────────────────────────────────────────
  let recognition = null;
  if (SpeechRecognitionAPI) {
    recognition = new SpeechRecognitionAPI();
    recognition.lang = "en-US";
    recognition.continuous = true;
  }

  let isListening = false;

  function safeStartRecognition() {
    if (!recognition) return;
    if (!isListening && audioEnabled && !isProcessing) {
      isListening = true;
      try {
        recognition.start();
        updateUIState("listening");
      } catch (e) {
        isListening = false;
        console.warn("Recognition start failed:", e.message);
      }
    }
  }

  function safeStopRecognition() {
    if (!recognition) return;
    if (isListening) {
      isListening = false;
      try {
        recognition.stop();
        if (isProcessing) {
          updateUIState("processing");
        } else {
          updateUIState("idle");
        }
      } catch (e) {
        console.warn("Recognition stop failed:", e.message);
      }
    }
  }

  // ── State ─────────────────────────────────────────────────────────────────
  let audioEnabled = false;
  let isProcessing = false;

  // ── Voice Synthesis Variables ─────────────────────────────────────────────
  let speechQueue = [];
  let speaking = false;
  let speechBuffer = "";
  let inBracket = false;
  let voices = [];

  function loadVoices() {
    voices = speechSynthesis.getVoices();
  }
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;

  // Selects local/offline English female voices to avoid network/API delay stutters
  function getBestVoice() {
    const allVoices = speechSynthesis.getVoices();
    const englishLocal = allVoices.filter(v => v.lang.startsWith("en") && v.localService);
    if (englishLocal.length > 0) {
      // Prioritize Microsoft Zira on Windows (natural female tone)
      const zira = englishLocal.find(v => v.name.toLowerCase().includes("zira"));
      if (zira) return zira;
      
      // Fallback to other local offline female voices if available (e.g. Helen, Hazel, Susan)
      const femaleNames = ["helen", "hazel", "susan", "female", "natural"];
      for (const name of femaleNames) {
        const found = englishLocal.find(v => v.name.toLowerCase().includes(name));
        if (found) return found;
      }
      
      return englishLocal[0];
    }
    const english = allVoices.filter(v => v.lang.startsWith("en"));
    if (english.length > 0) {
      const ziraFallback = english.find(v => v.name.toLowerCase().includes("zira"));
      if (ziraFallback) return ziraFallback;
      return english[0];
    }
    return allVoices[0] || null;
  }

  // Unified UI status state synchronizer
  function updateUIState(state) {
    statusDot.className = "status-dot";
    
    if (state === "idle") {
      statusText.innerText = audioEnabled ? "Listening" : "Ready";
      sysStateText.innerText = "READY";
      sysStateText.className = "info-text";
      micStatusText.innerText = audioEnabled ? "LISTENING" : "MUTED";
      micStatusText.className = audioEnabled ? "success-text" : "danger-text";
      if (audioEnabled) {
        statusDot.classList.add("listening");
      }
    } else if (state === "listening") {
      statusText.innerText = "Listening";
      sysStateText.innerText = "LISTENING";
      sysStateText.className = "success-text";
      micStatusText.innerText = "ACTIVE";
      micStatusText.className = "success-text";
      statusDot.classList.add("listening");
    } else if (state === "processing") {
      statusText.innerText = "Thinking";
      sysStateText.innerText = "THINKING";
      sysStateText.className = "info-text";
      micStatusText.innerText = "STANDBY";
      micStatusText.className = "tech-gray";
      statusDot.classList.add("thinking");
    } else if (state === "speaking") {
      statusText.innerText = "Speaking";
      sysStateText.innerText = "TRANSMITTING";
      sysStateText.className = "info-text";
      micStatusText.innerText = "STANDBY";
      micStatusText.className = "tech-gray";
      statusDot.classList.add("speaking");
    }
  }

  // Restart mic only when conversation streaming AND speech output are finished
  function checkRestartMicrophone() {
    if (audioEnabled && !isProcessing && !speaking && speechQueue.length === 0) {
      safeStartRecognition();
      updateUIState("listening");
    } else if (!isProcessing && !speaking && speechQueue.length === 0) {
      updateUIState("idle");
    }
  }

  function speakNext() {
    if (speechQueue.length === 0) {
      speaking = false;
      checkRestartMicrophone();
      return;
    }
    speaking = true;
    updateUIState("speaking");
    const text = speechQueue.shift();
    const speech = new SpeechSynthesisUtterance(text);
    
    const bestVoice = getBestVoice();
    if (bestVoice) speech.voice = bestVoice;
    
    speech.onend = () => {
      speakNext();
    };
    speech.onerror = (e) => {
      console.warn("TTS Synthesis Error:", e);
      speakNext();
    };
    
    speechSynthesis.speak(speech);
  }

  // Real-time character-by-character bracket filtering
  function processTextForSpeech(chunk) {
    let output = "";
    for (let i = 0; i < chunk.length; i++) {
      const char = chunk[i];
      if (char === "[") {
        inBracket = true;
      } else if (char === "]") {
        inBracket = false;
        continue;
      }
      if (!inBracket && char !== "]") {
        output += char;
      }
    }
    return output;
  }

  // Stream splitting logic based on punctuation and maximum text buffer size
  function queueSentencesFromBuffer(isFinal = false) {
    let search = true;
    while (search) {
      search = false;
      let boundaryIdx = -1;
      let boundaryLen = 1;

      const nextPeriod = speechBuffer.indexOf(".");
      const nextExcl = speechBuffer.indexOf("!");
      const nextQuest = speechBuffer.indexOf("?");
      const nextNewline = speechBuffer.indexOf("\n");

      const indices = [nextPeriod, nextExcl, nextQuest, nextNewline].filter(idx => idx >= 0);
      if (indices.length > 0) {
        boundaryIdx = Math.min(...indices);
        boundaryLen = 1;
      }

      // Fallback: ONLY split on space if the buffer has grown very long without punctuation
      if (boundaryIdx === -1 && speechBuffer.length > 110) {
        const lastSpace = speechBuffer.lastIndexOf(" ", 110);
        if (lastSpace > 30) {
          boundaryIdx = lastSpace;
          boundaryLen = 1;
        }
      }

      if (boundaryIdx !== -1) {
        const sentence = speechBuffer.substring(0, boundaryIdx + boundaryLen).trim();
        speechBuffer = speechBuffer.substring(boundaryIdx + boundaryLen);
        if (sentence.length > 1) {
          speechQueue.push(sentence);
          if (!speaking) speakNext();
        }
        search = true;
      }
    }

    if (isFinal && speechBuffer.trim().length > 0) {
      speechQueue.push(speechBuffer.trim());
      if (!speaking) speakNext();
      speechBuffer = "";
    }
  }

  // Helper: Get time-of-day greeting
  function getGreeting() {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return "Good morning, sir.";
    if (hour >= 12 && hour < 17) return "Good afternoon, sir.";
    if (hour >= 17 && hour < 21) return "Good evening, sir.";
    return "Working late, sir?";
  }

  // ── Toggle Audio ──────────────────────────────────────────────────────────
  window.toggleAudio = function () {
    if (audioEnabled) {
      audioEnabled = false;
      safeStopRecognition();
      speechSynthesis.cancel();
      updateUIState("idle");
      audioWave.style.display = "none";
      startBtn.innerText = "🎙️";
      startBtn.title = "Start voice control";
      footerHint.innerText = "Press '🎙️ Start' or type a command to communicate";
    } else {
      audioEnabled = true;
      startBtn.innerText = "⏹️";
      startBtn.title = "Stop voice control";
      footerHint.innerText = "Listening... Speak after the prompt";
      
      const greetingText = `${getGreeting()} Jarvis is online.`;
      const intro = new SpeechSynthesisUtterance(greetingText);
      const bestVoice = getBestVoice();
      if (bestVoice) intro.voice = bestVoice;
      
      intro.onend = () => {
        safeStartRecognition();
        audioWave.style.display = "flex";
      };
      speechSynthesis.speak(intro);
    }
  };

  // ── Send Message (shared by voice + text input) ───────────────────────────
  async function sendMessage(command, skipAddMessage = false) {
    if (!command.trim() || isProcessing) return;

    isProcessing = true;
    safeStopRecognition();
    updateUIState("processing");

    if (!skipAddMessage) {
      addMessage(command, "user");
    }

    const startTime = Date.now();
    let firstByteReceived = false;

    try {
      const res = await fetch("/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: command, sessionId }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Server error ${res.status}: ${errText}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      let fullText = "";
      const messageElement = addMessage("", "ai");

      // Reset voice state for this turn
      speechQueue = [];
      speechBuffer = "";
      inBracket = false;
      speaking = false;
      speechSynthesis.cancel();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        // Monitor first byte arrival to update Diagnostics RTT Latency
        if (!firstByteReceived) {
          firstByteReceived = true;
          const latency = Date.now() - startTime;
          latencyVal.innerText = `${latency}ms`;
        }

        const chunk = decoder.decode(value, { stream: true });
        fullText += chunk;

        // Strip tags in the UI
        const cleanText = fullText.replace(/\[[A-Z]+:.*?\]/g, "").trim();
        messageElement.innerText = "> JARVIS: " + cleanText;
        conversationDisplay.scrollTop = conversationDisplay.scrollHeight;

        // Intercept tags in chunk to log notifications
        const rememberRegex = /\[REMEMBER:\s*([^|]+?)\s*\|\s*([^\]]+?)\s*\]/gi;
        let match;
        while ((match = rememberRegex.exec(chunk)) !== null) {
          const key = match[1].trim();
          const val = match[2].trim();
          window.jarvisToast.show(`Fact stored: ${key} = ${val}`, "success");
          setTimeout(loadMemoryList, 800); // Reload memory list in sidebar
        }

        if (audioEnabled) {
          const cleanChunk = processTextForSpeech(chunk);
          speechBuffer += cleanChunk;
          queueSentencesFromBuffer(false);
        }
      }

      if (audioEnabled) {
        queueSentencesFromBuffer(true);
      }

      isProcessing = false;
      checkRestartMicrophone();

    } catch (err) {
      addMessage("Error: " + err.message, "system");
      isProcessing = false;
      checkRestartMicrophone();
    }
  }

  // ── Speech Result Handler ─────────────────────────────────────────────────
  if (recognition) {
    recognition.onresult = async (event) => {
      const text = event.results[event.results.length - 1][0].transcript.toLowerCase();

      if (!text.includes("jarvis")) return;

      const command = text.replace("jarvis", "").trim();
      if (!command || isProcessing) return;

      addMessage(text, "user");
      sendMessage(command, true);
    };

    recognition.onend = () => {
      isListening = false;
      if (audioEnabled && !isProcessing) {
        checkRestartMicrophone();
      }
    };

    recognition.onerror = (event) => {
      console.warn("Speech recognition error:", event.error);
      isListening = false;
      if (audioEnabled && !isProcessing && event.error !== "not-allowed") {
        setTimeout(checkRestartMicrophone, 500);
      }
    };
  }

  // ── Text Input Handler ────────────────────────────────────────────────────
  if (textInput && sendBtn) {
    sendBtn.addEventListener("click", () => {
      const text = textInput.value.trim();
      if (text) {
        textInput.value = "";
        sendMessage(text);
      }
    });

    textInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendBtn.click();
      }
    });
  }

  // ── Model Selector Change Handler ─────────────────────────────────────────
  if (modelSelect) {
    modelSelect.addEventListener("change", async () => {
      const selectedModel = modelSelect.value;
      statusText.innerText = "Configuring";
      try {
        const res = await fetch("/api/model", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: selectedModel })
        });
        if (res.ok) {
          const data = await res.json();
          window.jarvisToast.show(`Core switched to: ${data.model}`, "success");
        } else {
          throw new Error("Switch failed");
        }
      } catch (err) {
        window.jarvisToast.show(err.message || "Failed to switch active model", "error");
      } finally {
        updateUIState("idle");
      }
    });
  }

  // ── Load Memory facts list into Sidebar Notes Widget ───────────────────────
  async function loadMemoryList() {
    try {
      const res = await fetch("/api/memory");
      if (res.ok) {
        const facts = await res.json();
        notesList.innerHTML = "";
        
        const entries = Object.entries(facts);
        if (entries.length === 0) {
          notesList.innerHTML = '<div class="empty-list-text">No active notes.</div>';
          return;
        }

        entries.forEach(([key, val]) => {
          const item = document.createElement("div");
          item.className = "hud-list-item";
          item.innerHTML = `
            <span title="${key}: ${val}">📌 ${key}: <strong>${val}</strong></span>
          `;
          notesList.appendChild(item);
        });
      }
    } catch (e) {
      console.warn("Failed to load memory facts list:", e);
    }
  }

  // ── Load Server Status and ModelDropdown on Page Startup ───────────────────
  async function loadSystemStatus() {
    try {
      const res = await fetch("/api/status");
      if (res.ok) {
        const data = await res.json();
        if (data.model && modelSelect) {
          modelSelect.value = data.model;
        }
      }
    } catch (e) {
      console.warn("Failed to retrieve startup diagnostics:", e);
    } finally {
      updateUIState("idle");
    }
  }

  // ── Helper: Add message to conversation display ───────────────────────────
  function addMessage(text, type) {
    const messageElement = document.createElement("div");
    messageElement.className = `message ${type}`;
    if (type === "user") {
      messageElement.innerText = "> You: " + text;
    } else if (type === "ai") {
      messageElement.innerText = "> JARVIS: " + text;
    } else {
      messageElement.innerText = text;
    }
    conversationDisplay.appendChild(messageElement);
    conversationDisplay.scrollTop = conversationDisplay.scrollHeight;
    return messageElement;
  }

  // Startup sequence
  loadSystemStatus();
  loadMemoryList();
  addMessage(getGreeting(), "ai");
};
