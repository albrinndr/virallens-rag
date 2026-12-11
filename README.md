# Chat With Your Documents

A document Q&A application that lets users upload their own PDFs and ask questions about their contents using retrieval-augmented generation (RAG).

## Features

- User authentication
- Upload and manage PDF documents
- Extract and split document content into chunks
- Generate embeddings and store them in PostgreSQL using pgvector
- Ask questions and retrieve relevant document content
- Generate answers with references to the source documents

## Tech Stack

- **Frontend:** Next.js, React, TypeScript, Tailwind CSS
- **Backend:** Express.js, TypeScript
- **Database:** Supabase PostgreSQL with pgvector
- **AI:** LLM and embedding APIs
- **PDF Processing:** pdf-parse
- **Deployment:** Docker

## Getting Started

### Prerequisites

- Node.js
- pnpm
- Docker
- Supabase project and required AI provider credentials

### Setup

1. Clone the repository:

   ```bash
   git clone https://github.com/albrinndr/virallens-rag.git
   cd virallens-rag
   ```

2. Install dependencies:

   ```bash
   pnpm install
   ```

3. Configure the environment variables in the frontend and backend environment files.

4. Start the application:

   ```bash
   docker compose up --build
   ```

5. Open the frontend at the local URL shown in the terminal.

See the environment example files for the required configuration.

## How It Works

1. A user uploads a PDF.
2. The backend extracts its text and splits it into smaller chunks.
3. Embeddings are generated and stored in PostgreSQL using pgvector.
4. When a user asks a question, the system retrieves the most relevant chunks.
5. The retrieved content is passed to the language model to generate an answer.
6. Relevant source references are returned alongside the answer.

## Key Decisions and Trade-offs

- **Custom RAG pipeline:** Built the retrieval flow instead of using a ready-made document-chat product, keeping control over ingestion and retrieval.
- **PostgreSQL with pgvector:** Keeps document data and vector search in the same database.
- **Provider flexibility:** AI providers can be configured without tying the application to a single model provider.
- **Chunk-based retrieval:** Makes searching long documents more manageable, but complex tables and layouts can lose context during text extraction.

## Not Built Yet

- OCR for scanned PDFs.
- Conversational memory across chats.
- Streaming responses.

These were left out to keep the first version focused on the core document upload and question-answering workflow.

## Risks and Limitations

- Retrieval may miss relevant information if documents are split poorly.
- Language models can generate incorrect answers, even with retrieved context.
- AI provider availability, rate limits and costs can affect the experience.

The application should be treated as an assistant for finding information, not as a replacement for checking important source documents.

## AI-Assisted Development

AI tools were used during development for implementation support, debugging and reviewing approaches. The application architecture and final implementation decisions were made and reviewed as part of the development process.

One issue caught during development: AI-generated code used the older `pdf-parse` API, while the project used version 2.4.5. This caused an implementation error. I checked the installed package API and corrected the implementation to use the `PDFParse` class.

## Future Improvements

- Better extraction and retrieval for table-heavy PDFs.
- More robust document versioning and deletion.
- Improved retrieval evaluation and answer reliability.
- Support for additional document formats.
