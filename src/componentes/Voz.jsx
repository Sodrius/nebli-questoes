import { useEffect, useRef, useState } from 'react';
import { usar } from '../App.jsx';
import { corrigirTermos, gravarAparelho, modeloBaixado, motorPreferido, ouvirNavegador, preferirMotor, temAparelho } from '../nucleo/ditado.js';

const AVISOS = {
  permissao: 'O microfone está bloqueado. Libere nas permissões deste site e tente de novo.',
  microfone: 'Não encontrei um microfone livre neste aparelho.',
  silencio: 'Não ouvi nada. Chegue mais perto do microfone e tente de novo.',
  aparelho: 'Não consegui transcrever aqui. Use o microfone do teclado do celular ou o ditado do computador.',
  servico: 'O ditado deste navegador não respondeu.',
};

// Ditado: o que a pessoa fala entra no campo de resposta.
export default function Voz({ aoTexto }) {
  const { banco } = usar();
  const [motor, setMotor] = useState(motorPreferido);
  const [fase, setFase] = useState('parado');          // parado | ouvindo | espera
  const [parcial, setParcial] = useState('');
  const [aviso, setAviso] = useState('');
  const [oferta, setOferta] = useState(false);         // oferecer o modo deste aparelho
  const parar = useRef(null);
  const texto = useRef(aoTexto);
  const vivo = useRef(true);
  texto.current = aoTexto;

  useEffect(() => { vivo.current = true; return () => { vivo.current = false; parar.current?.(); }; }, []);
  const se = (f) => (...a) => { if (vivo.current) f(...a); };

  if (!motor) return <span className="discreto">Para ditar, use o microfone do teclado do seu aparelho.</span>;

  async function comecar(qual) {
    setAviso(''); setOferta(false); setParcial('');
    const comum = {
      aoTexto: (t) => texto.current(qual === 'aparelho' ? corrigirTermos(t, banco) : t),
      aoErro: se((tipo) => { setAviso(AVISOS[tipo]); if (tipo === 'servico' && temAparelho) setOferta(true); }),
      aoFim: se(() => { setFase('parado'); setParcial(''); parar.current = null; }),
    };
    setFase('ouvindo');
    if (qual === 'navegador') parar.current = ouvirNavegador({ ...comum, aoParcial: se(setParcial) });
    else {
      const p = await gravarAparelho({ ...comum, aoEstado: se((x) => { setFase('espera'); setParcial(x); }) });
      if (vivo.current) parar.current = p; else p();
    }
  }

  function tocar() {
    if (fase === 'ouvindo') { parar.current?.(); return; }
    if (motor === 'aparelho' && !modeloBaixado()) { setOferta(true); return; }
    comecar(motor);
  }
  function aceitar() { preferirMotor('aparelho'); setMotor('aparelho'); comecar('aparelho'); }

  return (
    <span className="voz">
      <button type="button" className={'bt p ' + (fase === 'ouvindo' ? 'gravando' : 'fantasma')} disabled={fase === 'espera'} onClick={tocar}>
        {fase === 'ouvindo' ? <><span className="ponto-voz" /> Ouvindo. Toque para parar</> : 'Ditar'}
      </button>
      {parcial && <span className="voz-parcial" aria-live="polite">{parcial}</span>}
      {aviso && <span className="voz-erro" role="alert">{aviso}</span>}
      {oferta && fase === 'parado' && (
        <span className="voz-oferta">
          O ditado pode funcionar dentro do seu aparelho, sem enviar a sua voz. Baixa cerca de 80 MB, uma vez só.
          <button type="button" className="bt cheio p" onClick={aceitar}>Baixar e ditar</button>
        </span>
      )}
    </span>
  );
}
