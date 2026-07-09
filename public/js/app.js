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
  let buffer = "";
  let voices = [];

  function loadVoices() {
    voices = speechSynthesis.getVoices();
  }
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;

  function speakNext() {
    if (speechQueue.length === 0) {
      speaking = false;
      return;
    }
    speaking = true;
    const text = speechQueue.shift();
    const speech = new SpeechSynthesisUtterance(text);
    if (voices.length > 0) speech.voice = voices[0];
    speech.onend = speakNext;
    speechSynthesis.speak(speech);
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
  async function sendMessage(command) {
    if (!command.trim() || isProcessing) return;

    isProcessing = true;
    safeStopRecognition();
    recordingIndicator.classList.remove("active");
    statusText.innerText = "Processing";

    addMessage(command, "user");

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

      // Reset voice state
      speechQueue = [];
      buffer = "";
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
          buffer += chunk;
          const parts = buffer.split(/([.!?])/);
          buffer = parts.pop();
          for (let i = 0; i < parts.length; i += 2) {
            const sentence = (parts[i] + (parts[i + 1] || "")).trim();
            // Clean speech: strip tags before adding to Speech Queue
            const cleanSentence = sentence.replace(/\[[A-Z]+:.*?\]/g, "").trim();
            if (cleanSentence.length > 3) speechQueue.push(cleanSentence);
          }
          if (!speaking) speakNext();
        }
      }

      if (audioEnabled && buffer.trim().length > 0) {
        const cleanBuffer = buffer.replace(/\[[A-Z]+:.*?\]/g, "").trim();
        if (cleanBuffer.length > 0) {
          speechQueue.push(cleanBuffer);
        }
        if (!speaking) speakNext();
        buffer = "";
      }

      isProcessing = false;

      if (audioEnabled) {
        safeStartRecognition();
        statusText.innerText = "Listening";
        recordingIndicator.classList.add("active");
      } else {
        statusText.innerText = "Ready";
      }

    } catch (err) {
      addMessage("Error: " + err.message, "system");
      isProcessing = false;
      if (audioEnabled) {
        safeStartRecognition();
        statusText.innerText = "Listening";
      } else {
        statusText.innerText = "Ready";
      }
    }
  }

  // ── Speech Result Handler ─────────────────────────────────────────────────
  if (recognition) {
    recognition.onresult = async (event) => {
      const text = event.results[event.results.length - 1][0].transcript.toLowerCase();
      addMessage(text, "user");

      if (!text.includes("jarvis")) return;

      const command = text.replace("jarvis", "").trim();
      if (!command || isProcessing) return;

      // Remove the duplicate "user" message since sendMessage adds one too.
      // For voice, the raw transcript is already shown above.
      // We call the core logic directly instead of sendMessage to avoid duplication.
      isProcessing = true;
      safeStopRecognition();
      recordingIndicator.classList.remove("active");
      statusText.innerText = "Processing";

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

        speechQueue = [];
        buffer = "";
        speaking = false;
        speechSynthesis.cancel();

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          fullText += chunk;

          // Clean UI: strip tags
          const cleanText = fullText.replace(/\[[A-Z]+:.*?\]/g, "").trim();
          messageElement.innerText = "> JARVIS: " + cleanText;
          conversationDisplay.scrollTop = conversationDisplay.scrollHeight;

          if (audioEnabled) {
            buffer += chunk;
            const parts = buffer.split(/([.!?])/);
            buffer = parts.pop();
            for (let i = 0; i < parts.length; i += 2) {
              const sentence = (parts[i] + (parts[i + 1] || "")).trim();
              const cleanSentence = sentence.replace(/\[[A-Z]+:.*?\]/g, "").trim();
              if (cleanSentence.length > 3) speechQueue.push(cleanSentence);
            }
            if (!speaking) speakNext();
          }
        }

        if (audioEnabled && buffer.trim().length > 0) {
          const cleanBuffer = buffer.replace(/\[[A-Z]+:.*?\]/g, "").trim();
          if (cleanBuffer.length > 0) {
            speechQueue.push(cleanBuffer);
          }
          if (!speaking) speakNext();
          buffer = "";
        }

        isProcessing = false;
        safeStartRecognition();
        statusText.innerText = "Listening";
        recordingIndicator.classList.add("active");

      } catch (err) {
        addMessage("Error: " + err.message, "system");
        isProcessing = false;
        safeStartRecognition();
        statusText.innerText = "Listening";
      }
    };

    recognition.onend = () => {
      isListening = false;
      if (audioEnabled && !isProcessing) {
        safeStartRecognition();
      }
    };

    recognition.onerror = (event) => {
      console.warn("Speech recognition error:", event.error);
      isListening = false;
      if (audioEnabled && !isProcessing && event.error !== "not-allowed") {
        setTimeout(safeStartRecognition, 500);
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
