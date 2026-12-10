import { Router } from 'express';
import { supabaseAdmin } from '../utils/supabase';
import { generateEmbedding } from '../utils/embedding';
import { decrypt } from '../utils/crypto';

const router = Router();

async function getActiveProvider(userId: string) {
  const { data, error } = await supabaseAdmin
    .from('user_provider_keys')
    .select('provider, encrypted_key')
    .eq('user_id', userId)
    .eq('is_active', true)
    .single();

  if (error || !data) throw new Error('No active provider configured.');

  let apiKey = data.encrypted_key;
  if (apiKey === 'DEFAULT_FREE') {
    apiKey =
      data.provider === 'openrouter'
        ? process.env.OPENROUTER_API_KEY
        : process.env.GEMINI_API_KEY;
  } else {
    apiKey = decrypt(data.encrypted_key);
  }
  return { provider: data.provider, apiKey };
}

// Simple chat completion helper
async function generateChatResponse(
  prompt: string,
  provider: string,
  apiKey: string,
): Promise<string> {
  if (provider === 'openrouter') {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'openai/gpt-4o-mini', // Or "meta-llama/llama-3-8b-instruct:free"
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) throw new Error('Chat generation failed');
    const data = await res.json();
    return data.choices[0].message.content;
  }

  if (provider === 'gemini') {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      },
    );
    if (!res.ok) throw new Error('Chat generation failed');
    const data = await res.json();
    return data.candidates[0].content.parts[0].text;
  }

  throw new Error('Unsupported provider');
}

router.post('/', async (req, res) => {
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

    const { question } = req.body;
    if (!question)
      return res.status(400).json({ error: 'Question is required' });

    const { provider, apiKey } = await getActiveProvider(user.id);

    // 1. Embed the question
    const queryEmbedding = await generateEmbedding(question, provider, apiKey);

    // 2. Search for relevant chunks via Supabase RPC (we'll create this function next)
    const { data: matchedChunks, error: matchError } = await supabaseAdmin.rpc(
      'match_document_chunks',
      {
        query_embedding: queryEmbedding,
        match_threshold: 0.5,
        match_count: 5,
        p_user_id: user.id,
      },
    );

    if (matchError) throw matchError;

    if (!matchedChunks || matchedChunks.length === 0) {
      return res.json({
        answer:
          "I couldn't find any relevant information in your document to answer this question.",
        sources: [],
      });
    }

    // 3. Build prompt with context
    const contextText = matchedChunks
      .map((c: any, i: number) => `[Source ${i + 1}] ${c.content}`)
      .join('\n\n');

    const prompt = `You are a helpful assistant. Answer the user's question based ONLY on the following context. If the answer is not in the context, say "I don't know based on the provided document." Always cite your sources using [Source X].

Context:
${contextText}

Question: ${question}`;

    // 4. Generate answer
    const answer = await generateChatResponse(prompt, provider, apiKey);

    // 5. Return answer + sources
    const sources = matchedChunks.map((c: any) => ({
      content: c.content,
      chunk_index: c.chunk_index,
    }));

    res.json({ answer, sources });
  } catch (error: any) {
    console.error('Chat error:', error);
    res.status(500).json({ error: error.message || 'Chat failed' });
  }
});

export default router;
