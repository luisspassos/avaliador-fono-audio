export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "OPENAI_API_KEY não configurada no servidor." });
  }

  try {
    const { audioBase64, format = "wav", model = "gpt-4o-audio-preview" } = req.body || {};

    if (!audioBase64) {
      return res.status(400).json({ error: "Áudio não enviado." });
    }

    const allowedModels = ["gpt-4o-audio-preview", "gpt-4o-mini-audio-preview"];
    const selectedModel = allowedModels.includes(model) ? model : "gpt-4o-audio-preview";
    const audioFormat = format === "mp3" ? "mp3" : "wav";

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: selectedModel,
        modalities: ["text"],
        messages: [
          {
            role: "system",
            content:
              "Você é um especialista em fonoaudiologia analisando áudios curtos. " +
              "Classifique o som principal do áudio em EXATAMENTE uma das 4 categorias:\n" +
              '- "sopro": som contínuo de ar soprado pela boca (ex: soprar vela, vento suave).\n' +
              '- "beijo": som curto de estalo labial/sucção de beijo.\n' +
              '- "estalo": som seco e percussivo de estalo de língua ou lábios.\n' +
              '- "nenhum dos tres": qualquer outro som (fala, música, silêncio, ruído aleatório, etc.).\n\n' +
              "Responda EXCLUSIVAMENTE em JSON válido (sem markdown) com as chaves:\n" +
              '{"classificacao": "sopro" | "beijo" | "estalo" | "nenhum dos tres", "confianca": "alta" | "media" | "baixa", "explicacao": "breve explicação em português"}'
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Analise este áudio e diga se é um sopro, beijo, estalo ou nenhum dos três."
              },
              {
                type: "input_audio",
                input_audio: {
                  data: audioBase64,
                  format: audioFormat
                }
              }
            ]
          }
        ]
      })
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || `Erro HTTP ${response.status}`
      });
    }

    const rawContent = data?.choices?.[0]?.message?.content;
    if (!rawContent) {
      return res.status(500).json({ error: "A API não retornou conteúdo." });
    }

    const cleaned = rawContent.replace(/```json\s*/gi, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(cleaned);

    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message || "Erro interno ao analisar áudio." });
  }
}
