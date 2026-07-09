/**
 * JARVIS - Shared Configuration
 * Central place for all environment variables and constants.
 */

const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data");

module.exports = {
  PORT: process.env.PORT || 3000,
  MODEL: process.env.JARVIS_MODEL || "gemma3:1b",
  OLLAMA_URL: process.env.OLLAMA_URL || "http://127.0.0.1:11434",
  DATA_DIR,
  MEMORY_FILE: path.join(DATA_DIR, "memory.json"),
  IMPORTANT_MEMORY_FILE: path.join(DATA_DIR, "important_memory.json"),
  SUMMARIES_FILE: path.join(DATA_DIR, "summaries.json"),
  PUBLIC_DIR: path.join(__dirname, "..", "public"),
  MAX_HISTORY: 6,
};
