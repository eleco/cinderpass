// A message with a Wi-Fi network and its password can become a "join network" QR code:
// phone cameras read the WIFI: format and offer to connect, with nothing typed.
import type { SecretField } from './secret-fields';

const NETWORK = /^(wi-?fi|network|ssid)( name)?$/i;
const PASSWORD = /^(password|pass|passphrase|key|wi-?fi password)$/i;

const escape = (value: string) => value.replace(/([\\;,:"])/g, '\\$1');

export function wifiJoinText(fields: SecretField[]): string | null {
  const network = fields.find((field) => NETWORK.test(field.label.trim()));
  const password = fields.find((field) => PASSWORD.test(field.label.trim()));
  if (!network || !password) return null;
  return `WIFI:T:WPA;S:${escape(network.value)};P:${escape(password.value)};;`;
}
