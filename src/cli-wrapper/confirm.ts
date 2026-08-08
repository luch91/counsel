import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import type { SafeNetwork } from "./commands.js";

export interface ConfirmationCommand {
  executable: "nla" | "alkahest" | "alkahest-sdk" | "genlayer" | "internet-court";
  args: string[];
  display: string;
}

export interface ConfirmationRequest {
  command: ConfirmationCommand;
  network: SafeNetwork;
  consequence: string;
}

export type Confirmer = (request: ConfirmationRequest) => Promise<boolean>;

export async function confirmStateChange(
  request: ConfirmationRequest,
  confirmer: Confirmer,
): Promise<boolean> {
  return confirmer(request);
}

export const interactiveConfirmer: Confirmer = async ({ command, network, consequence }) => {
  stdout.write(`\nNetwork: ${network}\nCommand: ${command.display}\nEffect: ${consequence}\n`);
  const terminal = createInterface({ input: stdin, output: stdout });
  try {
    const answer = await terminal.question('Type "YES" to execute this state-changing command: ');
    return answer.trim() === "YES";
  } finally {
    terminal.close();
  }
};
