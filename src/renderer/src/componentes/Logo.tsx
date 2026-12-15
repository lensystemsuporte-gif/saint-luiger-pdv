import logo from '../assets/logo.png'

export function Logo({ className = 'h-24 w-24' }: { className?: string }) {
  return <img src={logo} alt="Sorvetes Saint Luiger" className={`${className} rounded-2xl bg-white object-contain p-1.5 shadow-sm`} />
}
