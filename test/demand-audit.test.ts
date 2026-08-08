import { describe, expect, it } from "vitest";
import { auditDemand, PUBLIC_SEPOLIA_ORACLE } from "../src/counsel/index.js";

const buyer = "0x1111111111111111111111111111111111111111";
const seller = "0x2222222222222222222222222222222222222222";

describe("demand audit", () => {
  it("accepts a clear demand with a neutral oracle", () => {
    const result = auditDemand({
      demand: "Deliver a signed PDF report with a public checksum and receipt URL.",
      oracle: PUBLIC_SEPOLIA_ORACLE,
      buyer,
      seller,
    });
    expect(result.disposition).toBe("accept");
    expect(result.oracleCheck?.safeToProceed).toBe(true);
  });

  it("flags a vague demand", () => {
    const result = auditDemand({ demand: "Do it", oracle: PUBLIC_SEPOLIA_ORACLE });
    expect(result.disposition).toBe("flag");
    expect(result.findings.join(" ")).toContain("vague");
  });

  it("blocks a self-dealing oracle", () => {
    const result = auditDemand({
      demand: "Deliver a signed PDF report with a public checksum and receipt URL.",
      oracle: seller,
      buyer,
      seller,
    });
    expect(result.disposition).toBe("block");
    expect(result.oracleCheck?.status).toBe("self-dealing");
  });
});