// Roda fora da página para não travar a escrita. O modelo (Whisper base, multilíngue)
// é baixado uma vez e fica guardado pelo navegador.
import { pipeline } from '@huggingface/transformers';

let pronto = null;

function carregar() {
  const arquivos = new Map();
  const progresso = (p) => {
    if (p.status !== 'progress' || !p.total) return;
    arquivos.set(p.file, [p.loaded, p.total]);
    const [feito, total] = [...arquivos.values()].reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
    postMessage({ tipo: 'baixando', porcento: Math.floor((feito / total) * 100) });
  };
  return pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', { dtype: 'q8', device: 'wasm', progress_callback: progresso });
}

onmessage = async ({ data: { id, audio } }) => {
  try {
    pronto ||= carregar();
    const modelo = await pronto;
    const r = await modelo(audio, { language: 'portuguese', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 });
    postMessage({ id, tipo: 'texto', texto: r.text });
  } catch (e) {
    pronto = null;
    postMessage({ id, tipo: 'erro', motivo: String(e?.message || e) });
  }
};
