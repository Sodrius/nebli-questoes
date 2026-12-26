import { porMateria, provasPorMateria, corNota, nomeCurto } from '../dados.js';

const Barra = ({ rotulo, media }) => (
  <div className="materia-barra">
    {rotulo && <span className="discreto">{rotulo}</span>}
    <span className="barra"><span className={media == null ? '' : corNota(media)} style={{ width: `${media || 0}%` }} /></span>
    <span className="materia-nota">{media == null ? '—' : `${media}%`}</span>
  </div>
);

export default function PorMateria({ banco, prog, provas }) {
  const antigas = new Map((provas ? provasPorMateria(provas, prog) : []).map((x) => [x.nome, x]));
  const comProvas = [...antigas.values()].some((x) => x.media != null);
  return (
    <div className="materias">
      {porMateria(banco, prog).map((d) => (
        <div key={d.nome} className="materia-linha dupla">
          <span className="materia-nome">{nomeCurto(d.nome)}</span>
          <div>
            <Barra rotulo={comProvas ? 'aulas' : ''} media={d.media} />
            {comProvas && <Barra rotulo="provas" media={antigas.get(d.nome)?.media ?? null} />}
          </div>
        </div>
      ))}
    </div>
  );
}
