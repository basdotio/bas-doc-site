---
sidebar_position: 7
sidebar_label: HTTP API
---
# Credit HTTP API reference

The BAS Credit HTTP API reviews whether an agent can open a credit line, returns the consent for the owner to sign, and builds the unsigned transactions that open a line, draw on it, repay it, set the agent's delegate and leave the line. It also serves each agent's repayment record, totals for the whole pool and a feed of recent activity, read from the BAS indexer.

The API holds no user keys and never sends a transaction for you. Every transaction it returns is unsigned: the owner signs it, sends it and pays the gas. A delegate can also send a draw or leave the line, and anyone can send a repayment. The API's only key signs invites off-chain.

All paths below are relative to the base URL `https://www.agent.bas.io/agent/api/credit`. The examples use `$API`, `$AGENT_ID`, `$OWNER`, `$ACCOUNT`, `$USDC`, `$POOL`, `$TREASURY` and `$BOND` from [Set up your environment](./quick_start.md#set-up-your-environment), and the `send_tx` helper from the [quick start](./quick_start.md).

## Flow

1. `GET /eligibility` returns the tier the agent qualifies for, the result of each check, the next step and the consent to sign.
2. If `status` is `need_bond`, send the two `bond_transactions` to deposit the 5 USDC bond, then check again. If the agent now meets the conditions for a bond-free line, the check offers that line instead. The bond then stays held until that line has ended and 4 days have passed since the deposit.
3. The owner signs `consent` (EIP-712). Signing moves no funds.
4. `POST /line` with the consent and the signature returns the `treasury.firstLine` transaction. The owner sends it within 30 minutes.
5. `GET /tx/borrow` returns a quote and the draw transaction.
6. `GET /loans` lists the agent's draws.
7. `GET /tx/repay` returns the amount due and the two repayment transactions.
8. Optional: `GET /tx/delegate` returns the transaction that sets or removes the agent's delegate.
9. Optional: `GET /tx/leave` returns the transaction that ends the line once nothing is outstanding.
10. Optional: `GET /tx/release` returns the transaction that sends a bond back to whoever deposited it, once it can come back. The keeper sends it anyway; this saves waiting.

`GET /check`, `GET /pool` and `GET /activity` are read-only.

## Response envelope

Every response has HTTP status 200. Read `code` to tell success from failure.

```json
{ "code": 0, "status": "success", "msg": "", "data": {} }
```

| Case | `code` | `msg` | `data` |
|---|---|---|---|
| Success | `0` | `""` | The result |
| Rejected | `1` | `"Rejected"` | At least `reason` and `next_step` |
| Invalid parameters | `1` | `"Invalid Request"` | `{"reason": "INVALID_REQUEST", "next_step": "fix_request"}` |
| Service unavailable | `1` | `"Credit line unavailable"` or `"Rejected"` | `"reason": "CREDIT_UNAVAILABLE"`, `"next_step": "retry_later"`. With `"Credit line unavailable"`, only those two keys: BAS Credit is not configured, or, on `check`, `loans`, `pool`, `activity` and the `tx/*` endpoints, BAS is busy or a chain read took too long. With `"Rejected"` (BAS is behind the chain or cannot issue invites right now), the endpoint's full rejection body |
| Internal error | `1` | `"Internal Error"` | Absent |

The top-level `status` is `"success"` when `code` is `0` and `"failed"` otherwise. `GET /eligibility` and `POST /line` also return a `data.status` of their own: `ready`, `need_bond` or `rejected` from `GET /eligibility`, and `ready` or `rejected` from `POST /line`.

`data.reason` is one of the [reason codes](#reason-codes). `data.next_step` says what to do next:

| `next_step` | What to do |
|---|---|
| `sign_consent` | Sign `data.consent` with the owner's wallet, then call `POST /line`. |
| `send_transaction` | Send `data.transaction` before `data.invite.expiry`. |
| `deposit_bond` | Deposit the 5 USDC bond (with `data.bond_transactions` when present), then call `GET /eligibility` again. |
| `retry_at` | Try again after `data.retry_at`. |
| `retry_later` | Try again later. |
| `send_pending_transaction` | An invite is already open. Send its transaction, `data.transaction`, when present. |
| `use_existing_line` | The agent already has a line. Draw on it. |
| `one_line_per_owner` | The owner already has a line, or an open invite, for another agent. |
| `check_eligibility_again` | Call `GET /eligibility` again. |
| `fix_request` | Correct the parameters. |
| `repay_loans` | Repay every outstanding draw, then try again. |
| `not_available` | BAS Credit is not available for this agent, owner or draw. |

In these cases, a key that does not apply is absent rather than `null`. Elsewhere, fields that can be empty are documented as nullable and come as `null`:

- A rejection from `GET /eligibility` carries no `tier`, `consent` or `bond_transactions`.
- A rejection from `POST /line` carries no `tier`, but it can carry what the next step needs: `bond_transactions` with `NEED_BOND`, and `invite` and `transaction` with `INVITE_PENDING`. See [`POST /line`](#post-line).
- In `GET /check`, `agent_id`, `exists`, `agent_uid`, `name` and `has_record` are always present. `owner_defaulted` is present for a registered agent and for any agent with a record, and `verdict` when `exists` is `true`. The other record fields appear only when `has_record` is `true`. Fields documented as nullable, such as `agent_uid`, `name` and `line`, are then present and are `null` when empty.

## Amounts and times

- Amounts in the smallest unit are decimal strings. USDC has 18 decimals, so `"5000000000000000000"` is 5 USDC.
- Most amounts come with a `_usd` companion: the same amount in USDC as a decimal string, with 1 USDC counted as 1 USD. For example `"fee": "13333333333333333"` and `"fee_usd": "0.013333333333333333"`. Some summary fields in `GET /check` and `GET /pool` come as `_usd` only.
- Times are Unix seconds.
- `agent_id` and `loan_id` are decimal strings in responses.

## How current the data is

`GET /check`, `GET /loans`, `GET /pool` and `GET /activity` carry `as_of_block` and `as_of_time` at the top level of `data`: the last block the BAS indexer has processed, and that block's time in Unix seconds. Every event up to that block is in the response.

- Most fields come from the indexer: the line, the repayment record, the draws, the bond's state, marks of not repaid on time and the wallet facts.
- A few are read from the chain on every request and are always current: in `GET /check`, `exists`, `bond.releasable_after` and the `raise_progress` fields `blocked_by_budget`, `budget_resets_at` and `record_threshold_met`; in `GET /pool`, `budgets`.
- Right after a transaction, a record that still shows the old state may only mean the indexer has not reached that block yet. Compare the transaction's block number with `as_of_block` before you conclude anything.
- Both fields are left out when BAS cannot read the indexer's progress. For an `address` or `name` lookup in `GET /check`, they appear once at the top level, not in each entry of `agents`.

## Unsigned transactions

Every transaction the API returns has this shape:

```json
{
  "chain_id": "56",
  "to": "0x…",
  "data": "0x…",
  "value": "0",
  "gas": 1000000,
  "description": "Draw on the line (owner or delegate sends)"
}
```

| Field | Meaning |
|---|---|
| `chain_id` | Chain ID as a string: `"56"`, BNB Smart Chain. |
| `to` | The contract to call, EIP-55 checksummed. |
| `data` | Calldata, hex. |
| `value` | BNB to send. Always `"0"`. |
| `gas` | Suggested gas limit, an integer. |
| `description` | What the transaction does and who sends it. |

Before you send one, check that `chain_id` is `56`, `value` is `0` and `to` is the contract you expect. The `send_tx` helper makes these three checks.

When `code` is `1` there is no transaction to send. Read `data.reason` first and look it up in [Reason codes](#reason-codes). The most common cause of `send_tx` stopping with `unexpected chain_id` is a rejected request: the response has no `transaction`. That is why the `jq` lines on this page for calls that return a transaction print `code` and `reason` alongside the other fields.

### Gas limits

You pay only for the gas a transaction uses, so the suggested limits are generous. Send the `gas` value the API returns.

| Transaction | Returned in | `gas` |
|---|---|---|
| `treasury.firstLine` | `POST /line`, `transaction` | 600,000 |
| `pool.borrow` | `GET /tx/borrow`, `transaction` | 1,000,000 |
| `pool.repay` | `GET /tx/repay`, `transactions[1]` | 450,000; 800,000 when the line is frozen or the agent has been marked not repaid on time |
| `USDC.approve` | `GET /tx/repay`, `transactions[0]`; `GET /eligibility` (`need_bond`) or `POST /line` (`NEED_BOND`), `bond_transactions[0]` | 100,000 |
| `bond.deposit` | `GET /eligibility` (`need_bond`) or `POST /line` (`NEED_BOND`), `bond_transactions[1]` | 350,000 |
| `pool.setDelegate` | `GET /tx/delegate`, `transaction` | 150,000 |
| `pool.leave` | `GET /tx/leave`, `transaction` | 600,000 |
| `bond.release` | `GET /tx/release`, `transaction` | 300,000 |

A draw uses far less gas than its limit. The pool requires about 317,000 gas to be left (`HOOK_GAS × 64/63 + HOOK_OVERHEAD`; see [CreditPool constants](./contracts.md#parameters)) before it asks the treasury whether the draw may go ahead, and again before it notifies the treasury afterwards. With a limit below about 869,000 the draw reverts with `HookStarved`. A repayment on a frozen line, which hands the repaid part of the line back, or the repayment that settles the last outstanding draw of a marked agent, also notifies the treasury, which is why it gets 800,000. Leaving notifies the sponsor in the same way: with a limit below about 412,000, `leave` reverts with `HookStarved`.

## Rate limits and caching

| Endpoint | Limit |
|---|---|
| `GET /eligibility` | 300 requests per IP address per hour |
| `POST /line` | 30 requests per IP address per hour, and 5 per owner per hour |

Over a limit, the API answers `RATE_LIMITED` with `next_step` `retry_later`.

`GET /check`, `GET /loans`, `GET /pool`, `GET /activity` and the `GET /tx/*` endpoints have no fixed quota, but BAS serves only a limited number of them at a time. When it is busy, or a chain read takes too long, they answer `CREDIT_UNAVAILABLE` with `retry_later` at once; a per-IP limit may also apply (`RATE_LIMITED`). Wait a few seconds before you retry.

- `POST /line` counts the IP address first. The per-owner count applies only after the consent fields (C-9) and the signature (C-10) pass, so consents that someone else posts in your name do not use up your quota.
- `GET /eligibility` caches a result per agent for 30 seconds only when it is a rejection the owner cannot change quickly: `AGENT_NOT_FOUND`, `IS_ROOT`, `AGENT_DEFAULTED`, `OWNER_DEFAULTED`, `OWNER_LIFETIME_LIMIT` and `BLOCKED`. `ready`, `need_bond` and every other rejection are computed fresh on each request, so after you deposit a bond or repay a draw you can check again right away. Errors are never cached.

The records in `GET /check`, `GET /loans`, `GET /pool` and `GET /activity` come from the BAS indexer and can briefly trail the chain. `GET /eligibility` and `POST /line` return `CREDIT_UNAVAILABLE` while the indexer is behind, instead of reviewing on stale data.

## `GET /eligibility`

Reviews the agent against the [eligibility rules](./concepts.md#eligibility-rules), picks a tier in a fixed order, and returns the result of each common check, what is missing for a line without a bond, the next step and the consent to sign. The order: once the N group and A-1 to A-3 pass, an owner reapplying for the same agent gets `returning`, even when it would also pass the W group; on a first application the W group (25 USDC) comes first, then the Agent ID tier (5 USDC). Otherwise the agent gets the bond lane. See [How the tier is chosen](./concepts.md#how-the-tier-is-chosen). The response says only whether each check passed. It returns none of the data behind a check.

| Parameter | Required | Description |
|---|---|---|
| `agent_id` | Yes | The agent's `agentId` in the ERC-8004 Identity Registry. |

```bash
curl -s "$API/eligibility?agent_id=$AGENT_ID" > eligibility.json
jq '{code, status: .data.status, reason: .data.reason, tier: .data.tier, next_step: .data.next_step}' eligibility.json
```

Example response, `ready`:

```json
{
  "code": 0,
  "status": "success",
  "msg": "",
  "data": {
    "agent_id": "12345",
    "status": "ready",
    "tier": { "basis": "agent_id", "amount": "5000000000000000000", "amount_usd": "5", "bonded": false },
    "checks": [
      { "id": "C-1", "status": "pass" }, { "id": "C-2", "status": "pass" }, { "id": "C-3", "status": "pass" },
      { "id": "C-4", "status": "pass" }, { "id": "C-5", "status": "pass" }, { "id": "C-6", "status": "pass" },
      { "id": "C-7", "status": "pass" }, { "id": "C-8", "status": "pass" }, { "id": "C-13", "status": "pass" }, { "id": "C-14", "status": "pass" }
    ],
    "missing": [],
    "next_step": "sign_consent",
    "notes": [],
    "consent": {
      "types": {
        "Consent": [
          { "name": "agentId", "type": "uint256" },
          { "name": "sponsorId", "type": "uint256" },
          { "name": "owner", "type": "address" },
          { "name": "maxPremiumBps", "type": "uint256" },
          { "name": "nonce", "type": "uint256" },
          { "name": "deadline", "type": "uint256" }
        ],
        "EIP712Domain": [
          { "name": "name", "type": "string" },
          { "name": "version", "type": "string" },
          { "name": "chainId", "type": "uint256" },
          { "name": "verifyingContract", "type": "address" }
        ]
      },
      "primaryType": "Consent",
      "domain": { "name": "BAS Credit", "version": "1", "chainId": 56, "verifyingContract": "0x…" },
      "message": {
        "agentId": "12345",
        "deadline": "1797685200",
        "maxPremiumBps": "0",
        "nonce": "0",
        "owner": "0x…",
        "sponsorId": "<treasury agentId>"
      }
    }
  }
}
```

- `status` is one of:
  - `ready`: `code` is `0`, `next_step` is `sign_consent`, and `consent` is present.
  - `need_bond`: `code` is still `0`, `reason` is `NEED_BOND`, `next_step` is `deposit_bond`, and both `consent` and `bond_transactions` are present.
  - `rejected`: `code` is `1`, with `reason` and `next_step`, and no `tier` or `consent`.
- `tier` is the line the review settled on. `tier.basis` is one of:

  | `basis` | Line | Bond |
  |---|---|---|
  | `bond` | 5 USDC | 5 USDC, refundable |
  | `agent_id` | 5 USDC | None |
  | `agent_id_work` | 25 USDC | None |
  | `returning` | The tier the owner's previous line on this agent reached, 5 or 25 USDC, when the record is clean; otherwise 5 USDC | None |

  `tier.bonded` is `true` on the bond lane. [Eligibility rules](./concepts.md#eligibility-rules) explains when each basis applies.
- `checks` lists the common checks (the C group) by rule number, with `pass`, `fail` or `skipped`. `skipped` means an earlier check already decided the outcome. With `EPOCH_FULL`, C-8 is `fail`. The N, A and W checks are not listed: for a line without a bond, read `missing` below; a negative filter is not spelled out.
- `missing` lists every condition for a line without a bond that the owner can still meet, all at once, in this order:
  - `NO_AGENT_ID`: the owner's wallet holds no Binance Agent ID (A-1);
  - `AGENT_ID_TOO_NEW`: it has held one for less than 7 days (A-1);
  - `AGENT_TOO_NEW`: the agent was registered less than 7 days ago, or BAS has not indexed it yet (A-2);
  - `ENDPOINT_SILENT`: BAS Agent Doctor has no recent L2 result for the agent (A-3). It can also just mean that no recent check ran; see the on-the-spot check below;
  - `AGENT_ID_USED`: this Agent ID has already opened its one first line without a bond (A-6). Not checked when the wallet holds no Agent ID, or when the owner is reapplying for the agent it last held a line on.

  It is always an array. It is empty when every one of these conditions is met, and also when a negative filter applies (it does not say which), when a C check rejects the request, or while a previous owner's bond is still held. These codes appear only in `missing`, never in `reason`: with `need_bond`, `reason` stays `NEED_BOND`.
- `notes` holds plain-English notes. With `need_bond` it includes `The bond channel only opens a 5 USDC line; a raise to 25 USDC comes from the repayment record.`: a bond opens only a 5 USDC line, and the line can later be raised to 25 USDC on qualifying repayments. If a previous owner's bond is still held for the agent, a note says that depositing your own bond refunds theirs in the same transaction, or that you can wait until it is released and apply again for a line without a bond. On the bond lane, once your bond has been in the bond contract for the 4-day minimum, anyone can send it back to you, and `firstLine` reverts with `BondRequired` if that happens before it lands. A note then says so (`The bond was posted more than 4 days ago, so anyone can now send it back to the depositor; …`): send `firstLine` right away, and deposit the bond again if it has come back. The same note comes with the `firstLine` transaction from `POST /line`.
- `retry_at` is present with `EPOCH_FULL` and `LINE_OPENED_THIS_EPOCH`: the earliest start of the next weekly budget period.
- `consent` is the complete EIP-712 request for the owner to sign as is, for example with `eth_signTypedData_v4` or `cast wallet sign --data`. Its `deadline` is one hour after the request. `sponsorId` is the treasury's own `agentId`, and `verifyingContract` is the CreditPool proxy. See [Consent (EIP-712)](./contracts.md#consent-eip-712).
- If the agent's most recent BAS Agent Doctor result does not meet A-3 (an L2 or higher response from its declared endpoint within the last 14 days), and A-1, A-2 and A-6 pass, so that A-3 is the last condition left, the request runs a Doctor check on the spot, which can take up to about 45 seconds. While another of those conditions fails, the request uses only the stored result, and `missing` lists `ENDPOINT_SILENT` when that result does not meet A-3. Give the request a client timeout longer than that. After a passing check, no new on-the-spot check runs for 14 days; after a result below L2 or a timeout, none runs for 1 hour. The check carries on if your client disconnects, and a disconnect does not start the 1-hour wait. If the Doctor itself fails, the API returns an internal error and no wait applies.

`bond_transactions` in a `need_bond` response:

```json
[
  { "chain_id": "56", "to": "0x…", "data": "0x095ea7b3…", "value": "0", "gas": 100000, "description": "Allow the bond contract to take the bond" },
  { "chain_id": "56", "to": "0x…", "data": "0x…", "value": "0", "gas": 350000, "description": "Deposit the bond (owner only)" }
]
```

The first approves 5 USDC to the InviteBond contract and goes to `$USDC`. The second calls `bond.deposit(agentId)` and goes to `$BOND`. Only the current owner can deposit.

Example response, rejected:

```json
{
  "code": 1,
  "status": "failed",
  "msg": "Rejected",
  "data": {
    "agent_id": "12345",
    "status": "rejected",
    "reason": "OWNER_HAS_LINE",
    "checks": [
      { "id": "C-1", "status": "pass" }, { "id": "C-2", "status": "pass" }, { "id": "C-3", "status": "pass" },
      { "id": "C-4", "status": "fail" }, { "id": "C-5", "status": "skipped" }, { "id": "C-6", "status": "skipped" },
      { "id": "C-7", "status": "skipped" }, { "id": "C-8", "status": "skipped" }, { "id": "C-13", "status": "skipped" }, { "id": "C-14", "status": "skipped" }
    ],
    "missing": [],
    "next_step": "one_line_per_owner",
    "notes": []
  }
}
```

## `POST /line`

Reruns every check, adds the consent checks C-9 to C-12, signs an invite valid for 30 minutes, and returns the `treasury.firstLine` transaction for the owner to send. The invite is bound to the agent, the owner in the consent, the amount and the lane (with or without a bond).

The request body is JSON, at most 16 KB.

| Field | Required | Description |
|---|---|---|
| `agent_id` | Yes | The agent's `agentId`, as a string or a number. |
| `consent` | Yes | The consent message, or the whole `consent` object from `GET /eligibility`, in which case its `message` is used. Numbers can be strings or JSON numbers. |
| `consent_sig` | Yes | The owner's signature over the consent, as hex, with or without the `0x` prefix. |

```json
{
  "agent_id": "12345",
  "consent": {
    "agentId": "12345",
    "sponsorId": "<treasury agentId>",
    "owner": "0x…",
    "maxPremiumBps": "0",
    "nonce": "0",
    "deadline": "1797685200"
  },
  "consent_sig": "0x…"
}
```

```bash
jq '.data.consent' eligibility.json > consent.json
jq . consent.json   # read it before you sign: BAS Credit, chain 56, the pool; owner is your address
SIG=$(cast wallet sign --data --from-file consent.json --account "$ACCOUNT")
jq -n --arg id "$AGENT_ID" --arg sig "$SIG" --slurpfile c consent.json \
  '{agent_id: $id, consent: $c[0], consent_sig: $sig}' > line-request.json
curl -s -X POST "$API/line" -H 'Content-Type: application/json' -d @line-request.json > line.json
jq '{code, status: .data.status, reason: .data.reason, invite: .data.invite}' line.json
send_tx "$(jq -c '.data.transaction' line.json)" "$TREASURY"
```

Example response:

```json
{
  "code": 0,
  "status": "success",
  "msg": "",
  "data": {
    "agent_id": "12345",
    "status": "ready",
    "tier": { "basis": "agent_id", "amount": "5000000000000000000", "amount_usd": "5", "bonded": false },
    "checks": [
      { "id": "C-1", "status": "pass" }, { "id": "C-2", "status": "pass" }, { "id": "C-3", "status": "pass" },
      { "id": "C-4", "status": "pass" }, { "id": "C-5", "status": "pass" }, { "id": "C-6", "status": "pass" },
      { "id": "C-7", "status": "pass" }, { "id": "C-8", "status": "pass" },
      { "id": "C-9", "status": "pass" }, { "id": "C-10", "status": "pass" }, { "id": "C-11", "status": "pass" },
      { "id": "C-12", "status": "pass" }, { "id": "C-13", "status": "pass" }, { "id": "C-14", "status": "pass" }
    ],
    "missing": [],
    "next_step": "send_transaction",
    "notes": [],
    "invite": { "basis": "agent_id", "amount": "5000000000000000000", "amount_usd": "5", "bonded": false, "expiry": 1797683700 },
    "transaction": {
      "chain_id": "56",
      "to": "0x…",
      "data": "0x…",
      "value": "0",
      "gas": 600000,
      "description": "Open the credit line (owner sends, pays gas)"
    }
  }
}
```

- Send `transaction` before `invite.expiry`, 30 minutes after the request. It goes to the TreasurySponsor proxy.
- Signature: when the owner is an ordinary address, the API checks a 65-byte ECDSA signature with `v` of 27 or 28 and a low `s`, the same rules as the contract. When the owner is a contract wallet, the API calls its `isValidSignature` (ERC-1271). The `0x` prefix is optional, but the API does not repair a signature: a 64-byte signature, or one whose `v` is 0 or 1, is rejected with `BAD_SIGNATURE`. A wallet that returns the recovery byte separately, as a Binance Agentic Wallet does, needs it appended and `v` set to 27 or 28 first; see [Use a Binance Agentic Wallet](./agentic_wallet.md).
- The consent's `deadline` must be no earlier than the invite's expiry, which is 30 minutes after this request. The consent from `GET /eligibility` has a deadline one hour out, so post it within 30 minutes of fetching it. Later, the API answers `BAD_CONSENT` with `next_step` `sign_consent`: fetch a new consent from `GET /eligibility` and sign it.
- `maxPremiumBps` must be `0`, `sponsorId` must be the treasury's `agentId`, `owner` must be the agent's current owner, and `nonce` must equal `pool.nonces(agentId)`. Otherwise the API answers `BAD_CONSENT`.
- `checks` and `missing` are as in [`GET /eligibility`](#get-eligibility); `checks` also has C-9 to C-12.
- A rejection has `code` `1`, `data.status` `rejected` and the same structure, with `reason` and without `tier`:
  - `NEED_BOND` comes with `bond_transactions`.
  - `EPOCH_FULL` and `LINE_OPENED_THIS_EPOCH` come with `retry_at`.
  - `INVITE_PENDING` for the same owner and the same agent comes with `invite` and the `transaction` of the invite already issued, built with the consent you just posted. Send it before `invite.expiry`.
  - Before it attaches any transaction, the API reads the chain again: the invite key is still allowed, the invite is unused, the bond rules hold, and the weekly budgets and the treasury have room. If one of these fails, it answers `INVITES_PAUSED`, `BOND_MISSING`, `TREASURY_FULL` or `EPOCH_FULL` instead, or `INVITE_PENDING` without a transaction when the invite has already been used. You never receive a transaction that would revert for these reasons.
- `INVITE_PENDING` without a transaction: check the record first with `GET /check?agent_id=…`. If a line is open, the invite has been used. Otherwise an unexpired invite issued for this agent to a different owner is in the way. Wait for it to expire, at most 30 minutes, then call `GET /eligibility` again.
- To sign with a Binance Agentic Wallet, see [Use a Binance Agentic Wallet](./agentic_wallet.md).

Example response, `INVITE_PENDING` with the pending invite's transaction:

```json
{
  "code": 1,
  "status": "failed",
  "msg": "Rejected",
  "data": {
    "agent_id": "12345",
    "status": "rejected",
    "reason": "INVITE_PENDING",
    "checks": [
      { "id": "C-1", "status": "pass" }, { "id": "C-2", "status": "pass" }, { "id": "C-3", "status": "pass" },
      { "id": "C-4", "status": "pass" }, { "id": "C-5", "status": "pass" }, { "id": "C-6", "status": "pass" },
      { "id": "C-7", "status": "skipped" }, { "id": "C-8", "status": "skipped" },
      { "id": "C-9", "status": "pass" }, { "id": "C-10", "status": "pass" }, { "id": "C-11", "status": "fail" },
      { "id": "C-12", "status": "pass" }, { "id": "C-13", "status": "pass" }, { "id": "C-14", "status": "pass" }
    ],
    "missing": [],
    "next_step": "send_pending_transaction",
    "notes": [],
    "invite": { "basis": "agent_id", "amount": "5000000000000000000", "amount_usd": "5", "bonded": false, "expiry": 1797683700 },
    "transaction": {
      "chain_id": "56",
      "to": "0x…",
      "data": "0x…",
      "value": "0",
      "gas": 600000,
      "description": "Open the credit line (owner sends, pays gas)"
    }
  }
}
```

Send its `transaction` with the same `send_tx` line as a `ready` response.

## `GET /check`

Returns an agent's repayment record by agent, by address or by Binance Agent ID name. Only agents of the ERC-8004 Identity Registry that the pool uses, `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` on BNB Smart Chain, appear in the results.

Pass exactly one of the three parameters.

| Parameter | Description |
|---|---|
| `agent_id` | The agent's `agentId`. Returns one record. |
| `address` | An owner, an agent wallet, the holder of the open line, or the holder of the most recent line that ended. Any letter case. Returns `query`, `wallet` and up to 20 `agents`, sorted highest `agentId` first. Agents with a line held by the address come first in that selection. |
| `name` | A Binance Agent ID name, with or without `.ai`. Returns the same shape as `address`, for the address that holds the name. |

```bash
curl -s "$API/check?agent_id=$AGENT_ID" | jq '.data'
curl -s "$API/check?address=$OWNER" | jq '.data.wallet'
curl -s "$API/check?name=example.ai" | jq '.data.agents[] | {agent_id, exists, has_record, verdict}'
```

Example response for `agent_id`, an agent with a record:

```json
{
  "code": 0,
  "status": "success",
  "msg": "",
  "data": {
    "agent_id": "12345",
    "exists": true,
    "agent_uid": 304551,
    "name": "example.ai",
    "has_record": true,
    "verdict": "repaid_on_time",
    "line": {
      "amount": "5000000000000000000",
      "amount_usd": "5",
      "available_usd": "5",
      "backer": "treasury",
      "bonded": false,
      "basis": "agent_id",
      "opened_at": 1797682212,
      "frozen": false,
      "owner": "0x…"
    },
    "repayment": {
      "loans_repaid": 1,
      "qualified": 1,
      "on_time": 1,
      "late": 0,
      "repaid_by_other": 0,
      "paid_to_other": 0,
      "volume_repaid_usd": "5",
      "fees_paid_usd": "0.013333333333333333",
      "active_loans": 0,
      "principal_out_usd": "0",
      "next_due_at": null,
      "past_due": false,
      "amount_due_usd": "0",
      "next_defaultable_at": null
    },
    "raise_progress": {
      "next_line_usd": "25",
      "qualified_needed": 2,
      "days_needed": 7,
      "seconds_needed": 547812,
      "blocked_by_late": false,
      "blocked_by_budget": false,
      "budget_resets_at": null,
      "record_threshold_met": false
    },
    "bond": null,
    "defaulted": false,
    "owner_defaulted": false,
    "enrolled_at": 1797682212,
    "evidence": { "pool": "0x…", "treasury": "0x…", "first_tx": "0x…", "last_tx": "0x…" },
    "as_of_block": 141310455,
    "as_of_time": 1798344000
  }
}
```

On the bond lane, `bond` shows the deposit. While it is held:

```json
"bond": { "status": "active", "depositor": "0x…", "amount": "5000000000000000000", "amount_usd": "5", "bonded_at": 1797682000, "deposit_tx": "0x…", "releasable_after": 1798027600, "closed_at": null, "close_tx": null }
```

An agent without a record returns its identity fields, `owner_defaulted` and `verdict`, and none of the other record fields:

```json
{ "agent_id": "12345", "exists": true, "agent_uid": 304551, "name": "example.ai", "has_record": false,
  "owner_defaulted": false, "verdict": "no_record", "as_of_block": 141310455, "as_of_time": 1798344000 }
```

An `agentId` that nobody has registered also has no record. `exists` tells the two apart, and there is no `owner_defaulted` or `verdict`:

```json
{ "agent_id": "99999999", "exists": false, "agent_uid": null, "name": null, "has_record": false,
  "as_of_block": 141310455, "as_of_time": 1798344000 }
```

`data.wallet` for an `address` or `name` query:

```json
{
  "address": "0x…",
  "on_time": 1,
  "late": 0,
  "not_repaid_on_time": 0,
  "repaid_on_time": true
}
```

Record fields:

- `exists`: `true` when the `agentId` is registered in the pool's ERC-8004 Identity Registry, that is, the registry's `ownerOf` does not revert for it. Present with or without a record. `has_record: false` alone does not tell you this, because an `agentId` that was never registered has no record either. The API reads it from the chain. If the chain cannot be read, it falls back to whether BAS has indexed the identity or the agent has a record, so a registered agent that BAS has not indexed yet can then show `false`.
- `agent_uid`: a number BAS uses to identify the agent's page on the BAS site, `/agents/<agent_uid>`; `null` until the identity is indexed, and also for an `agentId` that was never registered. Present with or without a record.
- `name`: the `.ai` name of one address: the holder of the open line, else the holder of the most recent line, else the NFT holder. It is that address's Binance Agent ID name, with no fallback to another address; `null` when that address has none.
- `has_record`: `true` once the agent has ever held a line. Without a record, the entry has only these identity fields, `owner_defaulted` and `verdict`, and nothing is shown as zero.
- `verdict`: one word that sums up facts already in the entry. It adds no rule and no rating. It is the first of these that applies:

  | `verdict` | When |
  |---|---|
  | `not_repaid_on_time` | `defaulted` is `true` |
  | `owner_not_repaid_on_time` | `owner_defaulted` is `true`: the owner has a draw marked not repaid on time, on this agent or another one |
  | `past_due` | `repayment.past_due` is `true` |
  | `no_record` | `has_record` is `false` |
  | `no_repayments_yet` | No draw repaid yet |
  | `repaid_with_late` | At least one draw repaid after its due time |
  | `repaid_on_time` | At least one draw repaid, none late, and nothing past due |

  An agent without a record can only be `owner_not_repaid_on_time` or `no_record`. There is no `verdict` when `exists` is `false`. Every entry in an `address` or `name` lookup has its own. Ignore a value you don't recognize.
- `line`: the current line, `null` when there is none.
  - `amount` and `amount_usd` are the line's size: 5 USDC or 25 USDC, or a size in between or below. Freezing a line releases its undrawn part, a draw marked not repaid on time comes off it, and after a late repayment the keeper takes back the undrawn part above 5 USDC. `available_usd` is that size minus the principal outstanding, never below 0.
  - `frozen` is `true` once the guardian has frozen the line: no new draw, and repayments still work.
  - `backer` is `"treasury"` when the BAS treasury backs the line, otherwise the sponsor's `agentId`. In this phase the treasury is the only sponsor.
  - `basis` and `bonded` are as in `GET /eligibility`.
  - `opened_at` is when the line was opened, `null` until the indexer has recorded it.
  - `owner` is the line owner, the address that consented to the line (`TreasurySponsor.lineOwner`). Only this address, or its delegate while it holds the agent, can draw on the line. `null` until the indexer has recorded it.
- `repayment`:
  - `loans_repaid`: draws repaid. `qualified`: qualifying repayments.
  - `on_time`: draws repaid by their due time. `late`: draws repaid after their due time.
  - `repaid_by_other`: draws repaid by an address that is not one of the agent's own (see `payer_relation` under `GET /loans`). `paid_to_other`: draws paid out to such an address.
  - `active_loans` and `principal_out_usd`: draws outstanding and their total. `next_due_at`: the earliest due time among them, `null` when none. `past_due`: an outstanding draw is past its due time.
  - `amount_due_usd`: what repaying every outstanding draw now would cost, principal plus fee, the sum of each draw's `due` from `GET /tx/repay`; `"0"` when none. `next_defaultable_at`: the earliest `defaultable_at` among them, the time after which anyone can mark that draw not repaid on time; `null` when none. It is the deadline before a permanent mark, not the due time: a repayment after `next_due_at` already counts as late.
- `raise_progress`: progress toward the 25 USDC tier, present only for a treasury line below 25 USDC, otherwise `null`. It counts only the record of the owner who holds the line now: that owner's own draws on this agent, and the time since that owner first opened a line for it. After the agent NFT has changed hands, the previous owner's repayments do not count, so `raise_progress` can differ from the lifetime counts in `repayment`. `qualified_needed` is the number of qualifying repayments still needed; show progress as "Qualifying repayments N/3" with N = 3 − `qualified_needed`, and hide it when `raise_progress` is `null`. `days_needed` is the time left until 14 days after that owner's first line for the agent, rounded up to whole days, and `seconds_needed` is the same time in seconds. `blocked_by_late` is `true` once that owner has repaid a draw on the agent late, after which no raise happens, and also while any draw on the agent is past its due time. `blocked_by_budget` is `true` when this period's raise budget (`treasury.raiseRoom()`) has less room than this raise needs: the keeper then waits for the budget to reset, even when every other condition is met. It is a network-wide limit, not something about this agent. `false` when there is room, `null` when BAS could not read the chain. `budget_resets_at` is set only while `blocked_by_budget` is `true`: the earliest time the next period starts and the raise budget is full again. `record_threshold_met` says whether the agent's on-chain repayment record meets the treasury's threshold for a raise, the same comparison the treasury makes on chain: `true` or `false`, never a number, and `null` when BAS could not read the chain. While it is `false`, no raise happens even when every other condition is met; repaying on time moves the record toward it. Show progress as, for example, "Qualifying repayments 1/3". Also hide it when `defaulted`, `owner_defaulted` or `line.frozen` is `true`: that line cannot be raised.
- `bond`: the agent's most recent bond, `null` if it never had one. A bond deposited before the agent's first line shows up once the line is opened, like every other record field.
  - `status`: `active` (held), `released` (returned) or `slashed` (forfeited after a draw was marked not repaid on time).
  - `depositor`: the address the bond goes back to, not necessarily the current owner. `amount` and `amount_usd` as elsewhere.
  - `bonded_at` and `deposit_tx`: the deposit.
  - `releasable_after`: only while `active`, the earliest time it can come back, which is the deposit time plus 4 days (`bond.unusedReleaseAt`). After that, the keeper returns it once the line has ended, nothing is outstanding and no invitation for the agent is still open. `null` when BAS cannot confirm it on chain.
  - `closed_at` and `close_tx`: the return or the forfeit, `null` while `active`. Returns are usually sent by the keeper.
- `defaulted`: `true` when a draw of this agent was marked not repaid on time. It is permanent, and then `default` is present: `{"at": …, "amount": "…", "amount_usd": "…", "tx": "0x…"}` for the most recent marked draw, where `at` is the block time of the pool's `Defaulted` event, `tx` is that transaction and `amount` is the draw's principal. `at` is `null` until the indexer has recorded that block time. With `defaulted: false` there is no `default` key.
- `owner_defaulted`: whether the address the record belongs to (the line owner, else the previous line owner, else the NFT holder) has a draw marked not repaid on time. Present for every registered agent, with or without a record, and for an agent that has a record.
- `enrolled_at`: when the agent first got a line. It is never reset.
- `evidence`: the pool and treasury addresses and the first and last transactions of the agent's line history.

Wallet fields count only draws where this address was the agent's owner at the time of the draw, the address a mark is recorded against on chain. A bought agent does not bring its previous owner's draws, a sold agent does not erase the seller's, and agent wallets and third-party payers are not counted. Each record in `agents` is still the agent's whole history.

| Field | Meaning |
|---|---|
| `on_time` | Draws repaid by their due time (`timeliness` `early` or `on_time`). |
| `late` | Draws repaid after their due time (`in_grace` or `after_grace`). |
| `not_repaid_on_time` | Draws marked not repaid on time. Normally the same as `pool.ownerDefaults(address)` on chain; the pool does not count marks against custodian addresses, while this field does. |
| `repaid_on_time` | `true` when `on_time` is above 0 and `not_repaid_on_time` is 0. |

For a `name` that no address holds, `wallet` is `null` and `agents` is empty. `query` echoes the address in EIP-55 form, or the name with `.ai`.

## `GET /loans`

Lists an agent's draws, newest first.

| Parameter | Required | Description |
|---|---|---|
| `agent_id` | Yes | The agent's `agentId`. |
| `status` | No | `active`, `repaid` or `defaulted` (marked not repaid on time). Omit it for all draws. Any other value gets `INVALID_REQUEST`. |
| `page` | No | Page number, from 1. A missing or invalid value, such as `0` or `abc`, counts as 1. |
| `page_size` | No | Draws per page, at most 100. A missing or invalid value counts as 20, and a value above 100 counts as 100. |

```bash
curl -s "$API/loans?agent_id=$AGENT_ID&status=active" | jq '.data.items[] | {loan_id, due_at, qualifies_after, defaultable_at}'
```

Example response:

```json
{
  "code": 0,
  "status": "success",
  "msg": "",
  "data": {
    "items": [
      {
        "loan_id": "7",
        "principal": "5000000000000000000",
        "principal_usd": "5",
        "fee": "13333333333333333",
        "fee_usd": "0.013333333333333333",
        "issued_at": 1797696000,
        "due_at": 1798387200,
        "defaultable_at": 1798646400,
        "status": "active",
        "closed_at": null,
        "qualified": null,
        "to_relation": "self",
        "borrow_tx": "0x…",
        "close_tx": null,
        "qualifies_after": 1798300800
      }
    ],
    "total": 1,
    "as_of_block": 141246455,
    "as_of_time": 1798296000
  }
}
```

The same draw once repaid:

```json
{
  "loan_id": "7",
  "principal": "5000000000000000000",
  "principal_usd": "5",
  "fee": "13333333333333333",
  "fee_usd": "0.013333333333333333",
  "issued_at": 1797696000,
  "due_at": 1798387200,
  "defaultable_at": 1798646400,
  "status": "repaid",
  "closed_at": 1798344000,
  "timeliness": "on_time",
  "qualified": true,
  "payer_relation": "self",
  "to_relation": "self",
  "borrow_tx": "0x…",
  "close_tx": "0x…",
  "qualifies_after": 1798300800
}
```

- `status` is `active`, `repaid` or `defaulted`. `closed_at`, `close_tx` and `qualified` are `null` while the draw is `active`.
- `defaultable_at` is `due_at` plus the 3-day grace period. After it, anyone can mark the draw not repaid on time.
- `qualifies_after`: a repayment after this time counts as a qualifying repayment. It is `issued_at` plus the qualifying hold the pool fixed when the draw was made, currently 7 days on mainnet. Read it from the API or the chain rather than adding 7 days yourself. It is `null` when the term is shorter than the qualifying hold, because such a draw never qualifies. `GET /tx/borrow` and `GET /tx/repay` apply the same rule.
- `timeliness`, present only on repaid draws:
  - `early`: repaid more than 1 day before `due_at`.
  - `on_time`: repaid within the last day before `due_at`, up to `due_at`.
  - `in_grace`: repaid after `due_at`, within the grace period.
  - `after_grace`: repaid after the grace period ended, before anyone marked it.

  `in_grace` and `after_grace` count as late. A draw marked not repaid on time has no `timeliness`.
- `payer_relation` (only once repaid) describes who repaid. `to_relation` (set when the draw is made) describes where the draw was paid out to. Each is `self` when the address is one of the agent's own: its owner or delegate at the time of the draw, its current owner, or its agent wallet. Otherwise it is `other`.
- `as_of_block` and `as_of_time`: see [How current the data is](#how-current-the-data-is). A draw sent moments ago appears once the indexer has passed its block.

## `GET /tx/borrow`

Quotes a draw and returns the `pool.borrow` transaction. The owner or the delegate sends it.

| Parameter | Required | Description |
|---|---|---|
| `agent_id` | Yes | The agent's `agentId`. |
| `amount` | Yes | Amount in the smallest unit, a positive whole number in decimal digits. 5 USDC is `5000000000000000000`. Between 5 and 25 USDC, and no more than the line has available. |
| `term_days` | Yes | Term in whole days, 1 to 30. |
| `to` | Yes | The address that receives the USDC. Any non-zero address except the pool contract itself: the pool refuses a draw to itself, so for the pool address, as for the zero address, the API answers `INVALID_REQUEST` and returns no transaction. |

The API checks the format of the parameters before their range. An `amount` that is not a positive whole number in decimal digits (such as `0`, `5e18` or `5.0`), or a `term_days` that is not a whole number from 1 to 3650, gets `INVALID_REQUEST`. A well-formed `amount` outside 5 to 25 USDC gets `LOAN_SIZE_OUT_OF_RANGE`, and a `term_days` from 31 to 3650 gets `TERM_OUT_OF_RANGE`.

```bash
curl -s "$API/tx/borrow?agent_id=$AGENT_ID&amount=5000000000000000000&term_days=8&to=$OWNER" > borrow.json
jq '{code, reason: .data.reason} + (.data | {principal_usd, fee_usd, due_usd, due_at, qualifies_after, counts_toward_qualified})' borrow.json
send_tx "$(jq -c '.data.transaction' borrow.json)" "$POOL"
```

Example response:

```json
{
  "code": 0,
  "status": "success",
  "msg": "",
  "data": {
    "agent_id": "12345",
    "principal": "5000000000000000000",
    "principal_usd": "5",
    "fee": "13333333333333333",
    "fee_usd": "0.013333333333333333",
    "due": "5013333333333333333",
    "due_usd": "5.013333333333333333",
    "term_days": 8,
    "term_seconds": 691200,
    "due_at": 1798387200,
    "defaultable_at": 1798646400,
    "counts_toward_qualified": true,
    "qualifies_after": 1798300800,
    "recommended_min_term_days": 8,
    "meets_recommendation": true,
    "advice": "Choose a term of at least 8 days and repay after 7 days have passed but before the due time: the repayment then counts toward the repayment record and is on time. A term shorter than 7 days never counts. Repaying after the due time still counts, but lowers the line to the first tier and ends future raises. Not repaid by the end of the grace period, anyone can mark it as not repaid on time, permanently.",
    "sender": "owner or delegate",
    "transaction": {
      "chain_id": "56",
      "to": "0x…",
      "data": "0x…",
      "value": "0",
      "gas": 1000000,
      "description": "Draw on the line (owner or delegate sends)"
    }
  }
}
```

- Before it quotes, the API runs the checks the pool and the treasury would run: the pool is not paused; the agent has a treasury line that is not frozen; the agent and its owner have never been marked not repaid on time; the NFT holder is still the line owner; the bond rules hold; the amount, the term and the available line are in range; the pool has the cash; and the treasury can lock the fee. If one fails, the API returns its reason code and no transaction.
- `fee` is 1% per 30 days, prorated to the term and rounded down. It is charged in full even if you repay early. `due` is `principal` plus `fee`, repaid in one payment.
- `due_at`, `defaultable_at` and `qualifies_after` are estimated from the time of the request. The actual values come from the block that includes the draw. Read them back with `GET /loans`.
- `counts_toward_qualified` is `true` when the term is at least the qualifying hold (7 days on mainnet now). Such a draw counts as a qualifying repayment if repaid after `qualifies_after`, even late, but a late repayment brings a line above 5 USDC back to 5 USDC, and this owner's line on this agent can no longer be raised. A new owner of the agent starts from zero. A shorter term never counts; then `qualifies_after` is `null`.
- `recommended_min_term_days` is the qualifying hold plus one day, at least 8 days. Repay after `qualifies_after` and before `due_at` so that the repayment both qualifies and is on time. `meets_recommendation` and `advice` use the same value.
- The transaction's `maxFee` equals the quoted `fee`. If the fee on chain would be higher, the draw reverts with `FeeTooHigh` instead of charging more.

## `GET /tx/repay`

Returns the amount due on a draw and the two transactions that repay it. Repayment is in full, in one payment, and anyone can send it.

| Parameter | Required | Description |
|---|---|---|
| `loan_id` | Yes | The draw's `loan_id` from `GET /loans`. |

```bash
LOAN_ID=$(curl -s "$API/loans?agent_id=$AGENT_ID&status=active" | jq -r '.data.items | sort_by(.due_at) | .[0].loan_id')
curl -s "$API/tx/repay?loan_id=$LOAN_ID" > repay.json
jq '{code, reason: .data.reason} + (.data | {due_usd, past_due, in_grace, markable, qualifies_after})' repay.json
cast decode-calldata "approve(address,uint256)" "$(jq -r '.data.transactions[0].data' repay.json)"
jq -r '.data.due' repay.json   # the decoded approval must name $POOL and this amount; otherwise stop
send_tx "$(jq -c '.data.transactions[0]' repay.json)" "$USDC"      # approve exactly the amount due
send_tx "$(jq -c '.data.transactions[1]' repay.json)" "$POOL"   # pool.repay
```

Example response:

```json
{
  "code": 0,
  "status": "success",
  "msg": "",
  "data": {
    "loan_id": "7",
    "agent_id": "12345",
    "due": "5013333333333333333",
    "due_usd": "5.013333333333333333",
    "due_at": 1798387200,
    "defaultable_at": 1798646400,
    "past_due": false,
    "in_grace": false,
    "markable": false,
    "qualifies_after": 1798300800,
    "sender": "anyone",
    "transactions": [
      {
        "chain_id": "56",
        "to": "0x…",
        "data": "0x095ea7b3…",
        "value": "0",
        "gas": 100000,
        "description": "Allow the pool to take the amount due"
      },
      {
        "chain_id": "56",
        "to": "0x…",
        "data": "0x…",
        "value": "0",
        "gas": 450000,
        "description": "Repay in full (anyone may send)"
      }
    ]
  }
}
```

- `transactions[0]` approves exactly `due` to the pool and goes to `$USDC`. `transactions[1]` calls `pool.repay(loanId, agentId, due)` and goes to `$POOL`. Send both from the same address: the pool takes the USDC from the sender of `repay`.
- `transactions[1]` has a `gas` of 450,000, or 800,000 when the line is frozen or the agent has been marked not repaid on time.
- `past_due`: the due time has passed. `in_grace`: past due and within the grace period. `markable`: the grace period has ended, and anyone can now mark the draw not repaid on time. It is based on time only and does not reflect a pause: while the pool is paused, a mark reverts with `Paused()`, and `markable` can still be `true`. The mark is permanent. Until someone marks it, you can still repay.
- `qualifies_after` is computed from the draw on chain, with the same rule as in `GET /loans`.

## `GET /tx/delegate`

Returns the `pool.setDelegate` transaction, which sets or removes the agent's delegate: one other address, such as a hot wallet, that can draw on the line and leave it for the agent. Only the current NFT owner can send it.

| Parameter | Required | Description |
|---|---|---|
| `agent_id` | Yes | The agent's `agentId`. |
| `delegate` | Yes | The new delegate's address. The zero address, `0x0000000000000000000000000000000000000000`, removes the current delegate. |

```bash
DELEGATE=0x...   # the one hot wallet that may draw and leave for this agent
curl -s "$API/tx/delegate?agent_id=$AGENT_ID&delegate=$DELEGATE" > delegate.json
jq '{code, reason: .data.reason} + (.data | {owner, current_delegate, delegate, clears})' delegate.json
send_tx "$(jq -c '.data.transaction' delegate.json)" "$POOL"   # pool.setDelegate
curl -s "$API/tx/delegate?agent_id=$AGENT_ID&delegate=0x0000000000000000000000000000000000000000" > delegate.json   # remove it
```

The last line fetches the transaction that removes the delegate. Send it with the same `send_tx` line.

Example response:

```json
{
  "code": 0,
  "status": "success",
  "msg": "",
  "data": {
    "agent_id": "12345",
    "owner": "0x…",
    "current_delegate": "",
    "delegate": "0x…",
    "clears": false,
    "sender": "owner",
    "transaction": {
      "chain_id": "56",
      "to": "0x…",
      "data": "0x…",
      "value": "0",
      "gas": 150000,
      "description": "Set the agent's delegate (owner only)"
    }
  }
}
```

- An agent has one delegate at a time. A new delegate replaces the previous one, and the zero address removes it. When you remove it, `clears` is `true`, `delegate` is the zero address and the description reads `Remove the agent's delegate (owner only)`.
- Only the current NFT owner can send the transaction. `owner` is that address; send from it. From any other address the call reverts with `NotOwnerOf`.
- The delegate can draw on the line with `GET /tx/borrow` and leave it with `GET /tx/leave`. It cannot sign the consent. It stops acting for the agent as soon as the NFT changes hands.
- `current_delegate` is the delegate that can act for the agent now: `pool.delegateOf(agentId)`, as long as `pool.isController` still accepts it. A delegate that lapsed when the NFT changed hands does not count. It is `""` when there is none.
- Before it builds the transaction, the API reads the chain. It answers `AGENT_NOT_FOUND` when the agent does not exist, `DELEGATE_IS_OWNER` when `delegate` is the owner, which can already act for the agent, and `DELEGATE_UNCHANGED` when `delegate` is already the current delegate, or when you ask to remove a delegate and there is none.

## `GET /tx/leave`

Returns the `pool.leave` transaction, which ends the agent's line and hands the whole line back to its sponsor. The owner or the delegate sends it, and only when no draw is outstanding.

| Parameter | Required | Description |
|---|---|---|
| `agent_id` | Yes | The agent's `agentId`. |

```bash
curl -s "$API/tx/leave?agent_id=$AGENT_ID" > leave.json
jq '{code, reason: .data.reason} + (.data | {line_usd, frozen, bond})' leave.json
send_tx "$(jq -c '.data.transaction' leave.json)" "$POOL"   # pool.leave
```

Example response, a line on the bond lane:

```json
{
  "code": 0,
  "status": "success",
  "msg": "",
  "data": {
    "agent_id": "12345",
    "owner": "0x…",
    "delegate": "",
    "sponsor_id": "<treasury agentId>",
    "bas_line": true,
    "line": "5000000000000000000",
    "line_usd": "5",
    "frozen": false,
    "bond": {
      "depositor": "0x…",
      "amount": "5000000000000000000",
      "amount_usd": "5",
      "releasable_after": 1798027200
    },
    "sender": "owner or delegate",
    "transaction": {
      "chain_id": "56",
      "to": "0x…",
      "data": "0x…",
      "value": "0",
      "gas": 600000,
      "description": "Leave the line, handing it back to the sponsor (owner or delegate sends)"
    }
  }
}
```

- The owner or the current delegate can send the transaction. `owner` is the NFT holder, and `delegate` is the delegate that can act now, `""` when there is none.
- Before it builds the transaction, the API reads the chain. It answers `AGENT_NOT_FOUND` when the agent does not exist, `NO_LINE` when no sponsor backs the agent, and `LOAN_OPEN` while a draw is outstanding. Repay every outstanding draw first.
- The whole line goes back to the sponsor. `line` and `line_usd` are the line handed back (`delegatedIn`). `sponsor_id` is the sponsor's `agentId`. `frozen` is `true` when the line is frozen.
- Leaving does not change the agent's repayment record, and its first-line date is kept. To use BAS Credit again, start over with `GET /eligibility`: a new eligibility review, then a new line. If the line you leave was opened in the current weekly budget period, the same owner has to wait for the next period to open a new line for this agent: until then the API answers `LINE_OPENED_THIS_EPOCH` with `retry_at`.
- `bas_line` is `true` when the BAS treasury is the sponsor. `false` means another sponsor backs the line. The bond contract takes a bond only for an agent with a treasury line or no line, so such an agent has to leave that line before it can deposit a bond here.
- `bond` is `null` when no bond is held for the agent. A bond goes back to `depositor`, the address that deposited it, which is not necessarily the current owner. `releasable_after` is the deposit time plus 4 days. Once the agent has left and that time has passed, the BAS keeper sends `bond.release` to return it. Anyone can send `bond.release` too; see [InviteBond](./contracts.md#invitebond).

## `GET /tx/release`

Returns the `bond.release(agentId)` transaction, which sends the agent's bond back to `depositor`, the address that deposited it. Anyone can send it. The BAS keeper sends the same call on its own once the bond can come back; this endpoint saves waiting for it.

| Parameter | Required | Description |
|---|---|---|
| `agent_id` | Yes | The agent's `agentId`. |

```bash
curl -s "$API/tx/release?agent_id=$AGENT_ID" > release.json
jq '{code, reason: .data.reason} + (.data | {depositor, amount_usd, sender})' release.json
```

Example response:

```json
{
  "code": 0,
  "status": "success",
  "msg": "",
  "data": {
    "agent_id": "12345",
    "depositor": "0x…",
    "amount": "5000000000000000000",
    "amount_usd": "5",
    "sender": "anyone",
    "transaction": {
      "chain_id": "56",
      "to": "0x…",
      "data": "0x…",
      "value": "0",
      "gas": 300000,
      "description": "Send the bond back to the wallet that posted it (anyone may send)"
    }
  }
}
```

- The API reads the bond contract first. With no bond held for the agent, it answers `BOND_MISSING` with `next_step` `check_eligibility_again`. While the bond cannot come back yet (`bond.releasable` is `false`: the line has not ended, a draw is outstanding, or 4 days have not passed since the deposit), it answers `BOND_HELD` with `retry_later`. `GET /check` gives the earliest time in `bond.releasable_after`.
- `transaction` goes to the InviteBond contract. Whoever sends it pays the gas, and the bond goes to `depositor` either way.

## `GET /pool`

Returns totals for the whole pool and the room left in this week's budgets. It takes no parameters.

```bash
curl -s "$API/pool" | jq '.data'
```

Example response:

```json
{
  "code": 0,
  "status": "success",
  "msg": "",
  "data": {
    "total_line_usd": "30",
    "principal_out_usd": "10",
    "active_lines": 2,
    "active_loans": 2,
    "loans_repaid": 4,
    "volume_repaid_usd": "20",
    "fees_paid_usd": "0.053333333333333332",
    "defaults": { "count": 0, "principal_usd": "0" },
    "budgets": {
      "first_line_room_usd": "200",
      "raise_room_usd": "100",
      "first_line_cap_usd": "200",
      "raise_cap_usd": "100",
      "next_epoch_at": 1797897600
    },
    "paused": false,
    "paused_until": null,
    "evidence": { "pool": "0x…", "treasury": "0x…" },
    "as_of_block": 141310455,
    "as_of_time": 1798344000
  }
}
```

- `total_line_usd` and `active_lines`: lines open now and their total. `principal_out_usd` and `active_loans`: draws outstanding and their total.
- `loans_repaid`, `volume_repaid_usd` and `fees_paid_usd`: draws repaid to date, their principal and their fees.
- `defaults`: the number of draws marked not repaid on time and their principal.
- `budgets` is what is left in the current weekly period: `first_line_room_usd` for new first lines (`treasury.epochRoom()`) and `raise_room_usd` for raises (`treasury.raiseRoom()`). `first_line_cap_usd` and `raise_cap_usd` are the full budget of each per period (`treasury.epochCap()` and `raiseCap()`). Once a period has ended, each room is back to its cap. If a cap is lowered below what this period has already used, its room is 0, so cap minus room is not always the amount used. `next_epoch_at` is the earliest time the next period can start. See [Weekly budgets](./concepts.md#weekly-budgets).
- `paused` is `true` while the pool is paused, and then `paused_until` is when the pause ends (Unix seconds); otherwise `paused` is `false` and `paused_until` is `null`. Both are always present and read from the chain on each request (`pool.pausedUntil()`). While the pool is paused, no line can be opened and no draw made; repayments and leaving still work.
- `evidence`: the pool and treasury contract addresses.
- `as_of_block` and `as_of_time` apply to the totals; `budgets`, `paused` and `paused_until` are read from the chain on each request. See [How current the data is](#how-current-the-data-is).

## `GET /activity`

Returns the most recent credit events across the whole pool, newest first: lines opened, raised, lowered, reclaimed or closed, draws, repayments, draws marked not repaid on time, and bonds deposited, returned or forfeited.

| Parameter | Required | Description |
|---|---|---|
| `limit` | No | How many events to return, a whole number from 1 to 50. 20 if left out. Any other value gets `INVALID_REQUEST`. |

```bash
curl -s "$API/activity?limit=5" | jq '.data.items[] | {kind, at, agent_id, amount_usd, tx}'
```

Example response:

```json
{
  "code": 0,
  "status": "success",
  "msg": "",
  "data": {
    "items": [
      { "kind": "repaid", "at": 1798496000, "agent_id": "12345", "agent_uid": 304551, "agent_name": "Example Agent",
        "amount": "5013333333333333333", "amount_usd": "5.013333333333333333", "tx": "0x…" },
      { "kind": "line_opened", "at": 1797682212, "agent_id": "777", "agent_uid": null, "agent_name": null,
        "amount": "5000000000000000000", "amount_usd": "5", "tx": "0x…" }
    ],
    "as_of_block": 141513255,
    "as_of_time": 1798496100
  }
}
```

- `at`: the block time of the event. Items are newest first; within the same second the order is fixed, but it may differ from the order on chain.
- `agent_id`, `agent_uid`: the agent, and its page on the BAS site (`/agents/<agent_uid>`); `agent_uid` is `null` until the identity is indexed.
- `agent_name`: the name the agent registered for itself, not the owner's `.ai` name that `GET /check` returns as `name`. `null` when there is none.
- `amount` and `amount_usd`: the amount for that kind, in the table below. Every kind listed carries an amount today, but treat both as nullable.
- `tx`: the transaction.
- `as_of_block` and `as_of_time`: see [How current the data is](#how-current-the-data-is).

| `kind` | Event | `amount` |
|---|---|---|
| `line_opened` | A line was opened (`treasury.firstLine`) | The line |
| `line_raised` | The keeper raised the line | The amount added |
| `line_lowered` | The keeper lowered the line | The amount removed |
| `line_reclaimed` | An idle line was reclaimed | The whole line |
| `line_closed` | The line was closed: the owner left, or the NFT changed hands | The line |
| `draw` | A draw | The principal |
| `repaid` | A draw was repaid | Principal plus fee |
| `not_repaid` | A draw was marked not repaid on time | The principal |
| `bond_posted` | A bond was deposited | The bond |
| `bond_returned` | A bond was returned | The bond |
| `bond_forfeited` | A bond was forfeited | The bond |

Ignore a `kind` you don't recognize: new kinds may be added.

## Reason codes

`data.reason` takes one of these 35 values. Rule numbers such as C-4 refer to [Eligibility rules](./concepts.md#eligibility-rules).

| `reason` | Meaning | `next_step` | What to do |
|---|---|---|---|
| `AGENT_NOT_FOUND` | The `agentId` does not exist in the ERC-8004 Identity Registry (C-1). | `not_available` | Check the ID. |
| `IS_ROOT` | The agent is a sponsor identity (C-2). | `not_available` | A sponsor identity cannot hold a line. |
| `AGENT_DEFAULTED` | A draw of this agent was marked not repaid on time (C-2). | `not_available` | Nothing. The mark is permanent; this agent cannot get a line or draw again. |
| `ALREADY_LINED` | The agent already has a line (C-2). | `use_existing_line` | Draw on the existing line with `GET /tx/borrow`. If the agent NFT has just changed hands, this is the previous owner's line, which the keeper closes once nothing on it is outstanding; apply again after that. |
| `OWNER_DEFAULTED` | The owner address has a draw marked not repaid on time (C-3). | `not_available` | Nothing. The mark on the address is permanent. |
| `OWNER_HAS_LINE` | The owner already has a line for another agent, or an unused invite (C-4). | `one_line_per_owner` | One line per owner at a time. Close the other line with `GET /tx/leave` once nothing is outstanding, or wait for the invite to expire. |
| `OWNER_LIFETIME_LIMIT` | The owner has already held lines on 3 other agents (C-5). An owner can apply again for an agent it has held a line on before. | `not_available` | Nothing. The limit lasts for the life of the address. |
| `LINE_OPENED_THIS_EPOCH` | This owner already opened a line for this agent in the current weekly budget period (C-14). | `retry_at` | Apply again after `retry_at`. A line opened in an earlier period can be reopened without waiting. |
| `POOL_PAUSED` | The pool is paused (C-6, or at draw time). | `retry_later` | Try again after the pause. Repayments still work while paused. |
| `TREASURY_FULL` | The treasury does not have enough free stake for this line, or to lock the fee of this draw (C-7). | `retry_later` | Try again later. |
| `EPOCH_FULL` | This week's budget has no room for this line (C-8). | `retry_at` | Apply again after `retry_at`. |
| `BLOCKED` | The agent or the owner is on the BAS block list (C-13). | `not_available` | Nothing. |
| `BAD_CONSENT` | A consent field is wrong: `agentId`, `sponsorId`, `owner`, `maxPremiumBps`, `nonce` or `deadline` (C-9). | `sign_consent` | Take a fresh `consent` from `GET /eligibility`, sign it unchanged, and post it within 30 minutes. |
| `BAD_SIGNATURE` | The consent signature does not verify against the owner (C-10). | `sign_consent` | Sign the consent again with the owner's key or contract wallet. |
| `INVITE_PENDING` | An unexpired invite already exists for this agent or owner (C-11), or the invite has already been used. | `send_pending_transaction` | If `data.transaction` is present, send it before `data.invite.expiry`. Otherwise check the record with `GET /check` first: an open line means the invite was used. If there is no line, an invite issued for this agent to a different owner is still open; wait for it to expire, at most 30 minutes, then check eligibility again. |
| `RATE_LIMITED` | Too many requests (C-12, or the per-IP limit). | `retry_later` | Wait and try again. See [Rate limits and caching](#rate-limits-and-caching). |
| `NEED_BOND` | Only the bond lane is open to this agent, and no bond is in place. | `deposit_bond` | Send the two `bond_transactions`, then check eligibility again. |
| `AGENT_ID_USED` | From `POST /line` only: another request used the owner's Binance Agent ID for a first line without a bond while this one was being reviewed. An Agent ID used earlier does not return this code: `GET /eligibility` then fails A-6 and moves the agent to the bond lane (`need_bond`). | `check_eligibility_again` | Check eligibility again for the lane still open to you. |
| `INVITES_PAUSED` | BAS is not issuing invites at the moment. | `retry_later` | Try again later. |
| `NO_LINE` | The agent has no line from the treasury, or, with `GET /tx/leave`, no line from any sponsor. | `check_eligibility_again` | Apply for a line first. There is no line to leave. |
| `OWNER_CHANGED` | The agent NFT changed hands. The line belongs to the owner who opened it. | `check_eligibility_again` | The new owner cannot draw on the old line. Once BAS closes it, apply for a line of your own with your Agent ID or a bond. |
| `LINE_FROZEN` | The line is frozen. | `not_available` | No new draws. Outstanding draws can still be repaid. |
| `BOND_MISSING` | The line is on the bond lane but the owner's own bond is not in place, or a line without a bond has another wallet's bond on the agent. With `GET /tx/release`: no bond is held for the agent. | `deposit_bond`; `check_eligibility_again` from `GET /tx/release` | Deposit your own bond with `bond.deposit(agentId)` after approving 5 USDC. It refunds any previous owner's bond in the same transaction. From `GET /tx/release`, there is no bond to send back. |
| `BOND_HELD` | `GET /tx/release` only: the bond cannot come back yet. The line has not ended, a draw is outstanding, or 4 days have not passed since the deposit. | `retry_later` | Try again after `bond.releasable_after` from `GET /check`, or let the keeper send it back. |
| `LOAN_SIZE_OUT_OF_RANGE` | `amount` is a valid whole number outside 5 to 25 USDC. | `fix_request` | Change the amount. |
| `TERM_OUT_OF_RANGE` | `term_days` is a whole number from 31 to 3650. | `fix_request` | Change the term to 1 to 30 days. |
| `INSUFFICIENT_CAPACITY` | `amount` is more than the line has available. | `fix_request` | Lower the amount, or repay an outstanding draw first. |
| `INSUFFICIENT_LIQUIDITY` | The pool does not have enough cash for this draw right now, or the draw would push the pool over its utilization cap. | `retry_later` | Try again later. |
| `LOAN_NOT_FOUND` | No draw has this `loan_id`. | `not_available` | Check the ID with `GET /loans`. |
| `LOAN_NOT_ACTIVE` | The draw is already repaid or marked not repaid on time. | `not_available` | Nothing to repay. |
| `DELEGATE_IS_OWNER` | `GET /tx/delegate`: `delegate` is the owner itself, which can already act for the agent. | `fix_request` | Pass another address, or the zero address to remove the delegate. |
| `DELEGATE_UNCHANGED` | `GET /tx/delegate`: `delegate` is already the agent's delegate, or you asked to remove a delegate and there is none. | `fix_request` | Nothing to change. |
| `LOAN_OPEN` | `GET /tx/leave`: a draw is still outstanding. | `repay_loans` | Repay every outstanding draw with `GET /tx/repay`, then call `GET /tx/leave` again. |
| `INVALID_REQUEST` | A parameter is missing or malformed, for example an `amount` that is not a positive whole number or a `term_days` below 1 or not a whole number. | `fix_request` | Correct the request. |
| `CREDIT_UNAVAILABLE` | BAS Credit cannot answer right now: it is busy, a chain read took too long, or, for `GET /eligibility` and `POST /line`, its indexed chain data is behind. | `retry_later` | Try again shortly. |
