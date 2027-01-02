// Messages are often a few "Label: value" lines (Wi-Fi name and password, user and password).
// The recipient gets a copy button for each value, so nobody has to select a password by hand.

export type SecretField = { label: string; value: string };

// A label is a short word or phrase (letters first: "Wi-Fi", "Network name"), then a colon
// and a space. Without the space, "ab:cd" is more likely a password holding a colon.
const FIELD = /^\s*([A-Za-z][A-Za-z0-9 ()'/-]{0,29}?)\s*:[ \t]+(.*\S.*)$/;

export function secretFields(text: string): SecretField[] {
  const fields: SecretField[] = [];
  for (const line of text.split('\n')) {
    const match = FIELD.exec(line);
    if (!match) continue;
    const [, label, value] = match;
    if (value.startsWith('//') || label.split(/\s+/).length > 3) continue;
    fields.push({ label, value: value.replace(/^\s+/, '') });
  }
  return fields;
}
