# Architecture

## Project Structure

```
jarvis-ollama/
├── index.html              # Web UI with gradient design
├── server.js              # HTTP server & main API
├── jarvis-ollama.js       # CLI interface
├── jarvis-voice.js        # Voice module (TTS)
├── test-voice.js          # Voice functionality tests
├── package.json           # Dependencies
├── .env.example           # Configuration template
├── .editorconfig          # Code style consistency
├── README.md              # Getting started guide
├── CONTRIBUTING.md        # Contribution guidelines
└── CODE_OF_CONDUCT.md     # Community standards
```

## Components

### Frontend (`index.html`)
- Modern gradient UI with glassmorphism design
- Real-time chat interface
- Uses the `/ask` API endpoint
- Client-side message handling

### Backend (`server.js`)
- HTTP server on port 3000
- Routes:
  - `GET /` - Serves UI
  - `POST /ask` - Chat endpoint
- Features:
  - Conversation history management
  - Memory persistence to JSON
  - Streaming responses from Ollama
  - Error handling

### CLI (`jarvis-ollama.js`)
- Interactive command-line interface
- Connection checks for Ollama
- Supports environment variables
- Voice output (optional)

### Voice Module (`jarvis-voice.js`)
- Text-to-speech via system `say` command
- Platform support: macOS (built-in), Linux (espeak), Windows (TTS API)

## Data Flow

```
User Input
    ↓
UI/CLI
    ↓
server.js / jarvis-ollama.js
    ↓
Ollama API (http://localhost:11434)
    ↓
Language Model (neural-chat, mistral, etc)
    ↓
Response → Chat History (memory.json)
    ↓
Output to User (+ optional voice)
```

## Configuration

All settings via environment variables in `.env`:

```env
OLLAMA_URL=http://localhost:11434
JARVIS_MODEL=neural-chat
CONVERSATION_MEMORY_LIMIT=20
RESPONSE_TIMEOUT=60000
```

## External Dependencies

- **Ollama** - LLM inference engine (required)
- **Node.js** - Runtime (v14+)
- **say** - Text-to-speech (npm package)
- **mic** - Microphone input (npm package, optional)

## Development Notes

### Adding Models
Edit `JARVIS_MODEL` in `.env` to use different Ollama models:
```bash
ollama pull mistral
export JARVIS_MODEL=mistral
```

### Modifying Personality
Update `systemPrompt` in `jarvis-ollama.js` to change JARVIS behavior.

### Performance Tuning
- Adjust `CONVERSATION_MEMORY_LIMIT` to control context
- Use lighter models for faster responses
- Check GPU usage with `ollama` dashboard

## Known Limitations

- Requires local Ollama installation
- Performance depends on system hardware
- Model size affects response time
- Voice features require system dependencies
