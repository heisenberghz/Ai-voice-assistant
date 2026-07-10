# JARVIS V3 — Implementation Checklist

> Track progress by marking items as `[x]` when completed.

---

## Phase 1 — Code Restructuring
- [x] Create `modules/` folder
- [x] Extract Ollama logic → `modules/ollama.js` (callOllama, buildSystemPrompt)
- [x] Extract session/memory logic → `modules/memory.js` (getSession, saveSession, persistMemory)
- [x] Slim `server.js` to thin HTTP router that imports modules
- [x] Add `GET /api/status` endpoint (server health + model name)
- [x] Create `public/` folder with `css/` and `js/` subfolders
- [x] Extract CSS from index.html → `public/css/styles.css`
- [x] Extract JS from index.html → `public/js/app.js`
- [x] Add static file serving to `server.js` for `public/`
- [x] Create `data/` folder, move `memory.json` and `important_memory.json` into it
- [x] Update all file paths in code

## Phase 2 — Date/Time Awareness + Greetings
- [x] Inject current date/time/day into system prompt via `buildSystemPrompt()`
- [x] Add time-based greeting on page load (morning/afternoon/evening/late night)
- [x] Speak the greeting via TTS on first load

## Phase 3 — Long-Term Memory
- [x] Add system prompt instruction for `[REMEMBER: key | value]` tag
- [x] Implement `saveFact()` and `getFacts()` in `modules/memory.js`
- [x] Parse and strip `[REMEMBER]` tags from AI response before sending to client
- [x] Load saved facts into system prompt on every request
- [x] Auto-summarize idle sessions (10min timeout) → `data/summaries.json`
- [x] Load last 5 summaries into system prompt
- [x] Test tag reliability with gemma3:1b — switch model if needed

## Phase 4 — Full UI Redesign
- [x] Design new HTML structure (header, split layout, chat area, sidebar)
- [x] Build particle/grid background animation → `public/js/particles.js`
- [x] Style chat area with glassmorphism (frosted glass, blur, border glow)
- [x] Style sidebar (status, reminders, notes, quick actions sections)
- [x] Add text input bar with mic button and send button
- [x] Add toast notification system → `public/js/toast.js`
- [x] Add status indicator states (Idle/Listening/Thinking/Speaking/Acting)
- [x] Add confirmation modal for PC commands (Allow/Deny)
- [x] Make layout responsive (collapse sidebar on mobile)
- [x] Apply Iron Man HUD typography (Orbitron, Space Mono, Inter)

## Phase 5 — PC Controls
- [ ] Add system prompt instruction for `[ACTION: type | target]` tag
- [ ] Create `modules/commands.js` — parseActionTag, isWhitelisted, executeAction
- [ ] Create `data/command-whitelist.json` with default safe commands
- [ ] Map action types to safe PowerShell commands (never pass raw AI text to shell)
- [ ] Add `POST /api/confirm-action` endpoint for accept/deny
- [ ] Show toast notification after command execution
- [ ] Show confirmation modal for non-whitelisted commands

## Phase 6 — Web Search (DuckDuckGo)
- [ ] Add system prompt instruction for `[SEARCH: query]` tag
- [ ] Create `modules/search.js` — searchDDG, parseSearchTag
- [ ] Call DuckDuckGo API (`api.duckduckgo.com/?q=...&format=json`)
- [ ] Re-prompt Ollama with search results for final answer
- [ ] Show "Searching..." status in UI while fetching

## Phase 7 — Reminders & Timers
- [ ] Add system prompt instruction for `[REMINDER: duration | message]` tag
- [ ] Create `modules/reminders.js` — setReminder, listReminders, cancelReminder
- [ ] Add `GET /api/events` SSE endpoint for server-to-browser push
- [ ] Connect browser to SSE on page load
- [ ] Fire toast + TTS when reminder triggers
- [ ] Show active reminders in sidebar

## Phase 8 — Quick Notes
- [ ] Add system prompt instruction for `[NOTE: text]` tag
- [ ] Create `modules/notes.js` — saveNote, getNotes, deleteNote
- [ ] Create `data/notes.json`
- [ ] Support "read my notes" and "delete note X" via AI
- [ ] Show notes list in sidebar

## Phase 9 — System Info
- [ ] Add system prompt instruction for `[SYSINFO: type]` tag
- [ ] Create `modules/systeminfo.js` — getCPU, getRAM, getDisk, getBattery, getAll
- [ ] Use Node `os` module for CPU/RAM/uptime
- [ ] Use PowerShell for disk space and battery info
- [ ] Feed results back to Ollama for natural language response

## Phase 10 — Multi-Model Switching
- [ ] Create `modules/models.js` — listModels, setModel
- [ ] Add `GET /api/models` endpoint (fetches from Ollama /api/tags)
- [ ] Add `POST /api/model` endpoint (switches active model in memory)
- [ ] Add model selector dropdown in UI header
- [ ] Update model display when switched

---

> **Note:** Phases are ordered by dependency. Complete them top-to-bottom for best results.
