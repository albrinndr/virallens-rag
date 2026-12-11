import { Router } from 'express';
import multer from 'multer';
import { supabaseAdmin } from '../utils/supabase';
import { PDFParse } from 'pdf-parse';
import { generateEmbedding } from '../utils/embedding';
import { decrypt } from '../utils/crypto';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// Simple chunking function: split into ~1000 character chunks with 200 char overlap
function chunkText(text: string, chunkSize = 1000, overlap = 200): string[] {
  const chunks: string[] = [];
  let i = 0;
  const cleanText = text.replace(/\s+/g, ' ').trim();

  while (i < cleanText.length) {
    chunks.push(cleanText.slice(i, i + chunkSize));
    i += chunkSize - overlap;
  }
  return chunks;
}

// Helper to fetch the user's active provider and API key
async function getActiveProvider(userId: string) {
  const { data, error } = await supabaseAdmin
    .from('user_provider_keys')
    .select('provider, encrypted_key')
    .eq('user_id', userId)
    .eq('is_active', true)
    .single();

  if (error || !data) {
    throw new Error(
      'No active LLM provider configured. Please go to Settings.',
    );
  }

  let apiKey = data.encrypted_key;
  if (apiKey === 'DEFAULT_FREE') {
    apiKey =
      data.provider === 'openrouter'
        ? process.env.OPENROUTER_API_KEY
        : process.env.GEMINI_API_KEY;
  } else {
    apiKey = decrypt(data.encrypted_key);
  }

  if (!apiKey) {
    throw new Error(
      `Missing API key for ${data.provider}. Please check your settings.`,
    );
  }

  return { provider: data.provider, apiKey };
}

// 1. UPLOAD ROUTE
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer '))
      return res.status(401).json({ error: 'Unauthorized' });
    const token = authHeader.split(' ')[1];
    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user)
      return res.status(401).json({ error: 'Unauthorized' });

    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    if (req.file.mimetype !== 'application/pdf')
      return res.status(400).json({ error: 'Only PDF files are supported' });

    // Fetch provider before saving to fail fast
    let providerInfo;
    try {
      providerInfo = await getActiveProvider(user.id);
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }

    // Parse PDF
    const parser = new PDFParse({ data: req.file.buffer });
    let text = '';
    try {
      const pdfData = await parser.getText();
      text = pdfData.text;
    } finally {
      await parser.destroy();
    }

    if (!text || text.trim().length === 0)
      return res.status(400).json({ error: 'Could not extract text from PDF' });

    // Insert Document
    const { data: doc, error: docError } = await supabaseAdmin
      .from('documents')
      .insert({ user_id: user.id, filename: req.file.originalname })
      .select()
      .single();

    if (docError) throw docError;

    try {
      // Chunk and Embed sequentially with a small delay to avoid rate limits
      const chunks = chunkText(text);
      const chunkRecords = [];

      for (let i = 0; i < chunks.length; i++) {
        const content = chunks[i];
        const embedding = await generateEmbedding(
          content,
          providerInfo.provider,
          providerInfo.apiKey,
        );

        chunkRecords.push({
          document_id: doc.id,
          user_id: user.id,
          content,
          chunk_index: i,
          embedding: embedding,
        });

        // Small 200ms delay between chunks to prevent hitting API rate limits
        if (i < chunks.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 200));
        }
      }

      const { error: chunkError } = await supabaseAdmin
        .from('document_chunks')
        .insert(chunkRecords);
      if (chunkError) throw chunkError;

      res.json({
        success: true,
        documentId: doc.id,
        filename: doc.filename,
        chunks: chunks.length,
      });
    } catch (embeddingError) {
      // Rollback: If embedding fails halfway, delete the document to avoid orphaned data
      console.error(
        'Embedding failed, rolling back document creation:',
        embeddingError,
      );
      await supabaseAdmin.from('documents').delete().eq('id', doc.id);
      throw embeddingError;
    }
  } catch (error: any) {
    console.error('Upload error:', error);
    res
      .status(500)
      .json({ error: error.message || 'Failed to process document' });
  }
});

// 2. DELETE ROUTE
router.delete('/:id', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer '))
      return res.status(401).json({ error: 'Unauthorized' });
    const token = authHeader.split(' ')[1];
    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user)
      return res.status(401).json({ error: 'Unauthorized' });

    const { id } = req.params;

    // Delete document (chunks will cascade delete)
    const { error } = await supabaseAdmin
      .from('documents')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    console.error('Delete error:', error);
    res.status(500).json({ error: 'Failed to delete document' });
  }
});

export default router;
