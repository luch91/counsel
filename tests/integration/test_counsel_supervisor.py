import json
import os
from hashlib import sha256

import pytest

from gltest import get_contract_factory, get_gl_client
from gltest.assertions import tx_execution_succeeded
from gltest.types import TransactionHashVariant, TransactionStatus


if os.environ.get("COUNSEL_GENLAYER_INTEGRATION") != "1":
    pytest.skip(
        "Set COUNSEL_GENLAYER_INTEGRATION=1 to run against a live local GenLayer RPC.",
        allow_module_level=True,
    )


def test_counsel_supervisor_deploy_evaluate_and_read_finalized_state():
    chain_id = 61127
    escrow_uid = "0x" + "2" * 64
    fulfillment_uid = "0x" + "3" * 64
    demand = "Provide the report."
    fulfillment = "The report is available."
    evidence = []
    policy_version = "counsel-1"
    canonical = json.dumps(
        {
            "chainId": chain_id,
            "escrowUid": escrow_uid.lower(),
            "fulfillmentUid": fulfillment_uid.lower(),
            "demand": demand,
            "fulfillment": fulfillment,
            "evidenceReferences": evidence,
            "policyVersion": policy_version,
        },
        ensure_ascii=False,
        separators=(",", ":"),
    )
    input_hash = "0x" + sha256(canonical.encode("utf-8")).hexdigest()
    factory = get_contract_factory(contract_file_path="counsel_supervisor.py")

    contract = factory.deploy(wait_transaction_status=TransactionStatus.FINALIZED)
    client = get_gl_client()
    tx_hash = client.write_contract(
        address=contract.address,
        function_name="evaluate",
        leader_only=True,
        args=[
            input_hash,
            chain_id,
            escrow_uid,
            fulfillment_uid,
            demand,
            fulfillment,
            json.dumps(evidence),
            policy_version,
        ],
    )
    receipt = client.wait_for_transaction_receipt(
        transaction_hash=tx_hash,
        status=TransactionStatus.FINALIZED,
    )

    assert tx_execution_succeeded(receipt)
    decision = client.read_contract(
        address=contract.address,
        function_name="get_decision",
        args=[input_hash],
        transaction_hash_variant=TransactionHashVariant.LATEST_FINAL,
    )
    parsed = json.loads(decision)
    assert parsed["input_hash"] == input_hash
    assert parsed["policy_version"] == "counsel-1"
    assert parsed["verdict"] == "undetermined"
