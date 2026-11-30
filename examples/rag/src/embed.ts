/**
 * Servizio di embedding (todo.md, 7.3): un'interfaccia comune, così l'istanza
 * può usare un modello locale o un fornitore esterno cambiando solo la
 * configurazione. Qui il modello locale, eseguito in processo con
 * transformers.js (ONNX, CPU): nessuna domanda esce dalla macchina.
 */
import { pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';

export interface Embedder {
  /** Nome registrato accanto a ogni vettore: cambiare modello non mescola gli spazi. */
  model: string;
  dims: number;
  passages(texts: string[]): Promise<number[][]>;
  query(text: string): Promise<number[]>;
}

/**
 * Modelli E5 multilingue: si aspettano i prefissi "query: " e "passage: ".
 * Leggono al massimo 512 token: il percorso dei titoli è in testa al
 * frammento, quindi resta sempre dentro.
 */
const MODELS: Record<string, { dims: number; prefix: boolean }> = {
  'Xenova/multilingual-e5-small': { dims: 384, prefix: true },
  'Xenova/multilingual-e5-base': { dims: 768, prefix: true },
};

export const DEFAULT_MODEL = process.env.RAG_MODEL ?? 'Xenova/multilingual-e5-small';

export async function localEmbedder(model = DEFAULT_MODEL): Promise<Embedder> {
  const spec = MODELS[model];
  if (!spec) throw new Error(`Modello non previsto: ${model} (disponibili: ${Object.keys(MODELS).join(', ')})`);
  const fe: FeatureExtractionPipeline = await pipeline('feature-extraction', model, { dtype: 'q8' });
  const run = async (texts: string[]) => (await fe(texts, { pooling: 'mean', normalize: true })).tolist() as number[][];
  return {
    model,
    dims: spec.dims,
    async passages(texts) {
      const out: number[][] = [];
      for (let i = 0; i < texts.length; i += 16) out.push(...(await run(texts.slice(i, i + 16).map((t) => (spec.prefix ? `passage: ${t}` : t)))));
      return out;
    },
    async query(text) {
      return (await run([spec.prefix ? `query: ${text}` : text]))[0];
    },
  };
}
