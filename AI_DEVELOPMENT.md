# AI Development Setup & Usage

This document outlines how AI tools were used to build this project, the system prompts/rules enforced during development, and a specific example of an AI hallucination that was caught during the build process.

## 1. AI Setup & System Prompts (The "CLAUDE.md" Rules)

I used AI (specifically Claude) as a pair programmer. To ensure the AI generated production-ready code that matched the specific constraints of this take-home assignment, I established a strict set of rules (equivalent to a `CLAUDE.md` file) before writing any code.

Here are the core rules and prompts used:

### Architectural Constraints

- **No LangChain/LlamaIndex**: "We are building the RAG pipeline from scratch. Do not use LangChain. Use native `fetch` for all LLM provider APIs and native SQL/RPC for pgvector similarity searches."
- **Monorepo Structure**: "Use a pnpm workspace. Frontend in `apps/web`, backend in `apps/api`. Do not mix backend dependencies into the frontend."
- **Docker First**: "All environment variables must be injectable. The final output must run via `docker compose up --build`."

### Security & Privacy Rules

- **BYOK Encryption**: "Users will provide their own OpenAI, OpenRouter, Gemini, or Anthropic keys. All user API keys MUST be encrypted using AES-256-GCM before being written to the database. The KEK lives in the server `.env`."
- **No Secret Leaks**: "Never expose secret keys to the frontend. The `service_role` key must only exist in the Express backend."

### Code Style & Quality

- **Strict TypeScript**: "Strict mode is enabled. Do not use `any`. Define interfaces for all API responses and database rows."
- **Provider Handling**: "Anthropic does not provide embeddings. If a user activates Anthropic, the backend must fall back to the default server OpenRouter key for embeddings."

---

## 2. Where the AI was Wrong (and How I Caught It)

**The Context:**
During Phase 3 (PDF Parsing), I asked the AI to write the logic to extract text from an uploaded PDF buffer in the Express backend.

**The AI's Output:**
The AI generated the following code, which is the standard implementation for `pdf-parse` version 1.x:

```typescript
import pdf from 'pdf-parse';

const pdfData = await pdf(req.file.buffer);
const text = pdfData.text;
```
