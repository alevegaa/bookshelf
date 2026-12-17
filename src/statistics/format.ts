export const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
export const number = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 })
export const count = (n: number, unit: string) => number(n) + ' ' + unit + (n === 1 ? '' : 's')

export function duration(ms: number) {
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return ms ? Math.max(1, Math.floor(ms / 1000)) + ' s' : '0 min'
  if (mins < 60) return mins + ' min'
  return number(Math.floor(mins / 60)) + ' h' + (mins % 60 ? ' ' + mins % 60 + ' min' : '')
}
