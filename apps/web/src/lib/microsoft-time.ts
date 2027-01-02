import { createSocket } from 'node:dgram';

const host = 'time.windows.com';
const ntpEpochOffset = 2_208_988_800;
const eraSeconds = 2 ** 32;
const firstExpectedSecond = Date.UTC(2025, 0, 1) / 1000 + ntpEpochOffset;
const maxExpectedSecond = Date.UTC(2100, 0, 1) / 1000 + ntpEpochOffset;
const refreshMs = 60 * 60_000;
const retryMs = 5 * 60_000;
const yearFormatter = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Hong_Kong', year: 'numeric' });

/** Accept only a synchronized NTP server response matching this request. */
export function readNtpTime(packet: Buffer, nonce: Buffer): number | null {
  if (packet.length < 48 || (packet[0]! >> 6) === 3 || (packet[0]! & 7) !== 4) return null;
  const version = (packet[0]! >> 3) & 7;
  if ((version !== 3 && version !== 4) || packet[1]! === 0 || packet[1]! > 15) return null;
  if (!packet.subarray(24, 32).equals(nonce)) return null;
  const seconds = packet.readUInt32BE(40);
  const fraction = packet.readUInt32BE(44);
  if (seconds === 0 && fraction === 0) return null;
  // Unfold the 32-bit NTP era using the known launch year, not the machine clock.
  const unfolded = seconds < firstExpectedSecond ? seconds + eraSeconds : seconds;
  if (unfolded >= maxExpectedSecond) return null;
  return (unfolded - ntpEpochOffset + fraction / eraSeconds) * 1000;
}

function queryMicrosoftTime(): Promise<number | null> {
  return new Promise((resolve) => {
    const socket = createSocket('udp4');
    const packet = Buffer.alloc(48);
    packet[0] = 0x23; // NTP v4, client mode.
    // Standard client transmit timestamp, used only to match the echo. The
    // copyright year is derived exclusively from the server transmit timestamp.
    const sentAt = Date.now();
    packet.writeUInt32BE((Math.floor(sentAt / 1000) + ntpEpochOffset) >>> 0, 40);
    packet.writeUInt32BE(Math.floor((sentAt % 1000) * eraSeconds / 1000), 44);
    const nonce = packet.subarray(40, 48);
    let finished = false;
    const finish = (time: number | null) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket.close();
      resolve(time);
    };
    const timer = setTimeout(() => finish(null), 1500);
    socket.once('error', () => finish(null));
    socket.on('message', (response) => {
      const time = readNtpTime(response, nonce);
      if (time !== null) finish(time);
    });
    socket.connect(123, host, () => {
      if (!finished) socket.send(packet, (error) => { if (error) finish(null); });
    });
  });
}

let anchor: { epochMs: number; monotonicMs: number } | null = null;
let retryAt = 0;
let inFlight: Promise<void> | null = null;

export function copyrightYearAt(epochMs: number): string {
  return yearFormatter.format(epochMs);
}

/** The copyright year is never read from the browser or local wall clock. */
export async function getMicrosoftCopyrightYear(): Promise<string | null> {
  if (performance.now() >= retryAt && !inFlight) {
    inFlight = queryMicrosoftTime().catch(() => null).then((epochMs) => {
      const now = performance.now();
      anchor = epochMs === null ? null : { epochMs, monotonicMs: now };
      retryAt = now + (epochMs === null ? retryMs : refreshMs);
    }).finally(() => { inFlight = null; });
  }
  await inFlight;
  return anchor ? copyrightYearAt(anchor.epochMs + performance.now() - anchor.monotonicMs) : null;
}
