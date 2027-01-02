import { describe, expect, it } from 'vitest';
import { wifiJoinText } from '@/lib/wifi';

describe('wifiJoinText', () => {
  it('builds the Wi-Fi QR text phones understand from a network name and password', () => {
    expect(wifiJoinText([{ label: 'Wi-Fi', value: 'HomeNet-5G' }, { label: 'Password', value: 'correct horse' }]))
      .toBe('WIFI:T:WPA;S:HomeNet-5G;P:correct horse;;');
  });

  it('accepts the usual ways of naming the network', () => {
    for (const label of ['WiFi', 'wifi', 'Network', 'SSID', 'Wi-Fi name', 'Network name']) {
      expect(wifiJoinText([{ label, value: 'N' }, { label: 'Password', value: 'p' }])).toBe('WIFI:T:WPA;S:N;P:p;;');
    }
  });

  it('escapes the characters that have a meaning in the QR text', () => {
    expect(wifiJoinText([{ label: 'SSID', value: 'a;b,c' }, { label: 'Pass', value: 'x:y\\z"' }]))
      .toBe('WIFI:T:WPA;S:a\\;b\\,c;P:x\\:y\\\\z\\";;');
  });

  it('gives nothing without both a network and a password', () => {
    expect(wifiJoinText([{ label: 'Password', value: 'p' }])).toBeNull();
    expect(wifiJoinText([{ label: 'Wi-Fi', value: 'N' }])).toBeNull();
    expect(wifiJoinText([{ label: 'User', value: 'me' }, { label: 'Password', value: 'p' }])).toBeNull();
  });
});
