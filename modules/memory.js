/**
 * JARVIS - Memory Module
 * Manages per-session conversation history and persistent storage.
 *
 * Exports:
 *   - getSession(sessionId)                — returns or creates a chat history array
 *   - appendToSession(sessionId, role, content) — pushes a message and trims history
 *   - persistMemory(sessionId)             — writes default session to disk (async)
 *   - loadFromDisk()                       — seeds sessions from memory.json on startup
 */

const fs = require("fs");
const config = require("./config");

// In-memory session store keyed by sessionId
const sessions = {};

/**
 * Load saved conversation from disk into the "default" session.
 * Called once at server startup.
 */
function loadFromDisk() {
  try {
    const saved = JSON.parse(fs.readFileSync(config.MEMORY_FILE, "utf-8"));
    if (Array.isArray(saved) && saved.length > 0) {
      sessions["default"] = saved;
      console.log("✅ Loaded previous conversation from memory.json");
    }
  } catch {
    sessions["default"] = [];
  }
}

/**
 * Get or create a session's chat history.
 */
function getSession(sessionId = "default") {
  if (!sessions[sessionId]) {
    sessions[sessionId] = [];
  }
  return sessions[sessionId];
}

// Track metadata (last activity and summary flags) for each session
const sessionMetadata = {};

/**
 * Append a message to a session and trim to MAX_HISTORY.
 */
function appendToSession(sessionId, role, content) {
  const history = getSession(sessionId);
  history.push({ role, content });
  while (history.length > config.MAX_HISTORY) history.shift();

  // Track session activity
  sessionMetadata[sessionId] = {
    lastActivity: Date.now(),
    needsSummary: true,
  };

  return history;
}

/**
 * Returns a list of sessionIds that are idle (no messages in maxAgeMs)
 * and have new messages that need to be summarized.
 */
function getIdleSessions(maxAgeMs) {
  const now = Date.now();
  const idleSessions = [];

  for (const sessionId in sessionMetadata) {
    const meta = sessionMetadata[sessionId];
    if (meta.needsSummary && now - meta.lastActivity > maxAgeMs) {
      idleSessions.push(sessionId);
    }
  }

  return idleSessions;
}

/**
 * Clear a session's history and reset its metadata.
 */
function clearSession(sessionId) {
  sessions[sessionId] = [];
  if (sessionMetadata[sessionId]) {
    sessionMetadata[sessionId].needsSummary = false;
  }
}

/**
 * Persist the default session to disk asynchronously (non-blocking).
 */
function persistMemory(sessionId) {
  if (sessionId !== "default") return;
  const history = getSession(sessionId);
  fs.writeFile(config.MEMORY_FILE, JSON.stringify(history, null, 2), (err) => {
    if (err) console.error("⚠️  Failed to persist memory:", err.message);
  });
}

/**
 * Retrieve all key-value facts about the user.
 */
function getFacts() {
  try {
    if (fs.existsSync(config.IMPORTANT_MEMORY_FILE)) {
      const data = fs.readFileSync(config.IMPORTANT_MEMORY_FILE, "utf-8");
      return JSON.parse(data) || {};
    }
  } catch (err) {
    console.error("⚠️  Error reading important_memory.json:", err.message);
  }
  return {};
}

/**
 * Save a key-value fact to disk asynchronously.
 */
function saveFact(key, value) {
  const facts = getFacts();
  facts[key] = value;
  fs.writeFile(config.IMPORTANT_MEMORY_FILE, JSON.stringify(facts, null, 2), (err) => {
    if (err) console.error("⚠️  Failed to save fact:", err.message);
    else console.log(`🧠 Fact saved: ${key} -> ${value}`);
  });
}

/**
 * Get the most recent conversation summaries.
 */
function getRecentSummaries(limit = 5) {
  try {
    if (fs.existsSync(config.SUMMARIES_FILE)) {
      const data = fs.readFileSync(config.SUMMARIES_FILE, "utf-8");
      const summaries = JSON.parse(data);
      if (Array.isArray(summaries)) {
        return summaries.slice(-limit);
      }
    }
  } catch (err) {
    console.error("⚠️  Error reading summaries.json:", err.message);
  }
  return [];
}

/**
 * Save a conversation summary to disk asynchronously.
 */
function saveSummary(summaryText) {
  let summaries = [];
  try {
    if (fs.existsSync(config.SUMMARIES_FILE)) {
      const data = fs.readFileSync(config.SUMMARIES_FILE, "utf-8");
      summaries = JSON.parse(data);
      if (!Array.isArray(summaries)) summaries = [];
    }
  } catch {
    summaries = [];
  }

  summaries.push({
    timestamp: new Date().toISOString(),
    text: summaryText,
  });

  // Limit total saved summaries to prevent file bloating (keep last 50)
  if (summaries.length > 50) {
    summaries.shift();
  }

  fs.writeFile(config.SUMMARIES_FILE, JSON.stringify(summaries, null, 2), (err) => {
    if (err) console.error("⚠️  Failed to save conversation summary:", err.message);
    else console.log("💾 Conversation summary saved.");
  });
}

module.exports = {
  loadFromDisk,
  getSession,
  appendToSession,
  persistMemory,
  getFacts,
  saveFact,
  getRecentSummaries,
  saveSummary,
  getIdleSessions,
  clearSession,
};
