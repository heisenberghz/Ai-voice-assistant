# Contributing to JARVIS

We'd love your contributions! Whether it's bug fixes, new features, or documentation improvements, all help is welcome.

## Getting Started

1. **Fork** the repository
2. **Clone** your fork: `git clone https://github.com/yourusername/jarvis-ollama.git`
3. **Install** dependencies: `npm install`
4. **Create a branch**: `git checkout -b feature/your-feature`

## Development Setup

```bash
# Install dependencies
npm install

# Start Ollama (in separate terminal)
ollama serve

# Download a model
ollama pull neural-chat

# Test your changes
node server.js          # Web interface
node jarvis-ollama.js   # CLI
```

## Making Changes

- Keep code clean and well-commented
- Test your changes before submitting
- Update documentation if needed
- Follow existing code style

## Submitting Changes

1. **Push** to your fork
2. **Create a Pull Request** with a clear description
3. **Reference any related issues**

## Reporting Issues

Found a bug? Please open an issue with:
- Description of the problem
- Steps to reproduce
- Expected vs actual behavior
- Your environment (OS, Node version, Ollama version)

## Feature Requests

Have an idea? Open an issue with the `enhancement` label describing:
- What you want to add
- Why it would be useful
- Any implementation ideas

## Questions?

Feel free to ask questions in the issues or discussions section.

Thanks for contributing! 🚀
