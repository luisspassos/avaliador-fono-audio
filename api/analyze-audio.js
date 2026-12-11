export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY não configurada no servidor." });
  }

  try {
    const { audioBase64, format = "wav", model = "gemini-4-hydrogen" } = req.body || {};

    if (!audioBase64) {
      return res.status(400).json({ error: "Áudio não enviado." });
    }

    const allowedModels = ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.5-flash-lite"];
    const selectedModel = allowedModels.includes(model) ? model : "gemini-4-hydrogen";
    const mimeType = format === "mp3" ? "audio/mp3" : "audio/wav";

    const prompt =
      "Você é um especialista em fonoaudiologia analisando áudios curtos. " +
      "Analise este áudio e classifique o som principal em EXATAMENTE uma das 4 categorias:\n" +
      '- "sopro": som contínuo de ar soprado pela boca (ex: soprar vela, vento suave).\n' +
      '- "beijo": som curto de estalo labial/sucção de beijo.\n' +
      '- "estalo": som seco e percussivo de estalo de língua ou lábios.\n' +
      '- "nenhum dos tres": qualquer outro som (fala, música, silêncio, ruído aleatório, etc.).\n\n' +
      "Responda EXCLUSIVAMENTE em JSON válido (sem markdown) com as chaves:\n" +
      '{"classificacao": "sopro" | "beijo" | "estalo" | "nenhum dos tres", "confianca": "alta" | "media" | "baixa", "explicacao": "breve explicação em português"}';

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: audioBase64
                }
              }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: "application/json",
          thinkingConfig: {
            thinkingBudget: 24576
          }
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || `Erro HTTP ${response.status}`
      });
    }

    const rawContent = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawContent) {
      return res.status(500).json({ error: "A API do Gemini não retornou conteúdo." });
    }

    const cleaned = rawContent.replace(/```json\s*/gi, "").replace(/```/g, "").trim();
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      const sanitized = cleaned.replace(/\\u(?![0-9a-fA-F]{4})/g, "\\\\u");
      parsed = JSON.parse(sanitized);
    }

    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message || "Erro interno ao analisar áudio." });
  }
}
