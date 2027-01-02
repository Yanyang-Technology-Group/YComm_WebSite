import { describe, expect, it } from 'vitest';
import { copyrightYearAt, readNtpTime } from './microsoft-time';

const nonce = Buffer.from('0011223344556677', 'hex');

function serverResponse(epochMs: number) {
  const packet = Buffer.alloc(48);
  packet[0] = 0x24;
  packet[1] = 2;
  nonce.copy(packet, 24);
  packet.writeUInt32BE((epochMs / 1000 + 2_208_988_800) >>> 0, 40);
  return packet;
}

describe('Microsoft time for the copyright footer', () => {
  it('reads the server transmit time and handles the 2036 NTP rollover', () => {
    for (const year of [2027, 2036, 2050]) {
      const epochMs = Date.UTC(year, 3, 1);
      expect(readNtpTime(serverResponse(epochMs), nonce)).toBe(epochMs);
    }
  });

  it('ignores unrelated, malformed, unsynchronized, or implausible replies', () => {
    const valid = serverResponse(Date.UTC(2027, 0, 1));
    expect(readNtpTime(valid, Buffer.alloc(8))).toBeNull();
    expect(readNtpTime(valid.subarray(0, 42), nonce)).toBeNull();
    valid[0] = 0xe4;
    expect(readNtpTime(valid, nonce)).toBeNull();
    expect(readNtpTime(serverResponse(Date.UTC(2024, 0, 1)), nonce)).toBeNull();
  });

  it('changes the year at midnight in Hong Kong, not the local timezone', () => {
    expect(copyrightYearAt(Date.UTC(2026, 11, 31, 15, 59, 59))).toBe('2026');
    expect(copyrightYearAt(Date.UTC(2026, 11, 31, 16, 0, 0))).toBe('2027');
  });
});
