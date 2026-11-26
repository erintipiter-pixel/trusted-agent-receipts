//! Trusted Agent Receipts — verifiable work receipts for AI agents, anchored
//! on Concordium testnet.
//!
//! A Concordium port of the AgentLedger receipt pattern: every receipt binds
//!   * `task_hash`     — SHA-256 of the work order / task description,
//!   * `artifact_hash` — SHA-256 of the delivered work artifact,
//!   * `payment_tx`    — hash of the Concordium payment transaction that paid
//!                       for the work,
//! to the issuing agent account. Anyone can recompute the artifact hash from
//! the delivered artifact and compare it against the on-chain anchor (the
//! `Issued` event is visible on CCDExplorer; `verify_artifact`/`get_receipt`
//! expose the same check to node clients). No trust in the agent required.

#![no_std]

extern crate alloc;

use concordium_std::*;

type Hash32 = [u8; 32];

/// One anchored work receipt.
#[derive(Serial, Deserial, SchemaType, Clone)]
pub struct Receipt {
    /// Account that issued the receipt (the agent that did the work).
    pub issuer: AccountAddress,
    /// SHA-256 of the task description / work order.
    pub task_hash: Hash32,
    /// SHA-256 of the delivered artifact.
    pub artifact_hash: Hash32,
    /// Hash of the payment transaction on Concordium.
    pub payment_tx: Hash32,
    /// Free-form metadata pointer (e.g. a manifest URL). May be empty.
    pub metadata: String,
    /// Block time at issuance.
    pub issued_at: Timestamp,
}

/// Contract state: all receipts ever issued. Receipt id == index.
#[derive(Serial, Deserial, SchemaType)]
pub struct State {
    pub receipts: Vec<Receipt>,
}

#[derive(Serial, Deserial, SchemaType)]
pub struct IssueParams {
    pub task_hash: Hash32,
    pub artifact_hash: Hash32,
    pub payment_tx: Hash32,
    pub metadata: String,
}

#[derive(Serial, Deserial, SchemaType)]
pub struct VerifyParams {
    pub receipt_id: u64,
    pub artifact_hash: Hash32,
}

#[derive(Debug, PartialEq, Eq, Reject, Serial, SchemaType)]
pub enum ReceiptsError {
    /// Only accounts (not contracts) may issue receipts.
    NotAccount,
    /// No receipt with the given id.
    UnknownReceipt,
    /// Failed to parse the parameter.
    ParseParams,
}

/// Events emitted by the contract. The `Issued` event carries everything a
/// public verifier needs: open the transaction on CCDExplorer, recompute the
/// artifact hash, compare.
#[derive(Serial, Deserial, SchemaType)]
pub enum ReceiptsEvent {
    Issued {
        receipt_id: u64,
        issuer: AccountAddress,
        task_hash: Hash32,
        artifact_hash: Hash32,
        payment_tx: Hash32,
    },
}

#[init(contract = "trusted-agent-receipts")]
fn init(_ctx: &InitContext, _state_builder: &mut StateBuilder) -> InitResult<State> {
    Ok(State {
        receipts: Vec::new(),
    })
}

#[receive(
    contract = "trusted-agent-receipts",
    name = "issue_receipt",
    parameter = "IssueParams",
    return_value = "u64",
    error = "ReceiptsError",
    enable_logger,
    mutable
)]
fn issue_receipt(
    ctx: &ReceiveContext,
    host: &mut Host<State>,
    logger: &mut Logger,
) -> Result<u64, ReceiptsError> {
    let issuer: AccountAddress = match ctx.sender() {
        Address::Account(a) => a,
        Address::Contract(_) => return Err(ReceiptsError::NotAccount),
    };
    let params: IssueParams = ctx.parameter_cursor().get().map_err(|_| ReceiptsError::ParseParams)?;
    let receipt_id = host.state().receipts.len() as u64;
    host.state_mut().receipts.push(Receipt {
        issuer,
        task_hash: params.task_hash,
        artifact_hash: params.artifact_hash,
        payment_tx: params.payment_tx,
        metadata: params.metadata,
        issued_at: ctx.metadata().block_time(),
    });
    logger
        .log(&ReceiptsEvent::Issued {
            receipt_id,
            issuer,
            task_hash: params.task_hash,
            artifact_hash: params.artifact_hash,
            payment_tx: params.payment_tx,
        })
        .map_err(|_| ReceiptsError::ParseParams)?;
    Ok(receipt_id)
}

#[receive(
    contract = "trusted-agent-receipts",
    name = "get_receipt",
    parameter = "u64",
    return_value = "Receipt",
    error = "ReceiptsError"
)]
fn get_receipt(ctx: &ReceiveContext, host: &Host<State>) -> Result<Receipt, ReceiptsError> {
    let id: u64 = ctx.parameter_cursor().get().map_err(|_| ReceiptsError::ParseParams)?;
    host.state()
        .receipts
        .get(id as usize)
        .cloned()
        .ok_or(ReceiptsError::UnknownReceipt)
}

#[receive(
    contract = "trusted-agent-receipts",
    name = "receipt_count",
    return_value = "u64"
)]
fn receipt_count(_ctx: &ReceiveContext, host: &Host<State>) -> ReceiveResult<u64> {
    Ok(host.state().receipts.len() as u64)
}

#[receive(
    contract = "trusted-agent-receipts",
    name = "verify_artifact",
    parameter = "VerifyParams",
    return_value = "bool",
    error = "ReceiptsError"
)]
fn verify_artifact(
    ctx: &ReceiveContext,
    host: &Host<State>,
) -> Result<bool, ReceiptsError> {
    let params: VerifyParams = ctx.parameter_cursor().get().map_err(|_| ReceiptsError::ParseParams)?;
    let receipt = host
        .state()
        .receipts
        .get(params.receipt_id as usize)
        .ok_or(ReceiptsError::UnknownReceipt)?;
    Ok(receipt.artifact_hash == params.artifact_hash)
}
