// Messages are often a few "Label: value" lines (Wi-Fi name and password, user and password).
// The recipient gets a copy button for each value, so nobody has to select a password by hand.

export type SecretField = { label: string; value: string };

// A label is short, a few words at most, and not the start of a web address.
const FIELD = /^\s*([^:\n]{1,30}?)\s*:[ \t]?(.*\S.*)$/;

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
