export async function generateEmbedding(
  text: string,
  provider: string,
  apiKey: string,
): Promise<number[]> {
  if (provider === 'openrouter') {
    // OpenRouter's free embedding model
    const res = await fetch('https://openrouter.ai/api/v1/embeddings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'openai/text-embedding-3-small', // 2048 dims, but we'll pad/truncate to 1536
        input: text,
      }),
    });

    if (!res.ok) {
      const error = await res.text();
      throw new Error(`OpenRouter embedding failed: ${error}`);
    }
    const data = await res.json();
    // Note: Depending on the exact OpenRouter model, the dimensions might vary.
    // We truncate to 1536 to match our database column.
    return data.data[0].embedding.slice(0, 1536);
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

    if (!res.ok) {
      const error = await res.text();
      throw new Error(`Gemini embedding failed: ${error}`);
    }
    const data = await res.json();
    // Gemini outputs 768 dims. We pad with zeros to reach 1536.
    const embedding = data.embedding.values;
    return [...embedding, ...Array(1536 - embedding.length).fill(0)];
  }

  throw new Error(`Unsupported embedding provider: ${provider}`);
}
