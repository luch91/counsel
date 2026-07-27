import json
import os

import pytest

from gltest import get_contract_factory, get_gl_client
from gltest.assertions import tx_execution_succeeded
from gltest.types import TransactionHashVariant, TransactionStatus


if os.environ.get("COUNSEL_GENLAYER_HOSTED") != "1":
    pytest.skip(
        "Set COUNSEL_GENLAYER_HOSTED=1 and select the hosted studionet network to run this proof.",
        allow_module_level=True,
    )


def test_hosted_studionet_returns_approve_for_public_documentation():
    input_hash = "0x" + "e" * 64
    factory = get_contract_factory(contract_file_path="counsel_supervisor.py")
    contract = factory.deploy(wait_transaction_status=TransactionStatus.FINALIZED)
    client = get_gl_client()
    tx_hash = client.write_contract(
        address=contract.address,
        function_name="evaluate",
        args=[
            input_hash,
            61999,
            "0x" + "f" * 64,
            "0x" + "1" * 64,
            "The evidence must be an official GenLayer documentation page that describes GenLayer networks.",
            "The evidence is an official GenLayer documentation page that describes GenLayer networks.",
            json.dumps(["https://docs.genlayer.com/developers/networks"]),
            "counsel-1",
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
    assert parsed["policy_version"] == "counsel-1"
    assert parsed["verdict"] == "approve"