import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { supabaseAdmin } from './utils/supabase';
import { encrypt, decrypt } from './utils/crypto';
import documentRoutes from './routes/documents';
import chatRoutes from './routes/chat';
import 'pdf-parse/worker';

dotenv.config();

const app = express();

// Allow both local dev and deployed frontend
const allowedOrigins = [
  'http://localhost:3000',
  process.env.FRONTEND_URL, // e.g., https://virallens-web.vercel.app
].filter(Boolean) as string[];

app.use(
  cors({
    origin: allowedOrigins,
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true,
  }),
);

app.use(express.json());
app.use('/api/documents', documentRoutes);
app.use('/api/chat', chatRoutes);

// Helper to verify Supabase JWT
async function getUserFromToken(authHeader?: string) {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.split(' ')[1];
  const {
    data: { user },
    error,
  } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return null;
  return user;
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// GET: Fetch all configured keys for the user
app.get('/api/keys', async (req, res) => {
  try {
    const user = await getUserFromToken(req.headers.authorization);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const { data, error } = await supabaseAdmin
      .from('user_provider_keys')
      .select('provider, encrypted_key, is_active')
      .eq('user_id', user.id);

    if (error) throw error;

    const configs = data.map(row => ({
      provider: row.provider,
      isActive: row.is_active,
      isCustomKey: row.encrypted_key !== 'DEFAULT_FREE',
    }));

    res.json({ configs });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch configs' });
  }
});

// POST: Test connection without saving
app.post('/api/keys/test', async (req, res) => {
  try {
    const user = await getUserFromToken(req.headers.authorization);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const { provider, apiKey } = req.body;

    let keyToTest = apiKey;
    if (!keyToTest) {
      if (provider === 'openrouter') keyToTest = process.env.OPENROUTER_API_KEY;
      if (provider === 'gemini') keyToTest = process.env.GEMINI_API_KEY;
    }
    if (!keyToTest)
      return res.status(400).json({ error: 'No API key available to test' });

    let testRes;
    if (provider === 'openrouter') {
      testRes = await fetch('https://openrouter.ai/api/v1/auth/key', {
        headers: { Authorization: `Bearer ${keyToTest}` },
      });
    } else if (provider === 'openai') {
      testRes = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${keyToTest}` },
      });
    } else if (provider === 'anthropic') {
      testRes = await fetch('https://api.anthropic.com/v1/models', {
        headers: { 'x-api-key': keyToTest, 'anthropic-version': '2023-06-01' },
      });
    } else if (provider === 'gemini') {
      testRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${keyToTest}`,
      );
    } else {
      return res.status(400).json({ error: 'Unknown provider' });
    }

    if (!testRes.ok)
      return res
        .status(400)
        .json({ error: 'Invalid API key or provider error.' });
    res.json({ success: true, message: 'Key is valid' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to test connection' });
  }
});

// POST: Save a new key or update existing (and activate it)
app.post('/api/keys', async (req, res) => {
  try {
    const user = await getUserFromToken(req.headers.authorization);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const { provider, apiKey } = req.body;

    // 1. Deactivate all current keys for this user
    await supabaseAdmin
      .from('user_provider_keys')
      .update({ is_active: false })
      .eq('user_id', user.id);

    // 2. Upsert the new key and set it as active
    const encryptedKey = apiKey ? encrypt(apiKey) : 'DEFAULT_FREE';
    const { error: dbError } = await supabaseAdmin
      .from('user_provider_keys')
      .upsert(
        {
          user_id: user.id,
          provider,
          encrypted_key: encryptedKey,
          is_active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,provider' },
      );

    if (dbError) throw dbError;
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST: Activate an existing key
app.post('/api/keys/:provider/activate', async (req, res) => {
  try {
    const user = await getUserFromToken(req.headers.authorization);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const { provider } = req.params;
    await supabaseAdmin
      .from('user_provider_keys')
      .update({ is_active: false })
      .eq('user_id', user.id);
    const { error } = await supabaseAdmin
      .from('user_provider_keys')
      .update({ is_active: true })
      .eq('user_id', user.id)
      .eq('provider', provider);

    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to activate provider' });
  }
});

// Only listen if not running on Vercel (local dev)
if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => {
    console.log(`API running on http://localhost:${PORT}`);
  });
}

// Export for Vercel Serverless
export default app;
