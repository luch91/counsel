import json
import os
import shutil
import subprocess
from hashlib import sha256

import pytest

from gltest import get_contract_factory, get_gl_client
from gltest.assertions import tx_execution_succeeded
from gltest.types import TransactionHashVariant, TransactionStatus


if os.environ.get("COUNSEL_GENLAYER_BRADBURY") != "1":
    pytest.skip(
        "Set COUNSEL_GENLAYER_BRADBURY=1 to run the opt-in Bradbury proof.",
        allow_module_level=True,
    )


def _assert_bradbury_network(request: pytest.FixtureRequest) -> None:
    selected = str(request.config.getoption("--network") or "").lower()
    if selected not in {"testnet-bradbury", "testnet_bradbury"}:
        pytest.fail(f"Bradbury proof requires --network testnet-bradbury, got {selected or 'none'}.")
    try:
        cli = shutil.which("genlayer") or shutil.which("genlayer.cmd")
        if cli is None:
            pytest.fail("GenLayer CLI was not found; refusing to run the Bradbury proof.")
        result = subprocess.run(
            [cli, "network", "info"],
            check=False,
            capture_output=True,
            text=True,
            timeout=15,
        )
    except subprocess.TimeoutExpired as error:
        pytest.fail("Could not verify genlayer network within 15 seconds; refusing to run.")
        raise error
    output = f"{result.stdout}\n{result.stderr}".lower()
    if "testnet-bradbury" not in output and "testnetbradbury" not in output:
        pytest.fail(f"GenLayer CLI is not on testnet-bradbury. Output: {output.strip()}")


def test_bradbury_returns_approve_for_public_documentation(request: pytest.FixtureRequest):
    _assert_bradbury_network(request)
    chain_id = 4221
    escrow_uid = "0x" + "c" * 64
    fulfillment_uid = "0x" + "d" * 64
    demand = "The evidence must be an official GenLayer documentation page that describes GenLayer networks."
    fulfillment = "The evidence is an official GenLayer documentation page that describes GenLayer networks."
    evidence = ["https://docs.genlayer.com/developers/networks"]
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
    assert parsed["policy_version"] == "counsel-1"
    assert parsed["verdict"] == "approve"
