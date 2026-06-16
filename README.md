# JARVIS - AI Assistant with Ollama

A sophisticated, locally-run AI assistant inspired by Tony Stark's JARVIS, powered by [Ollama](https://ollama.ai). Everything runs on your computer—no cloud required, no API keys needed.

## Features

✨ **Local AI** - Run powerful language models entirely on your machine  
🎤 **Voice Integration** - Text-to-speech and speech-to-text support  
💾 **Memory System** - Maintains chat history and important information  
🌐 **Web Interface** - Clean, modern UI via `index.html`  
⚡ **Fast & Lightweight** - Minimal dependencies, efficient operations  
🎭 **Personality** - JARVIS character with witty, helpful responses  

## Quickstart

### Prerequisites
- **Ollama** ([download/install](https://ollama.ai))
- **Node.js 14+** ([download](https://nodejs.org))
- **Browser** (for the web UI)

### Install & run

1) Install dependencies
```bash
npm install
```

2) Start Ollama
```bash
ollama serve
```

3) Pull a model (example)
```bash
ollama pull neural-chat
```

4) Run JARVIS

**Web UI**
```bash
node server.js
# Open http://localhost:3000
```

**CLI**
```bash
node jarvis-ollama.js
```

## Configuration

JARVIS uses environment variables (create a `.env.ollama` file in the project root):

```bash
OLLAMA_URL=http://localhost:11434
JARVIS_MODEL=neural-chat
```

You can browse available models here: https://ollama.ai/library


## Project Structure

```
├── server.js           # Express-like server with web interface
├── jarvis-ollama.js    # CLI interface
├── jarvis-voice.js     # Voice I/O functionality
├── index.html          # Web UI
├── memory.json         # Chat history (auto-generated)
├── important_memory.json # Key information (auto-generated)
└── package.json        # Dependencies
```

## Development

### File Descriptions

- **server.js** - HTTP server handling requests, memory management
- **jarvis-ollama.js** - Interactive CLI for terminal-based chat
- **jarvis-voice.js** - Voice synthesis and recognition
- **test-voice.js** - Testing voice features

### Add More Models

Edit environment variables to use different Ollama models:
```bash
export JARVIS_MODEL=mistral
node jarvis-ollama.js
```

### Extend Functionality

Modify `systemPrompt` in `jarvis-ollama.js` to change JARVIS's personality and behavior.

## Memory System

JARVIS automatically saves conversations:
- `memory.json` - Full chat history
- `important_memory.json` - Key facts and preferences

These files persist between sessions. Delete them to start fresh.

## Troubleshooting

**"Cannot connect to Ollama"**
- Ensure Ollama is running: `ollama serve`
- Check OLLAMA_URL is correct in `.env.ollama`

**"Model not found"**
- Pull the model: `ollama pull neural-chat`

**Voice not working**
- On macOS: Install `say` via Homebrew
- On Linux: Install `espeak` or similar TTS
- On Windows: Built-in speech should work

## License

MIT License - feel free to use and modify

## Resources

- [Ollama Documentation](https://github.com/jmorganca/ollama)
- [Supported Models](https://ollama.ai/library)
- [Node.js Documentation](https://nodejs.org/docs)

---


