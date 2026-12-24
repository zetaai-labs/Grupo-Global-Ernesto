import { getLanguage, translate } from './index'

/**
 * Translates text produced by the server (errors and notifications).
 * Fixed messages use the dictionary; messages with a value in them use the patterns below.
 */
const humanize = (value) => {
  const text = String(value || '').replaceAll('_', ' ').toLowerCase()
  return text.charAt(0).toUpperCase() + text.slice(1)
}
const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1)
const status = (value) => lower(translate(humanize(value)))

const PATTERNS = [
  [/^New booking: (.+)$/, (m) => `Nueva reserva: ${m[1]}`],
  [/^Booking cancelled: (.+)$/, (m) => `Reserva cancelada: ${m[1]}`],
  [/^(.+) · (.+) \((Interview|Business meeting|Appointment)\)$/, (m) => `${m[1]} · ${m[2]} (${({ Interview: 'Entrevista', 'Business meeting': 'Reunión comercial', Appointment: 'Cita' })[m[3]]})`],
  [/^(.+) \(([^()]+)\) signed in from (.+)\.$/, (m) => `${m[1]} (${translate(m[2])}) ha accedido desde ${m[3] === 'unknown location' ? 'una ubicación desconocida' : m[3]}.`],
  [/^(.+) is required\.$/, (m) => `${translate(m[1])}: campo obligatorio.`],
  [/^(.+) is not valid\.$/, (m) => `${translate(m[1])}: valor no válido.`],
  [/^(.+): selected value is not available\.$/, (m) => `${translate(m[1])}: el valor seleccionado no está disponible.`],
  [/^This (.+) is already registered\.$/, (m) => `Este dato ya está registrado (${lower(translate(m[1].charAt(0).toUpperCase() + m[1].slice(1)))}).`],
  [/^Already booked for this time \((.+)\)\.$/, (m) => `Ya está reservado para ese horario (${m[1]}).`],
  [/^Your maximum discount is (.+)%\.$/, (m) => `Tu descuento máximo es del ${m[1]} %.`],
  [/^Not enough stock for (.+)\.$/, (m) => `No hay stock suficiente de ${m[1]}.`],
  [/^An order cannot move from (\w+) to (\w+)\.$/, (m) => `Un pedido no puede pasar de ${status(m[1])} a ${status(m[2])}.`],
  [/^Already invoiced: (.+)\.$/, (m) => `Ya facturado: ${m[1]}.`],
  [/^Only (.+) annual leave days remain\.$/, (m) => `Solo quedan ${m[1]} días de vacaciones.`],
  [/^This amount needs approval from: (\w+)\.$/, (m) => `Este importe requiere la aprobación de: ${({ manager: 'responsable', finance: 'Finanzas', admin: 'Superadministrador' })[m[1]] || m[1]}.`],
  [/^New quote (.+)$/, (m) => `Nuevo presupuesto ${m[1]}`],
  [/^Quote (.+) declined$/, (m) => `Presupuesto ${m[1]} rechazado`],
  [/^Order (.+) confirmed$/, (m) => `Pedido ${m[1]} confirmado`],
  [/^Order (.+): (.+)$/, (m) => `Pedido ${m[1]}: ${status(m[2])}`],
  [/^From quote (.+)\.$/, (m) => `Del presupuesto ${m[1]}.`],
  [/^From request (.+)\.$/, (m) => `De la solicitud ${m[1]}.`],
  [/^New comment on (.+)$/, (m) => `Nuevo comentario en ${m[1]}`],
  [/^EMERGENCY: (.+)$/, (m) => `EMERGENCIA: ${m[1]}`],
  [/^(.+) needs help$/, (m) => `${m[1]} necesita ayuda`],
  [/^(.+) asks for Intranet access$/, (m) => `${m[1]} solicita acceso a la Intranet`],
  [/^Reopened after opting out: ([\s\S]+)$/, (m) => `Reabierto tras la oposición: ${m[1]}`],
  [/^KYC application: (.+)$/, (m) => `Solicitud KYC: ${m[1]}`],
  [/^Tax ID format not valid\. Expected: (.+)\.$/, (m) => `El formato del NIF no es válido. Formato esperado: ${m[1].replace(/ or /g, ' o ')}.`],
  [/^Tax ID format not valid\. Generic tax ID \(5–20 letters\/digits\)\.$/, () => 'El formato del NIF no es válido: debe tener de 5 a 20 letras o números.'],
  [/^Missing documents: (.+)\.$/, (m) => `Faltan documentos: ${m[1]}.`],
  [/^(.+)\. Please check in now\.$/, (m) => `${m[1]}. Registra tu estado ahora.`],
  [/^(ZX-[A-Z0-9]+-\d+): (.+)$/, (m) => `${m[1]}: ${status(m[2])}`],
  [/^(.+): your place is confirmed$/, (m) => `${translate(m[1])}: tu plaza está confirmada`],
  [/^(.+): (.+)$/, (m) => (translate(m[1]) !== m[1] ? `${translate(m[1])}: ${m[2]}` : null)],
]

export function translateServer(text) {
  if (!text || getLanguage() === 'en') return text
  const exact = translate(text)
  if (exact !== text) return exact
  // The patterns below build Spanish sentences; other languages show the English text when there is no exact match.
  if (getLanguage() !== 'es') return text
  for (const [pattern, build] of PATTERNS) {
    const match = String(text).match(pattern)
    if (!match) continue
    const result = build(match)
    if (result) return result
  }
  return text
}
