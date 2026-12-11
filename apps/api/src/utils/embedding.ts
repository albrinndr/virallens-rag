export async function generateEmbedding(
  text: string,
  provider: string,
  apiKey: string,
): Promise<number[]> {
  if (provider === 'openrouter') {
    const res = await fetch('https://openrouter.ai/api/v1/embeddings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'openai/text-embedding-3-small',
        input: text,
      }),
    });
    if (!res.ok)
      throw new Error(`OpenRouter embedding failed: ${await res.text()}`);
    const data = await res.json();
    return data.data[0].embedding;
  }

  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: 'text-embedding-3-small', input: text }),
    });
    if (!res.ok)
      throw new Error(`OpenAI embedding failed: ${await res.text()}`);
    const data = await res.json();
    return data.data[0].embedding;
  }

  if (provider === 'gemini') {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/text-embedding-004',
          content: { parts: [{ text }] },
        }),
      },
    );
    if (!res.ok)
      throw new Error(`Gemini embedding failed: ${await res.text()}`);
    const data = await res.json();
    const embedding = data.embedding.values;
    // Pad Gemini's 768 dims to 1536 to match the database
    return [...embedding, ...Array(1536 - embedding.length).fill(0)];
  }

  // Fallback for Anthropic (no embedding model) - use default OpenRouter
  if (provider === 'anthropic') {
    const fallbackKey = process.env.OPENROUTER_API_KEY;
    if (!fallbackKey)
      throw new Error(
        'Anthropic requires an OPENROUTER_API_KEY in .env for embeddings.',
      );

    const res = await fetch('https://openrouter.ai/api/v1/embeddings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${fallbackKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'openai/text-embedding-3-small',
        input: text,
      }),
    });
    if (!res.ok)
      throw new Error(`Fallback embedding failed: ${await res.text()}`);
    const data = await res.json();
    return data.data[0].embedding;
  }

  throw new Error(`Unsupported embedding provider: ${provider}`);
}
