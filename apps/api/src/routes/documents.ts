import { Router } from 'express';
import multer from 'multer';
import { supabaseAdmin } from '../utils/supabase';
import { PDFParse } from 'pdf-parse';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// Simple chunking function: split into ~1000 character chunks with 200 char overlap
function chunkText(text: string, chunkSize = 1000, overlap = 200): string[] {
  const chunks: string[] = [];
  let i = 0;

  // Normalize whitespace
  const cleanText = text.replace(/\s+/g, ' ').trim();

  while (i < cleanText.length) {
    chunks.push(cleanText.slice(i, i + chunkSize));
    i += chunkSize - overlap;
  }
  return chunks;
}

router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    // 1. Verify user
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
    if (req.file.mimetype !== 'application/pdf') {
      return res.status(400).json({ error: 'Only PDF files are supported' });
    }

    // 2. Parse PDF using v2 API
    const parser = new PDFParse({ data: req.file.buffer });
    let text = '';
    try {
      const pdfData = await parser.getText();
      text = pdfData.text;
    } finally {
      await parser.destroy();
    }

    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: 'Could not extract text from PDF' });
    }

    // 3. Insert Document Record
    const { data: doc, error: docError } = await supabaseAdmin
      .from('documents')
      .insert({ user_id: user.id, filename: req.file.originalname })
      .select()
      .single();

    if (docError) throw docError;

    // 4. Chunk and Insert Chunks
    const chunks = chunkText(text);
    const chunkRecords = chunks.map((content, index) => ({
      document_id: doc.id,
      user_id: user.id,
      content,
      chunk_index: index,
    }));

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
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to process document' });
  }
});

// DELETE: Remove a document and its chunks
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

    // RLS in Supabase will ensure the user can only delete their own doc if we were using the user client.
    // But since we use service_role, we MUST manually check the user_id.
    const { error } = await supabaseAdmin
      .from('documents')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id); // Security check

    if (error) throw error;

    // Note: document_chunks will be deleted automatically because we set "on delete cascade" in the DB schema.

    res.json({ success: true });
  } catch (error) {
    console.error('Delete error:', error);
    res.status(500).json({ error: 'Failed to delete document' });
  }
});

// POST: Replace an existing document (Delete old, upload new)
router.post('/:id/replace', upload.single('file'), async (req, res) => {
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

    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    if (req.file.mimetype !== 'application/pdf')
      return res.status(400).json({ error: 'Only PDF files are supported' });

    // 1. Verify the document belongs to the user
    const { data: existingDoc, error: fetchError } = await supabaseAdmin
      .from('documents')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !existingDoc)
      return res.status(404).json({ error: 'Document not found' });

    // 2. Delete old chunks (we keep the document ID so chat history could theoretically link to it)
    await supabaseAdmin.from('document_chunks').delete().eq('document_id', id);

    // 3. Parse new PDF
    const parser = new PDFParse({ data: req.file.buffer });
    let text = '';
    try {
      const pdfData = await parser.getText();
      text = pdfData.text;
    } finally {
      await parser.destroy();
    }

    if (!text || text.trim().length === 0)
      return res
        .status(400)
        .json({ error: 'Could not extract text from new PDF' });

    // 4. Update document record with new filename (optional, you could keep the old name)
    await supabaseAdmin
      .from('documents')
      .update({ filename: req.file.originalname })
      .eq('id', id);

    // 5. Insert new chunks
    const chunks = chunkText(text);
    const chunkRecords = chunks.map((content, index) => ({
      document_id: id,
      user_id: user.id,
      content,
      chunk_index: index,
    }));

    const { error: chunkError } = await supabaseAdmin
      .from('document_chunks')
      .insert(chunkRecords);
    if (chunkError) throw chunkError;

    res.json({ success: true, documentId: id, chunks: chunks.length });
  } catch (error) {
    console.error('Replace error:', error);
    res.status(500).json({ error: 'Failed to replace document' });
  }
});

export default router;
