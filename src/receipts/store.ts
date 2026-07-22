import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { z } from "zod";
import { type NewReceipt, type Receipt, receiptSchema } from "./types.js";

const receiptFileSchema = z.array(receiptSchema);

export interface ReceiptStore {
  append(receipt: NewReceipt): Promise<Receipt>;
  list(): Promise<Receipt[]>;
  listByEscrow(escrowUid: string): Promise<Receipt[]>;
}

export class JsonReceiptStore implements ReceiptStore {
  readonly filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(filePath = resolve("data", "receipts.json")) {
    this.filePath = resolve(filePath);
  }

  async append(input: NewReceipt): Promise<Receipt> {
    const receipt = receiptSchema.parse({
      ...input,
      id: input.id ?? randomUUID(),
      timestamp: input.timestamp ?? new Date().toISOString(),
    });

    const operation = this.writeQueue.then(async () => {
      const existing = await this.readAll();
      existing.push(receipt);
      await mkdir(dirname(this.filePath), { recursive: true });
      const temporaryPath = `${this.filePath}.${randomUUID()}.tmp`;
      await writeFile(temporaryPath, `${JSON.stringify(existing, null, 2)}\n`, {
        encoding: "utf8",
        flag: "wx",
      });
      await rename(temporaryPath, this.filePath);
    });

    this.writeQueue = operation.catch(() => undefined);
    await operation;
    return receipt;
  }

  async list(): Promise<Receipt[]> {
    await this.writeQueue;
    return this.readAll();
  }

  async listByEscrow(escrowUid: string): Promise<Receipt[]> {
    const normalizedUid = escrowUid.toLowerCase();
    return (await this.list()).filter(
      (receipt) => receipt.escrowUid?.toLowerCase() === normalizedUid,
    );
  }

  private async readAll(): Promise<Receipt[]> {
    try {
      const raw = await readFile(this.filePath, "utf8");
      return receiptFileSchema.parse(JSON.parse(raw));
    } catch (error) {
      if (isMissingFile(error)) return [];
      throw error;
    }
  }
}

function isMissingFile(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
