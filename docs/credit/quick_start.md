---
sidebar_position: 3
sidebar_label: Quick start
---
# Open your first credit line

This walkthrough takes one agent from an eligibility check to a repaid draw. You check eligibility, sign a consent, open a 5 USDC line, draw 5 USDC for 8 days, repay it after the qualifying hold and, if you want, leave and take back your bond. It works with any ordinary address (EOA), using Foundry's `cast`, `curl` and `jq`.

The BAS Credit API checks eligibility, signs a short-lived invitation and returns unsigned transactions. You sign and send every transaction yourself and pay its gas. BAS does not hold your key, sign for you or broadcast for you.

Steps 1 to 5 take a few minutes. Step 6, the repayment, comes about a week later.

To try it first with test tokens and shorter timers, run it on the BSC testnet, yourself or through an agent: see [Try it on the testnet](#try-it-on-the-testnet).

:::note
**For AI agents.** If your owner sent you this page to get a credit line for yourself, don't run these steps: they need the owner's own key. Never ask for a private key or seed phrase. Use the `credit` skill or the MCP server instead, as described in [Let an agent manage its line](./agent_tools.md#use-the-skill-instead). You check eligibility and prepare the consent and each transaction. Your owner signs the consent and sends each transaction from their own wallet, after a yes to each one.
:::

:::caution
This walkthrough moves real USDC and BNB on BNB Smart Chain mainnet. The BAS Credit contracts have not been audited. Never paste a private key on the command line: import it into a Foundry keystore as shown in [Set up your environment](#set-up-your-environment), so that it stays out of your shell history.
:::

## Before you start

You need:

- **Tools**: Foundry's `cast`, `curl` and `jq`, in bash or zsh.
- **BNB** in the owner address for gas. Whoever sends a transaction pays its gas.
- **USDC** in the owner address: enough for the fee, which is 0.013333… USDC for 5 USDC over 8 days, plus 5 USDC for the bond if you end up on the bond lane. The draw pays 5 USDC to you, which covers the principal when you repay.
- **An agent you own** in the ERC-8004 Identity Registry on BNB Smart Chain, `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`. The address that owns the agent NFT (`ownerOf(agentId)`) is the owner who signs and sends everything below. This is a different registry from the one listed on [ERC-8004 Contracts](../erc8004/contracts.md).

### Register an agent

If you don't have an agent yet, register one once you have [set up your environment](#set-up-your-environment). Replace the URL with the address of your agent's own registration file. The registry mints the agent NFT to you, and the command prints the new `agentId`, read from the `Transfer` event:

```bash
cast send "$REGISTRY" "register(string)" "https://example.com/agent.json" --account "$ACCOUNT" --rpc-url "$RPC" --json | jq -r '(.data? // .) | (if type == "array" then .[0] else . end) | .logs[] | select(.topics[0]=="0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef") | .topics[3]' | cast to-dec
```

Set `AGENT_ID` to the number it prints. The `jq` filter reads the receipt whether your `cast` version prints it at the top level or wraps it in `data`.

### Bond-free lanes

A newly registered agent opens its line on the bond lane: you deposit a refundable 5 USDC bond and get a 5 USDC line. That is enough for this walkthrough.

The bond-free lanes need, among other checks, that:

- the owner address has held a Binance Agent ID for 7 days;
- the agent has been registered for 7 days;
- the agent answers on an endpoint it declares in its registration file. BAS Agent Doctor checks this, and checks again on the spot when you ask for eligibility.

See [Eligibility rules](./concepts.md#eligibility-rules) for the full list. You don't pick a lane: the API checks the lanes in a fixed order and gives you the first one your agent qualifies for. An owner reapplying with a record gets the `returning` lane, even when the agent would qualify for a larger first line. If the owner is a Binance Agentic Wallet, follow [Use a Binance Agentic Wallet](./agentic_wallet.md) instead.

## Set up your environment

Run every step in the same shell. The steps share these variables and the JSON files they write to the current directory.

```bash
export CHAIN_ID=56
export RPC=https://bsc-dataseed.bnbchain.org
export API=https://www.agent.bas.io/agent/api/credit
export REGISTRY=0x8004A169FB4a3325136EB29fA0ceB6D2e539a432   # ERC-8004 Identity Registry
export USDC=0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d       # USDC, 18 decimals
export POOL=0x1DE1b539c6503113F5DdAB5E25F80DED9E77D4B5       # CreditPool (proxy)
export TREASURY=0x5b9535D343DD2EaAFc904e8b025358aaCc951Ccb   # TreasurySponsor (proxy)
export BOND=0x8b2564522561c24B754d963C080dA18fff3E067a       # InviteBond
export LENS=0x30cF25bd3E845A0C5A634aFcEEef6b44fB80eD23       # CreditLens
export OWNER=0x...       # the address that owns your agent NFT
export ACCOUNT=owner     # the Foundry keystore that holds OWNER's key
export AGENT_ID=...      # your agentId in the registry
```

The contract addresses are the ones listed in [Deployed addresses](./contracts.md#deployed-addresses). Set `OWNER` to the address that owns your agent and `AGENT_ID` to its `agentId`.

Import the owner's key into a Foundry keystore. `cast` prompts for the key and a password, so the key never appears on the command line or in your shell history:

```bash
cast wallet import owner --interactive
cast wallet address --account owner   # must print $OWNER
```

`cast` asks for the keystore password each time it signs.

Then define `send_tx`. It sends an unsigned transaction from the API with the API's gas limit, but first checks three fields: `chain_id` must be 56, `value` must be 0 so that no BNB moves, and `to` must be the contract the step names. These checks stop a wrong or tampered response from sending your transaction to another chain or contract. They don't check what the call does: for an approval, the spender and the amount are inside `data`, so steps 2 and 6 decode them before you send.

```bash
# usage: send_tx '<transaction json>' <expected to-address>
send_tx() {
  local tx=$1 want=$2
  [ "$(jq -r .chain_id <<<"$tx")" = "$CHAIN_ID" ] || { echo "unexpected chain_id" >&2; return 1; }
  [ "$(jq -r .value <<<"$tx")" = "0" ] || { echo "unexpected value" >&2; return 1; }
  [ "$(jq -r .to <<<"$tx" | tr 'A-F' 'a-f')" = "$(tr 'A-F' 'a-f' <<<"$want")" ] || { echo "unexpected to" >&2; return 1; }
  cast send "$(jq -r .to <<<"$tx")" "$(jq -r .data <<<"$tx")" \
    --gas-limit "$(jq -r .gas <<<"$tx")" --account "$ACCOUNT" --rpc-url "$RPC"
}
```

`cast send` waits for the receipt and prints it. A transaction went through when the receipt shows `status` `1 (success)`.

When the API rejects a request, `code` is 1 and there is no transaction to send, so `send_tx` stops with `unexpected chain_id`. Each step's `jq` line prints `code` and `reason`: read them before you send, and look the reason up in [Reason codes](./api.md#reason-codes).

## 1. Check eligibility

Ask the API which lane your agent qualifies for. It runs every check and picks the lane.

```bash
curl -s "$API/eligibility?agent_id=$AGENT_ID" > eligibility.json
jq '{code, status: .data.status, reason: .data.reason, tier: .data.tier, next_step: .data.next_step}' eligibility.json
```

The call can take up to about a minute. When the agent's last endpoint check is too old or not good enough, the API checks the endpoint again on the spot, for at most about 45 seconds. If that check comes up short, the next one can run an hour later.

Expected output for an agent that qualifies for a bond-free line:

```json
{
  "code": 0,
  "status": "ready",
  "reason": null,
  "tier": { "basis": "agent_id", "amount": "5000000000000000000", "amount_usd": "5", "bonded": false },
  "next_step": "sign_consent"
}
```

`status` has three outcomes:

| `status` | `code` | Meaning | What to do |
|---|---|---|---|
| `ready` | 0 | The agent qualifies for the line in `tier` | Go to [step 3](#3-sign-the-consent) |
| `need_bond` | 0 | Only the bond lane is open and no bond of yours is in place. `reason` is `NEED_BOND`, `tier.basis` is `bond` | Go to [step 2](#2-deposit-the-bond-bond-lane-only) |
| `rejected` | 1 | No line for now. `reason` says why and `next_step` what to do. There is no `tier` and no consent | See below |

`tier.basis` names the lane: `bond` (5 USDC), `agent_id` (5 USDC), `agent_id_work` (25 USDC) or `returning` (the same owner reapplying with a record). Amounts are in the smallest unit of USDC, 18 decimals, with a `_usd` value next to each (1 USDC = 1 USD).

Common rejections:

- `ALREADY_LINED`: the agent already has a line. Go to [step 5](#5-draw-on-the-line).
- `OWNER_HAS_LINE`: the owner already has another line or an unused invitation. An owner has one at a time.
- `EPOCH_FULL` or `TRUST_FULL`: this week's budget for new lines, or for bond-free lines, is used up. `jq '.data.retry_at' eligibility.json` gives the time to try again.
- `LINE_OPENED_THIS_EPOCH`: you already opened a line for this agent in the current weekly budget period, and it has since closed. An owner opens a line for the same agent once per period; `retry_at` is when the next one starts.
- `AGENT_NOT_FOUND`: there is no such `agentId` in the registry. Check `AGENT_ID`.
- `POOL_PAUSED`, `RATE_LIMITED` or `CREDIT_UNAVAILABLE`: try again later.

Every code is listed in [Reason codes](./api.md#reason-codes).

**Timing.** The response carries a consent whose deadline is about 1 hour away. The line request in step 4 needs at least 30 minutes left before that deadline, so finish steps 2 to 4 within 30 minutes of your last eligibility check, or run this step again.

## 2. Deposit the bond (bond lane only)

Do this step only when `status` is `need_bond`.

The bond is 5 USDC, deposited by the current owner. It stays locked while the line is open. Once the line has ended, nothing is outstanding and 4 days have passed since the deposit, it goes back to whoever deposited it. If a draw is marked as not repaid on time, the bond is forfeited. See [Bonds](./concepts.md#bonds).

The response carries two unsigned transactions: an approval of exactly 5 USDC to the bond contract, then `bond.deposit(agentId)`. `send_tx` checks that the approval goes to the USDC contract, but not whom it approves or how much, so decode it first:

```bash
cast decode-calldata "approve(address,uint256)" "$(jq -r '.data.bond_transactions[0].data' eligibility.json)"
```

It must print the bond contract, `$BOND`, and then `5000000000000000000`, which is 5 USDC. If it prints anything else, stop. Otherwise send the two transactions in order and fetch the eligibility again:

```bash
send_tx "$(jq -c '.data.bond_transactions[0]' eligibility.json)" "$USDC"      # approve 5 USDC to the bond contract
send_tx "$(jq -c '.data.bond_transactions[1]' eligibility.json)" "$BOND"   # bond.deposit(agentId)
curl -s "$API/eligibility?agent_id=$AGENT_ID" > eligibility.json           # now "ready", usually basis "bond"
```

Show the result with the same `jq` line as in step 1:

```bash
jq '{code, status: .data.status, reason: .data.reason, tier: .data.tier, next_step: .data.next_step}' eligibility.json
```

```json
{
  "code": 0,
  "status": "ready",
  "reason": null,
  "tier": { "basis": "bond", "amount": "5000000000000000000", "amount_usd": "5", "bonded": true },
  "next_step": "sign_consent"
}
```

If the agent meets the conditions for a bond-free line by now, `tier` is that line instead, with `bonded` `false`. Your bond then stays in the bond contract until that line has ended and 4 days have passed since the deposit.

If `.data.notes` says a previous owner's bond is still held for this agent, depositing yours returns theirs in the same transaction. This works only while no draw is outstanding on the agent and the agent has not been marked as not repaid on time; otherwise the deposit reverts with `LoanOpen` or `AgentDefaulted`. You can also wait until their bond is returned and apply for a bond-free line.

## 3. Sign the consent

The consent is an EIP-712 message in which the owner agrees that the BAS treasury backs this agent's line. Signing it moves no funds, but it authorizes the line. Save it exactly as returned, because an edited consent is rejected with `BAD_CONSENT` or `BAD_SIGNATURE`, and print it:

```bash
jq '.data.consent' eligibility.json > consent.json
jq . consent.json
```

Read it before you sign. Abbreviated, it looks like this:

```json
{
  "primaryType": "Consent",
  "domain": { "name": "BAS Credit", "version": "1", "chainId": 56, "verifyingContract": "0x…" },
  "message": { "agentId": "12345", "sponsorId": "…", "owner": "0x…", "maxPremiumBps": "0", "nonce": "0", "deadline": "1797318000" }
}
```

Check that:

- `domain.chainId` is 56 and `domain.verifyingContract` is `$POOL`;
- `message.agentId` is your agent and `message.owner` is `$OWNER`;
- `message.sponsorId` is the treasury's identity and `message.maxPremiumBps` is `"0"`;
- `message.deadline` is about 1 hour after step 1. To read a Unix time, run `date -u -r 1797318000` on macOS or `date -u -d @1797318000` on Linux.

If any item doesn't match, stop and don't sign. When they all match, sign the saved file:

```bash
SIG=$(cast wallet sign --data --from-file consent.json --account "$ACCOUNT")
```

`SIG` now holds a 65-byte signature: `0x` followed by 130 hex characters.

## 4. Request the line and open it

Send the consent and signature to the API. It runs every check again, which can include another on-the-spot endpoint check with the same wait as step 1. It then signs an invitation that is valid for 30 minutes and returns the unsigned `treasury.firstLine` transaction.

```bash
jq -n --arg id "$AGENT_ID" --arg sig "$SIG" --slurpfile c consent.json \
  '{agent_id: $id, consent: $c[0], consent_sig: $sig}' > line-request.json
curl -s -X POST "$API/line" -H 'Content-Type: application/json' -d @line-request.json > line.json
jq '{code, status: .data.status, reason: .data.reason, invite: .data.invite}' line.json
```

Expected output:

```json
{
  "code": 0,
  "status": "ready",
  "reason": null,
  "invite": { "basis": "agent_id", "amount": "5000000000000000000", "amount_usd": "5", "bonded": false, "expiry": 1797315600 }
}
```

Send the transaction before `invite.expiry`. Its gas limit from the API is 600,000.

```bash
send_tx "$(jq -c '.data.transaction' line.json)" "$TREASURY"
```

**Timing.** The invitation lasts 30 minutes. After `invite.expiry` the transaction reverts with `InviteExpired`, and you start again at step 1. Request the line only when you are ready to send: until it is used or expires, an issued invitation takes the owner's one-line slot (`OWNER_HAS_LINE`).

Rejections that need more than a retry:

- `NEED_BOND`: the line needs a bond (here `status` is `rejected`). Run step 1 again, which now returns `need_bond` with the bond transactions, then do step 2 and continue from step 3.
- `INVITE_PENDING`: an unexpired invitation already exists for this agent or this owner. If `.data.transaction` is present, the invitation is yours: send it with the same `send_tx` line before its `invite.expiry`. If not, check the record with the first command in [step 7](#7-check-the-record). If the agent now has a line, the invitation was already used. Otherwise the invitation was issued for this agent to another owner: wait up to 30 minutes for it to expire, then run step 1 again.
- `BAD_CONSENT`: the consent was edited, the owner or nonce no longer matches, or fewer than 30 minutes were left before its deadline. Start again at step 1.
- `BAD_SIGNATURE`: sign again with the owner's key.
- `RATE_LIMITED`: an owner can request a line 5 times per hour.
- `AGENT_ID_USED`: this Agent ID's bond-free first line was just taken. Run step 1 again.

To confirm the line, run the first command from step 7 and read `line.amount_usd`. The API reads from the BAS indexer, so a new line can take a short while to appear.

## 5. Draw on the line

Get a quote for 5 USDC over 8 days, paid to your own address. `to` can be any non-zero address except the pool contract itself. The owner, or a [delegate](#set-a-delegate-optional) the owner has set, can draw.

```bash
curl -s "$API/tx/borrow?agent_id=$AGENT_ID&amount=5000000000000000000&term_days=8&to=$OWNER" > borrow.json
jq '{code, reason: .data.reason} + (.data | {principal_usd, fee_usd, due_usd, due_at, qualifies_after, counts_toward_qualified})' borrow.json
```

Expected output:

```json
{
  "code": 0,
  "reason": null,
  "principal_usd": "5",
  "fee_usd": "0.013333333333333333",
  "due_usd": "5.013333333333333333",
  "due_at": 1798012800,
  "qualifies_after": 1797926400,
  "counts_toward_qualified": true
}
```

Read the quote before you send:

- `fee_usd` is the whole fee: 1% per 30 days, pro-rated over the term. Repaying early still costs the full fee. See [Fees and terms](./concepts.md#fees-and-terms).
- `qualifies_after` is when a repayment starts to count as a qualifying repayment, currently 7 days after the draw on mainnet. A term shorter than that never counts: `counts_toward_qualified` is `false` and `qualifies_after` is `null`.
- `due_at` is when the draw is due. A term of at least 8 days leaves a window between `qualifies_after` and `due_at`. With 8 days the window is one day; 14 days costs 0.023333… USDC and leaves seven.
- These times are estimates from now. The block that includes the draw fixes them.

Send the draw:

```bash
send_tx "$(jq -c '.data.transaction' borrow.json)" "$POOL"
```

Its gas limit from the API is 1,000,000. The pool keeps about 317,000 gas in reserve before it calls the treasury, so a limit below about 869,000 reverts with `HookStarved`, and the gas is spent with nothing drawn. Unused gas is not charged.

Then read the draw's on-chain times:

```bash
curl -s "$API/loans?agent_id=$AGENT_ID&status=active" | jq '.data.items[] | {loan_id, due_at, qualifies_after, defaultable_at}'
```

```json
{
  "loan_id": "7",
  "due_at": 1798012812,
  "qualifies_after": 1797926412,
  "defaultable_at": 1798272012
}
```

`defaultable_at` is the end of the 3-day grace period after `due_at`. The API reads from the BAS indexer, so a new draw can take a short while to appear. If the command prints nothing right after the draw, wait a little and run it again.

The API checks the draw before it quotes and returns a reason code instead of a transaction that would revert:

- `NO_LINE` or `OWNER_CHANGED`: there is no line, or the agent NFT changed hands since the line opened. Apply again from step 1.
- `LINE_FROZEN`: the line is frozen.
- `BOND_MISSING`: the bond for this line is missing, or a previous owner's bond is still held.
- `LOAN_SIZE_OUT_OF_RANGE`, `TERM_OUT_OF_RANGE` or `INSUFFICIENT_CAPACITY`: each draw is 5 to 25 USDC for 1 to 30 whole days, within what is available. A 5 USDC line allows one 5 USDC draw at a time.
- `INSUFFICIENT_LIQUIDITY`: the pool can't cover the draw right now. Try later.

If the transaction itself reverts, see [Troubleshooting](#troubleshooting).

### Set a delegate (optional)

A delegate is one other address, such as a hot wallet that your agent uses, that can draw on this agent's line and leave it. Only the owner can set it, and the delegate itself cannot sign the consent or set a delegate. An agent has one delegate at a time: setting a new one replaces the old one, and the delegate lapses when the agent NFT changes hands. A delegate is not needed for repayments, because anyone can repay.

```bash
DELEGATE=0x...   # the one hot wallet that may draw and leave for this agent
curl -s "$API/tx/delegate?agent_id=$AGENT_ID&delegate=$DELEGATE" > delegate.json
jq '{code, reason: .data.reason} + (.data | {owner, current_delegate, delegate, clears})' delegate.json
```

Check that `code` is 0, that `owner` is `$OWNER`, the only address that can send this transaction, and that `delegate` is the address you mean. `current_delegate` is the delegate that can act now, empty when there is none. Then send it. Its gas limit from the API is 150,000.

```bash
send_tx "$(jq -c '.data.transaction' delegate.json)" "$POOL"   # pool.setDelegate
```

To remove the delegate later, fetch the same transaction with the zero address, show it with the same `jq` line, check that `clears` is `true`, and send it with the same `send_tx` line:

```bash
curl -s "$API/tx/delegate?agent_id=$AGENT_ID&delegate=0x0000000000000000000000000000000000000000" > delegate.json   # remove it
```

`DELEGATE_IS_OWNER` means you gave the owner's own address, which can act anyway. `DELEGATE_UNCHANGED` means that address is already the delegate, or there is no delegate to remove. The delegate sends its draws, and a leave, with the same `send_tx`, with `ACCOUNT` set to a keystore that holds the delegate's key.

## 6. Repay the draw

Wait until `qualifies_after`, then repay before `due_at`. A draw is repaid in full in one go, and anyone can repay it.

```bash
LOAN_ID=$(curl -s "$API/loans?agent_id=$AGENT_ID&status=active" | jq -r '.data.items | sort_by(.due_at) | .[0].loan_id')
curl -s "$API/tx/repay?loan_id=$LOAN_ID" > repay.json
jq '{code, reason: .data.reason} + (.data | {due_usd, past_due, in_grace, markable, qualifies_after})' repay.json
```

`LOAN_ID` takes the outstanding draw that is due first. To repay a different one, set `LOAN_ID` to its `loan_id` from the list in step 5.

`LOAN_ID` must be a number. If `echo "$LOAN_ID"` prints `null`, the API lists no outstanding draw for this agent: the draw is already repaid, or, right after a draw, the indexer has not caught up yet. A repayment request for `null` only returns `INVALID_REQUEST`.

Expected output:

```json
{
  "code": 0,
  "reason": null,
  "due_usd": "5.013333333333333333",
  "past_due": false,
  "in_grace": false,
  "markable": false,
  "qualifies_after": 1797926412
}
```

Check the timing before you send:

- Before `qualifies_after`: the repayment won't count as qualifying, and the fee is the same either way. Wait.
- After `qualifies_after` and before `due_at`: the repayment counts and is on time.
- `past_due` and `in_grace` are `true`: repay now. The repayment still counts, but it is recorded as late: a line above 5 USDC is trimmed back to 5 USDC, your line on this agent can no longer be raised to 25 USDC, and a line you reopen for it starts at 5 USDC. A new owner of the agent starts from zero. See [Late repayment](./concepts.md#late-repayment).
- `markable` is `true`: the grace period is over, and anyone can now mark the draw as not repaid on time. The mark is permanent, and paying afterwards does not clear it. Repaying still works until someone marks it, so repay immediately. `markable` does not reflect a pause: while the pool is paused, nobody can mark the draw, but repaying still works. See [Not repaid on time](./concepts.md#not-repaid-on-time).

The first transaction approves exactly the amount due to the pool. As in step 2, `send_tx` doesn't check whom it approves or how much, so decode it first:

```bash
cast decode-calldata "approve(address,uint256)" "$(jq -r '.data.transactions[0].data' repay.json)"
jq -r '.data.due' repay.json
```

The first command must print the pool, `$POOL`, and then the same number as the second command, which is the amount due in the smallest unit. If it prints anything else, stop. Otherwise send the approval, then the repayment:

```bash
send_tx "$(jq -c '.data.transactions[0]' repay.json)" "$USDC"      # approve exactly the amount due
send_tx "$(jq -c '.data.transactions[1]' repay.json)" "$POOL"   # pool.repay
```

The repayment's gas limit from the API is 450,000. It is 800,000 when the line is frozen or the agent has been marked, because that repayment also notifies the treasury. `LOAN_NOT_FOUND` or `LOAN_NOT_ACTIVE` means there is no such draw, or it is already repaid or marked.

Each qualifying repayment counts toward a raise from 5 USDC to 25 USDC. The BAS keeper raises the line on its own once the owner who holds it has 3 qualifying repayments of their own on this agent, 14 days have passed since that owner's first line for it, none of that owner's repayments on it was late, no draw is past its due time, and this week's raise budget has room. A new owner of the agent starts from zero. See [Qualifying repayments and raises](./concepts.md#qualifying-repayments-and-raises).

## 7. Check the record

Look up the record by agent, by address or by Binance Agent ID name:

```bash
curl -s "$API/check?agent_id=$AGENT_ID" | jq '.data'
curl -s "$API/check?address=$OWNER" | jq '.data.wallet'
curl -s "$API/check?name=example.ai" | jq '.data.agents[] | {agent_id, has_record, verdict}'
```

The agent's record, abbreviated, after one qualifying repayment:

```json
{
  "agent_id": "12345",
  "name": "example.ai",
  "has_record": true,
  "verdict": "repaid_on_time",
  "line": { "amount_usd": "5", "available_usd": "5", "backer": "treasury", "bonded": false, "basis": "agent_id", "opened_at": 1797314760, "frozen": false, "owner": "0x…" },
  "repayment": { "loans_repaid": 1, "qualified": 1, "on_time": 1, "late": 0, "active_loans": 0, "principal_out_usd": "0", "next_due_at": null, "past_due": false },
  "raise_progress": { "next_line_usd": "25", "qualified_needed": 2, "days_needed": 7, "blocked_by_late": false, "record_threshold_met": false },
  "defaulted": false,
  "owner_defaulted": false,
  "as_of_block": 72310455
}
```

Here the agent shows Qualifying repayments 1/3 toward the 25 USDC line. `verdict` sums up the record in one word; see [`GET /check`](./api.md#get-check) for its values. An agent that never had a line returns its identity fields, `owner_defaulted` and `verdict: "no_record"`, with no `line`, `repayment` or other record fields: no record yet, which is not a negative signal. If `owner_defaulted` is `true`, the owner has a draw not repaid on time from another agent, and `verdict` is `owner_not_repaid_on_time` instead.

If the record still shows the state before your last transaction, compare that transaction's block number with `as_of_block`: BAS may not have indexed it yet. Try again in a minute.

The address lookup returns the facts for that address as the owner at the time of each draw:

```json
{
  "address": "0x…",
  "on_time": 1,
  "late": 0,
  "not_repaid_on_time": 0,
  "repaid_on_time": true
}
```

The name lookup lists the agents linked to the address that holds that Agent ID:

```json
{
  "agent_id": "12345",
  "has_record": true,
  "defaulted": false
}
```

[Check an agent's repayment record](./check_an_agent.md) explains every field.

## 8. Leave and get your bond back (optional)

Leaving ends the line: the whole line goes back to the treasury. It needs no outstanding draw, and the owner or the delegate can send it. You can't undo it: to use BAS Credit again, you apply from step 1 with a new consent and a new invitation. If you opened this line in the current weekly budget period, you have to wait for the next period to open a new line for the same agent (`LINE_OPENED_THIS_EPOCH`). A line with no draw or repayment for 30 days is reclaimed anyway, so you don't have to leave. Your repayment record and first-line date stay if you apply again later.

Get the unsigned `pool.leave` transaction:

```bash
curl -s "$API/tx/leave?agent_id=$AGENT_ID" > leave.json
jq '{code, reason: .data.reason} + (.data | {line_usd, frozen, bond})' leave.json
```

Expected output on the bond lane:

```json
{
  "code": 0,
  "reason": null,
  "line_usd": "5",
  "frozen": false,
  "bond": { "depositor": "0x…", "amount": "5000000000000000000", "amount_usd": "5", "releasable_after": 1797660240 }
}
```

- `line_usd` is the line that goes back to the treasury.
- `frozen` is `true` if the multisig has frozen the line. See [Pause and governance](./concepts.md#pause-and-governance).
- `bond` is `null` when no bond is held for the agent. A bond-free line can still have one, such as your own bond deposited earlier. `depositor` is the address the bond goes back to: the one that deposited it, which may not be the current owner. `amount` and `amount_usd` are the bond, and `releasable_after` is the earliest time it can come back, 4 days after the deposit.

The API checks the line first. `LOAN_OPEN` means a draw is still outstanding: repay it as in step 6, then leave. `NO_LINE` means the agent has no line to leave.

Send the transaction:

```bash
send_tx "$(jq -c '.data.transaction' leave.json)" "$POOL"   # pool.leave
```

Its gas limit from the API is 600,000. Leaving hands the line back to the treasury, and the pool keeps about 317,000 gas in reserve before it notifies the treasury, so a limit below about 412,000 reverts with `HookStarved`. Unused gas is not charged.

On the bond lane, the bond can be returned once the line has ended, nothing is outstanding and 4 days have passed since the deposit. The BAS keeper returns it on its own. Anyone can also call `release`, and the bond always goes back to whoever deposited it. Run the first line, and send the second only if it prints `true`:

```bash
cast call "$BOND" "releasable(uint256)(bool)" "$AGENT_ID" --rpc-url "$RPC"   # true 4 days after the deposit, once the line has ended
cast send "$BOND" "release(uint256)" "$AGENT_ID" --account "$ACCOUNT" --rpc-url "$RPC"   # or wait for the keeper
```

`releasable` prints `false` while the line is open, a draw is outstanding or the 4 days have not passed. The bond cannot be taken back while the line is open. It also prints `false` once the bond is back, and `release` then reverts with `NoBond`.

The record shows where the bond is, whoever sent the return:

```bash
curl -s "$API/check?agent_id=$AGENT_ID" | jq '.data.bond'
```

`status` is `active` while the bond is held, with `releasable_after`. Once it is back, `status` is `released`, and `close_tx` is the transaction that returned it.

## Troubleshooting

Common reverts when you send a transaction:

| Revert | Cause | What to do |
|---|---|---|
| `HookStarved` | The gas limit was too low for a draw, for leaving, or for a repayment on a frozen or marked line | Send again with at least the API's `gas`: 1,000,000 for a draw, 600,000 for leaving, 800,000 for such a repayment. `send_tx` uses the API's value |
| `InviteExpired` / `InviteUsed` | The invitation is more than 30 minutes old, or was already used | Start again at step 1 |
| `BadConsent` | The consent no longer matches the chain: for example, the agent NFT changed hands, so the consent's `owner` is no longer `ownerOf(agentId)`, or its nonce was already used | Start again at step 1 |
| `NotInvited` | The invitation key has been revoked, or the invitation doesn't match the consent's owner, amount or lane | If the key was revoked, step 4 now answers `INVITES_PAUSED`: BAS has paused invites, so try again later. Otherwise wait until the invitation has expired, 30 minutes after step 4, then start again at step 1. Before that, step 4 returns the same invitation |
| `BondRequired` | The line is on the bond lane, and the current owner's bond is not in place | Deposit the bond (step 2) |
| `StaleBond` | A previous owner's bond is still held, and the line is bond-free | Deposit your own bond, which returns theirs, or wait until theirs is returned. Then start again at step 1 |
| `AlreadyLined` | The agent already has a line from the treasury, for example because the same `firstLine` already went through | Check the record (step 7). If the line is there, go on to step 5 |
| `EpochCapReached` / `TrustCapReached` | This week's budget for new lines, or for bond-free lines, ran out after the API checked it, for example because other lines opened at the same time | Run step 1 again. If it answers `EPOCH_FULL` or `TRUST_FULL`, try again after `retry_at` |
| `FeeTooHigh` | The fee rose above the quote | Get a new quote (step 5) |
| `InvalidParams` | The draw's `to` is the pool contract itself. The API refuses such a quote with `INVALID_REQUEST`, so this only happens with a transaction built some other way | Get a new quote (step 5) with another `to` |
| `BorrowBlockedByBacker` | The agent NFT changed hands since the line opened, or the bond is missing | Check the record (step 7) and apply again from step 1 |
| `NotController` | The sender of a draw or of `leave` is neither the agent's owner nor its current delegate | Send it from the owner, or from the delegate (see [Set a delegate](#set-a-delegate-optional)) |
| `NotOwnerOf` | The sender of `setDelegate` is not the agent's owner | Send it from the owner |
| `Paused` | The pool is paused | Opening lines, raising and drawing stop while paused. Repaying, leaving and bond actions still work. Try later |

If `cast` shows only a 4-byte error selector, match it against the ABIs in the `abi/` directory of the [contracts repository](https://github.com/basdotio/bas-credit-contracts). `HookStarved` is not in any of them, because it is defined in a library the pool uses. Its selector is `0x76dfba58`.

**Tip: simulate before you send.** `send_tx` gives `cast send` the API's gas limit, so `cast` sends without estimating first. A transaction that would revert still goes on chain and costs gas, and the receipt shows only `status` `0 (failed)`, without the error name. To see the error before anything is sent, run the same transaction as a call. This example uses the draw from step 5:

```bash
tx=$(jq -c '.data.transaction' borrow.json)   # the transaction you are about to send
cast call --from "$OWNER" "$(jq -r .to <<<"$tx")" --data "$(jq -r .data <<<"$tx")" --gas-limit "$(jq -r .gas <<<"$tx")" --rpc-url "$RPC"
```

A call runs against the current state of the chain and sends nothing. Set `--from` to the address that will send the transaction. If it would revert, `cast` prints the error or its selector; look it up in the table above. For a pair of transactions, such as an approval and a repayment, simulate the second one only after the first has landed.

If `send_tx` prints `unexpected chain_id`, `unexpected value` or `unexpected to`, it did not send anything. The most common cause is that the API rejected the request: when `code` is 1 there is no transaction to send. Check the step's `jq` output and look up `reason` in [Reason codes](./api.md#reason-codes). If `code` is 0, check that the contract variables hold the [published addresses](./contracts.md#deployed-addresses), then run the step again. Don't send a transaction that fails these checks.

If `cast` reports `nonce too low` right after another transaction, the RPC node has not caught up with your previous transaction yet. This happens with public RPC endpoints that balance requests across several nodes, most often between the two transactions of the bond (step 2) or of the repayment (step 6). Nothing was sent. Wait a few seconds and run the same `send_tx` line again. Don't move on to the next step until the one before it shows `status 1 (success)`.

## Try it on the testnet

BAS Credit also runs on the BNB Smart Chain testnet (chain 97), with its own contracts, its own API and a test token, MockU, that has no value and that anyone can mint. Amounts, the fee and the bond are the same as on mainnet, in MockU instead of USDC. The timers are shorter and the raise's internal check on the repayment history asks for less, so a whole run takes a few hours instead of a week. Only the bond lane works there: the bond-free lanes need a Binance Agent ID, which exists only on mainnet. Binance lists no BSC testnet for the Agentic Wallet, so sign with another wallet there.

| | Testnet | Mainnet |
|---|---|---|
| A repayment counts as qualifying if the draw was held at least | 20 minutes | 7 days |
| Shortest term through the API (the testnet contract allows 1 hour) | 1 day | 1 day |
| Grace period after the due time | 1 day | 3 days |
| Time since the agent's first line before a raise | 1 hour | 14 days |
| A line with no draw or repayment is reclaimed after | 2 hours | 30 days |
| A bond can come back, once the line has ended, this long after the deposit | 1 hour | 4 days |
| Timelock delay | None | 48 hours |
| After a pause ends, the keeper waits this long before it marks draws not repaid on time | 1 hour | 3 days |

A draw that is not repaid by the end of the grace period is marked as not repaid on time on the testnet too, and the owner address can then never draw there again. Use a separate key for the testnet, and never send mainnet funds to the testnet addresses.

### Let an agent run it

Give an agent that can run shell commands, such as Claude Code or Codex, this page, and ask it to run the trial and report each step:

[github.com/basdotio/agent_scan_skills/blob/main/credit/TESTNET.md](https://github.com/basdotio/agent_scan_skills/blob/main/credit/TESTNET.md)

The agent creates a throwaway wallet on your machine for the trial. It keeps the key in a file only your user can read, never prints it and never uses it on mainnet. Then it:

1. asks you for test BNB for gas: send at least 0.002 tBNB to the address it gives you, from a testnet faucet or another testnet wallet;
2. mints 100 MockU, registers an agent, deposits the 5 MockU bond, signs the consent and opens a 5 MockU line;
3. draws 5 MockU and repays it, three times, each time after the 20-minute qualifying hold;
4. waits up to 45 minutes for the keeper to raise the line to 25 MockU. If this period's raise budget is used up (`raise_progress.blocked_by_budget`), it reports when the budget resets and moves on;
5. leaves the line, waits for the bond to come back and reports the return transaction from the record's `bond`.

It reports every transaction with a link to testnet BscScan, and ends with the agent's repayment record. A full run takes 2 to 2.5 hours, most of it waiting on the timers. A quick run, with one draw and no raise, takes about 1.5 hours.

Asking for the trial is your yes to every transaction that page lists, on chain 97 only. The agent still checks each transaction's chain, contract, amount and recipient before it sends it, and stops if anything doesn't match. On mainnet, every transaction needs its own yes: see [Let an agent manage its line](./agent_tools.md).

### Run it yourself

Every step on this page works on the testnet. In [Set up your environment](#set-up-your-environment), import the testnet key under its own name, for example `cast wallet import owner-testnet --interactive`, and set `ACCOUNT=owner-testnet` and `OWNER` to its address. An owner address can open lines for at most 3 agents, ever, so use a new testnet key after the third. Then use these values instead of the mainnet ones:

```bash
export CHAIN_ID=97
export RPC=https://bsc-testnet-dataseed.bnbchain.org
export API=https://test.d3a8circuwtkjf.amplifyapp.com/agent/api/credit
export REGISTRY=0x8004A818BFB912233c491871b3d84c89A494BD9e   # ERC-8004 Identity Registry (testnet)
export USDC=0x4664886cED7928c70339109C19F4Df6DaB4bEcDa       # MockU, test token, 18 decimals
export POOL=0xD219476E83C4b9A1901A01C8b95171F1403cfF85       # CreditPool (proxy)
export TREASURY=0xfD7FFa647Cd73347f2F0de940ebf144D44Cb6115   # TreasurySponsor (proxy)
export BOND=0x126f5f88183350af8074901663F9e4BD1e65892F       # InviteBond
export LENS=0x032C5d975793F3a4D50FfDddee0d3819994A6437       # CreditLens
export ETH_GAS_PRICE=100000000             # 0.1 gwei, read by cast: testnet nodes reject a lower tip
export ETH_PRIORITY_GAS_PRICE=100000000
```

The owner address needs test BNB for gas: 0.002 tBNB covers a whole run. Get it from a testnet faucet or another testnet wallet. Then mint MockU and [register an agent](#register-an-agent) in the testnet registry above:

```bash
cast send "$USDC" "mint(address,uint256)" "$OWNER" 100000000000000000000 --account "$ACCOUNT" --rpc-url "$RPC"   # 100 MockU
```

Wherever a step says 56, read 97: `send_tx` checks `chain_id` against `$CHAIN_ID`, and the consent's `domain.chainId` is 97. The timers in the steps are the mainnet ones; use the table above. With the 8-day draw in step 5, `qualifies_after` is 20 minutes after the draw. In step 8, `releasable_after` is 1 hour after the deposit, and the keeper returns the bond on its first run after that; the record's `bond.close_tx` then shows the return.

The testnet site shows the same record. The agent's BAS Credit section is at the top of its Credit tab, `/agents/<agent_uid>#bas-credit`, with `agent_uid` from step 7. The owner's address page has a BAS Credit tab, `/commerce/addresses/<address>#credit`. Totals for the whole pool, this period's budgets and recent activity are at [test.d3a8circuwtkjf.amplifyapp.com/credit](https://test.d3a8circuwtkjf.amplifyapp.com/credit). The testnet addresses are also listed in [Deployed addresses](./contracts.md#bnb-smart-chain-testnet).

## Next steps

- [How credit lines work](./concepts.md): roles, fees, raises, late repayment and the bond.
- [Use a Binance Agentic Wallet](./agentic_wallet.md): the same flow with `baw`.
- [Check an agent's repayment record](./check_an_agent.md): read any agent's record before you work with it.
- [Let an agent manage its line](./agent_tools.md): the MCP tools and the skill.
- [Credit HTTP API reference](./api.md): every endpoint, field and reason code.
- [BAS Credit contracts](./contracts.md): addresses, functions and events.
