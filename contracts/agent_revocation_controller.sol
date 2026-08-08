// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract AgentRevocationController {
    address public owner;
    address public relayer;
    mapping(bytes32 => bool) public revoked;
    mapping(bytes32 => bool) public paused;
    mapping(bytes32 => bytes32) public constraints;
    mapping(bytes32 => bool) public usedDecision;
    event DelegationRevoked(bytes32 indexed mandateId, bytes32 indexed permissionHash, bytes32 decisionHash);
    event DelegationConstrained(bytes32 indexed mandateId, bytes32 indexed permissionHash, bytes32 constraintsHash, bytes32 decisionHash);
    event DelegationPaused(bytes32 indexed mandateId, bytes32 indexed permissionHash, bytes32 decisionHash);
    modifier onlyOwner() { require(msg.sender == owner, "NOT_OWNER"); _; }
    modifier onlyRelayer() { require(msg.sender == relayer, "NOT_RELAYER"); _; }
    constructor(address initialRelayer) { require(initialRelayer != address(0), "INVALID_RELAYER"); owner = msg.sender; relayer = initialRelayer; }
    function setRelayer(address nextRelayer) external onlyOwner { require(nextRelayer != address(0), "INVALID_RELAYER"); relayer = nextRelayer; }
    function applyGenLayerDecision(bytes32 mandateId, bytes32 permissionHash, uint8 decision, bytes32 constraintsHash, uint256 nonce, uint256 expiresAt) external onlyRelayer {
        require(block.timestamp <= expiresAt, "STALE_DECISION");
        require(decision <= 4, "INVALID_DECISION");
        bytes32 decisionHash = keccak256(abi.encode(mandateId, permissionHash, decision, constraintsHash, nonce, expiresAt));
        require(!usedDecision[decisionHash], "DECISION_REPLAY");
        usedDecision[decisionHash] = true;
        if (decision == 2) { constraints[permissionHash] = constraintsHash; emit DelegationConstrained(mandateId, permissionHash, constraintsHash, decisionHash); }
        else if (decision == 3) { revoked[permissionHash] = true; emit DelegationRevoked(mandateId, permissionHash, decisionHash); }
        else if (decision == 4) { paused[permissionHash] = true; emit DelegationPaused(mandateId, permissionHash, decisionHash); }
    }
    function emergencyRevoke(bytes32 permissionHash) external onlyOwner { revoked[permissionHash] = true; }
}
