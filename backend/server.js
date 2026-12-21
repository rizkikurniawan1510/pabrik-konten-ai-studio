
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image';

app.use(cors({
  origin: process.env.ALLOWED_ORIGIN
    ? process.env.ALLOWED_ORIGIN.split(',').map(x => x.trim())
    : true
}));

app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'Pabrik Konten AI Studio image backend',
    imageModel: MODEL
  });
});

app.post('/api/generate-image', async (req, res) => {
  try {
    const key = process.env.GEMINI_API_KEY;

    if (!key) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY belum dipasang pada server.'
      });
    }

    const prompt = String(req.body?.prompt || '').trim();

    if (!prompt || prompt.length > 8000) {
      return res.status(400).json({
        error: 'Prompt kosong atau terlalu panjang.'
      });
    }

    const endpoint =
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent?key=${encodeURIComponent(key)}`;

    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [{
            text: `${prompt}\nImage aspect ratio: 9:16.`
          }]
        }],
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE'],
          imageConfig: { aspectRatio: '9:16' }
        }
      })
    });

    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      return res.status(502).json({
        error: data?.error?.message || 'Gemini API gagal.'
      });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find(
      p => p.inlineData?.data || p.inline_data?.data
    );

    const inline = imagePart?.inlineData || imagePart?.inline_data;

    if (!inline?.data) {
      return res.status(502).json({
        error: 'Gambar tidak diterima dari Gemini.'
      });
    }

    const mime = inline.mimeType || inline.mime_type || 'image/png';

    return res.json({
      image: `data:${mime};base64,${inline.data}`,
      mimeType: mime,
      model: MODEL
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({
      error: 'Kesalahan pada server pembuat gambar.'
    });
  }
});

app.listen(PORT, () => {
  console.log(`AI backend berjalan pada port ${PORT}`);
});
