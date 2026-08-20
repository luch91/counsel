const stageDetails = {
  intent: ["Intent", "The principal states a goal and chooses the buyer or seller role. Counsel uses this context to guide every later review."],
  demand: ["Demand", "Counsel turns the goal into a precise deliverable, acceptance criteria, evidence requirements, deadline, and decision rule."],
  preflight: ["Preflight", "Counsel checks oracle neutrality, audits counterparty demands, and blocks vague or manipulative fulfillment text before execution."],
  escrow: ["Escrow", "Counsel prepares NLA or Alkahest actions through typed clients. Every state-changing command remains confirmation-gated."],
  evidence: ["Evidence", "The demand, fulfillment, evidence URLs, escrow UID, and fulfillment UID form one canonical supervision input."],
  adjudication: ["Adjudication", "GenLayer or a trusted oracle evaluates the bound input. Undetermined, mismatched, or non-finalized results stop the flow."],
  settlement: ["Settlement and record", "Only the verified decision reaches collection. Counsel checks the balance delta and stores an append-only receipt."]
};

const detailTitle = document.querySelector("#stage-detail-title");
const detailCopy = document.querySelector("#stage-detail-copy");

document.querySelectorAll("[data-stage]").forEach((stage) => {
  stage.addEventListener("click", () => {
    document.querySelectorAll("[data-stage]").forEach((item) => {
      const selected = item === stage;
      item.classList.toggle("active", selected);
      item.setAttribute("aria-selected", String(selected));
    });
    const [title, copy] = stageDetails[stage.dataset.stage];
    detailTitle.textContent = title;
    detailCopy.textContent = copy;
  });
});
