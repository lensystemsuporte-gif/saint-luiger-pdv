/**
 * Fundo do painel de entrada: foto do produto com uma camada azul da marca por cima
 * (deixa o texto legível). Para trocar a foto, substitua ../assets/login-cheesecake.jpg.
 */
import foto from '../assets/login-cheesecake.jpg'

export function FundoSorvetes() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <img src={foto} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover object-[center_30%]" />
      <div className="absolute inset-0 bg-gradient-to-r from-marinho-esc/90 via-marinho-esc/60 to-marinho-esc/25" />
    </div>
  )
}
