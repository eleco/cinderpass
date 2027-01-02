import { describe, expect, it } from 'vitest';
import { secretFields } from '@/lib/secret-fields';

describe('secretFields', () => {
  it('picks out "Label: value" lines so each value can be copied alone', () => {
    expect(secretFields('Wi-Fi: HomeNet-5G\nPassword: correct horse battery staple')).toEqual([
      { label: 'Wi-Fi', value: 'HomeNet-5G' },
      { label: 'Password', value: 'correct horse battery staple' },
    ]);
  });

  it('keeps the value exactly, including colons and spaces inside it', () => {
    expect(secretFields('User: admin\nPassword: a:b c  d ')).toEqual([
      { label: 'User', value: 'admin' },
      { label: 'Password', value: 'a:b c  d ' },
    ]);
  });

  it('finds nothing in a plain message', () => {
    expect(secretFields('the code is 4821')).toEqual([]);
  });

  it('does not treat a web address as a label', () => {
    expect(secretFields('https://example.com/login\nPassword: x1')).toEqual([{ label: 'Password', value: 'x1' }]);
  });

  it('ignores a long sentence that happens to contain a colon', () => {
    expect(secretFields('Remember what we said at lunch yesterday about the plan: keep it quiet')).toEqual([]);
  });
});
