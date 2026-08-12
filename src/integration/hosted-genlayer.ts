import { bytesToHex, hexToBytes } from "viem";
import type { GenLayerReadClient } from "../genlayer/index.js";

function rlpBytes(value: Uint8Array): Uint8Array {
  if (value.length === 1 && value[0] < 0x80) return value;
  const prefix = value.length < 56
    ? Uint8Array.from([0x80 + value.length])
    : Uint8Array.from([0xb8, value.length]);
  return Uint8Array.from([...prefix, ...value]);
}

function rlpList(items: Uint8Array[]): `0x${string}` {
  const body = Uint8Array.from(items.flatMap((item) => [...rlpBytes(item)]));
  const prefix = body.length < 56
    ? Uint8Array.from([0xc0 + body.length])
    : Uint8Array.from([0xf8, body.length]);
  return bytesToHex(Uint8Array.from([...prefix, ...body]));
}

function encodeCalldata(value: unknown): Uint8Array {
  const out: number[] = [];
  const varint = (n: number) => {
    do {
      let byte = n & 0x7f;
      n >>>= 7;
      if (n) byte |= 0x80;
      out.push(byte);
    } while (n);
  };

  const visit = (current: unknown): void => {
    if (typeof current === "string") {
      const bytes = new TextEncoder().encode(current);
      varint((bytes.length << 3) | 4);
      out.push(...bytes);
      return;
    }
    if (Array.isArray(current)) {
      varint((current.length << 3) | 5);
      current.forEach(visit);
      return;
    }
    if (current && typeof current === "object") {
      const entries = Object.entries(current as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right));
      varint((entries.length << 3) | 6);
      for (const [key, item] of entries) {
        const keyBytes = new TextEncoder().encode(key);
        varint(keyBytes.length);
        out.push(...keyBytes);
        visit(item);
      }
      return;
    }
    throw new Error("Unsupported calldata value.");
  };

  visit(value);
  return Uint8Array.from(out);
}

function decodeCalldataString(value: unknown): string {
  const encoded = typeof value === "string"
    ? value
    : value && typeof value === "object" && typeof (value as { data?: unknown }).data === "string"
      ? (value as { data: string }).data
      : undefined;
  if (!encoded) throw new Error(`Hosted read returned no encoded data: ${String(value)}`);

  const bytes = hexToBytes((encoded.startsWith("0x") ? encoded : `0x${encoded}`) as `0x${string}`);
  let offset = 0;
  let length = 0;
  let shift = 0;
  while (true) {
    const byte = bytes[offset++];
    length |= (byte & 0x7f) << shift;
    if (!(byte & 0x80)) break;
    shift += 7;
  }
  const type = length & 7;
  const stringLength = length >>> 3;
  if (type !== 4) throw new Error(`Expected string calldata result, got type ${type}`);
  return new TextDecoder().decode(bytes.slice(offset, offset + stringLength));
}

export class HostedGenLayerClient implements GenLayerReadClient {
  constructor(private readonly url: string) {}

  async request<T>(input: { method: string; params?: readonly unknown[] }): Promise<T> {
    const params = input.method === "gen_getTransactionStatus"
      && input.params?.[0]
      && typeof input.params[0] === "object"
      && "txId" in (input.params[0] as Record<string, unknown>)
      ? [(input.params[0] as Record<string, unknown>).txId]
      : input.params ?? [];
    const response = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: input.method, params }),
    });
    if (!response.ok) throw new Error(`Hosted GenLayer RPC returned HTTP ${response.status}.`);
    const payload = await response.json() as { result?: T; error?: { message?: string } };
    if (payload.error) throw new Error(payload.error.message ?? "Hosted GenLayer RPC error");
    if (input.method === "gen_getTransactionStatus" && typeof payload.result === "string") {
      return { status: payload.result } as T;
    }
    return payload.result as T;
  }

  async readContract(input: Parameters<GenLayerReadClient["readContract"]>[0]): Promise<unknown> {
    const encoded = rlpList([
      encodeCalldata({ method: input.functionName, args: [...input.args] }),
      Uint8Array.from([0]),
    ]);
    const raw = await this.request<string>({
      method: "gen_call",
      params: [{
        type: "read",
        to: input.address,
        from: "0xc02E0140C3d5B2B3582054519f694f50287e3C63",
        data: encoded,
        transaction_hash_variant: input.stateStatus === "accepted" ? "latest-nonfinal" : "latest-final",
      }],
    });
    return decodeCalldataString(raw);
  }
}
