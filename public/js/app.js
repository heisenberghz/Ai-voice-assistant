/**
 * JARVIS V3 — Frontend Application Logic
 * Handles speech recognition, TTS, chat UI, and server communication.
 */

window.onload = () => {

  // ── Session ID ───────────────────────────────────────────────────────────
  const sessionId = crypto.randomUUID ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

  // ── DOM References ───────────────────────────────────────────────────────
  const statusText = document.getElementById("statusText");
  const conversationDisplay = document.getElementById("conversationDisplay");
  const recordingIndicator = document.getElementById("recordingIndicator");
  const audioWave = document.getElementById("audioWave");
  const startBtn = document.getElementById("startBtn");
  const textInput = document.getElementById("textInput");
  const sendBtn = document.getElementById("sendBtn");

  // ── Browser Compatibility Check ──────────────────────────────────────────
  const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognitionAPI) {
    statusText.innerText = "Unsupported Browser";
    startBtn.disabled = true;
    startBtn.title = "Voice recognition requires Chrome or a Chromium-based browser.";
    addMessage("> Speech Recognition is not supported in this browser. Please use Chrome.", "system");
    // Text input still works even without voice.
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
    
    // Remote/online fallback prioritizing Zira if available
    const english = allVoices.filter(v => v.lang.startsWith("en"));
    if (english.length > 0) {
      const ziraFallback = english.find(v => v.name.toLowerCase().includes("zira"));
      if (ziraFallback) return ziraFallback;
      return english[0];
    }
    return allVoices[0] || null;
  }

  // Restart mic only when conversation streaming AND speech output are finished
  function checkRestartMicrophone() {
    if (audioEnabled && !isProcessing && !speaking && speechQueue.length === 0) {
      safeStartRecognition();
      statusText.innerText = "Listening";
      recordingIndicator.classList.add("active");
    }
  }

  function speakNext() {
    if (speechQueue.length === 0) {
      speaking = false;
      checkRestartMicrophone();
      return;
    }
    speaking = true;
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

      // If no sentence boundary, check if buffer is getting long and split at a clause boundary
      if (boundaryIdx === -1 && speechBuffer.length > 60) {
        const nextComma = speechBuffer.indexOf(",");
        const nextSemicolon = speechBuffer.indexOf(";");
        const nextColon = speechBuffer.indexOf(":");
        const clauseIndices = [nextComma, nextSemicolon, nextColon].filter(idx => idx >= 0);
        if (clauseIndices.length > 0) {
          boundaryIdx = Math.min(...clauseIndices);
          boundaryLen = 1;
        }
      }

      // If still no boundary but buffer is extremely long, split at the last space before 90 characters
      if (boundaryIdx === -1 && speechBuffer.length > 90) {
        const lastSpace = speechBuffer.lastIndexOf(" ", 90);
        if (lastSpace > 20) {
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
      statusText.innerText = "Offline";
      recordingIndicator.classList.remove("active");
      audioWave.style.display = "none";
      startBtn.innerText = "🎙️ Start";
    } else {
      audioEnabled = true;
      
      // Dynamic time-based greeting for voice intro
      const greetingText = `${getGreeting()} Jarvis is online.`;
      const intro = new SpeechSynthesisUtterance(greetingText);
      
      const bestVoice = getBestVoice();
      if (bestVoice) intro.voice = bestVoice;
      
      intro.onend = () => {
        safeStartRecognition();
        statusText.innerText = "Listening";
        recordingIndicator.classList.add("active");
        audioWave.style.display = "flex";
        startBtn.innerText = "⏹️ Stop";
      };
      speechSynthesis.speak(intro);
    }
  };

  // ── Send Message (shared by voice + text input) ───────────────────────────
  async function sendMessage(command, skipAddMessage = false) {
    if (!command.trim() || isProcessing) return;

    isProcessing = true;
    safeStopRecognition();
    recordingIndicator.classList.remove("active");
    statusText.innerText = "Processing";

    if (!skipAddMessage) {
      addMessage(command, "user");
    }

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

        const chunk = decoder.decode(value, { stream: true });
        fullText += chunk;

        // Clean UI: strip [ACTION: ...], [REMEMBER: ...] tags
        const cleanText = fullText.replace(/\[[A-Z]+:.*?\]/g, "").trim();
        messageElement.innerText = "> JARVIS: " + cleanText;
        conversationDisplay.scrollTop = conversationDisplay.scrollHeight;

        if (audioEnabled) {
          // Process chunk to filter out tag patterns from speech stream
          const cleanChunk = processTextForSpeech(chunk);
          speechBuffer += cleanChunk;
          queueSentencesFromBuffer(false);
        }
      }

      // Process any final remaining text
      if (audioEnabled) {
        queueSentencesFromBuffer(true);
      }

      isProcessing = false;
      checkRestartMicrophone(); // Check if we can listen again (will wait if still speaking)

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

      // Add the raw voice transcription to UI
      addMessage(text, "user");

      // Call the shared sendMessage function, skipping duplicate addMessage call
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

  // Mark the UI as ready and print greeting
  statusText.innerText = "Ready";
  addMessage(getGreeting(), "ai");
};
