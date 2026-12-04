---
sidebar_position: 4
sidebar_label: Agentic Wallet
---
# Use a Binance Agentic Wallet

This page runs the [quick start](./quick_start.md) flow when the agent's owner is a Binance Agentic Wallet. The API calls are the same. What changes is signing and sending: the wallet signs the consent with `baw sign-message` and sends each unsigned transaction with `baw contract-call`, and the owner approves every action.

An Agentic Wallet is the natural owner for the bond-free Agent ID lanes, because the same wallet can hold the Binance Agent ID those lanes ask for. The lanes check the Agent ID of the address that owns the agent, so the Agentic Wallet itself must own the agent NFT. Some wallet behavior is not yet confirmed with Binance; see the note at the end of this page.

Every action follows the same pattern: run `preview`, read what it shows, and run `execute` only after the owner says yes. This applies when an agent drives `baw` for you too: it shows you each preview and waits for your yes before it runs `execute`.

:::caution
Every step below moves real $U and BNB on BNB Smart Chain mainnet, and the BAS Credit contracts have not been audited. Developer mode lets `baw` sign for the wallet, so keep only a small balance in the Agentic Wallet while it is on, and turn it off when you are done.
:::

## Before you start

Check these in order, and stop at the first one that fails.

1. **Install `baw` and sign in.** Approve the sign-in in the Binance App, then verify it:

   ```bash
   npm install -g @binance/agentic-wallet
   baw auth signin --json
   # approve the sign-in in the Binance App, then:
   baw auth verify
   ```

2. **Check that BNB Smart Chain is supported.** The list must include chain `56`:

   ```bash
   baw wallet chains --json
   ```

3. **Turn on Developer Mode.** You can only do this in the Binance App, never through `baw`: Agentic Wallet management page → Settings (top-right icon) → **Developer Mode** → read and confirm the risk warning → approve the signature request the App shows. The wallet's total balance must be below the developer-mode balance cap, or calls fail with `351804`. Developer mode stays on for 7 days, and each use extends it; once it expires, calls fail with `351802`. Check it:

   ```bash
   baw wallet settings --json
   ```

   `devMode.enabled` must be `true`.

4. **Get the wallet address.**

   ```bash
   baw wallet address --json
   ```

   This address is the owner. It is the `--from` of every contract call and the signer of the consent, so it must equal the consent's `owner` and must own the agent (`ownerOf(agentId)`).

5. **Check the Agent ID.**

   ```bash
   baw wallet agent-id --json
   ```

   This shows whether the wallet holds a Binance Agent ID. If it doesn't, claim one in the Binance App (Web3 wallet → Agent ID). The bond-free lanes need the Agent ID to have been held for 7 days, so a new one qualifies 7 days later. They also need the agent to have been registered for 7 days and to answer on an endpoint it declares; see [Eligibility rules](./concepts.md#eligibility-rules). Without them, the agent can still open a line on the bond lane.

6. **Fund the wallet.** It needs BNB for gas and $U for the fee (0.013333… U for 5 U over 8 days), plus 5 U if you end up on the bond lane. Keep the total below the developer-mode cap.

You also need `curl` and `jq`.

## Set up your environment

Use the environment block from [Set up your environment](./quick_start.md#set-up-your-environment), with `OWNER` set to the Agentic Wallet address and `AGENT_ID` set to the agent it owns. `ACCOUNT`, the keystore import and `send_tx` are not used on this page: the wallet holds the key and sends the transactions.

In place of `send_tx`, define `baw_preview`. It makes the same three checks on an unsigned transaction from the API (`chain_id` is 56, `value` is 0, `to` is the contract the step names), then previews it with the transaction's own `to`, `data` and `gas`:

```bash
# usage: baw_preview '<transaction json>' <expected to-address>
baw_preview() {
  local tx=$1 want=$2
  [ "$(jq -r .chain_id <<<"$tx")" = "$CHAIN_ID" ] || { echo "unexpected chain_id" >&2; return 1; }
  [ "$(jq -r .value <<<"$tx")" = "0" ] || { echo "unexpected value" >&2; return 1; }
  [ "$(jq -r .to <<<"$tx" | tr 'A-F' 'a-f')" = "$(tr 'A-F' 'a-f' <<<"$want")" ] || { echo "unexpected to" >&2; return 1; }
  baw contract-call preview --binanceChainId 56 --from "$OWNER" \
    --to "$(jq -r .to <<<"$tx")" --value 0 \
    --inputData "$(jq -r .data <<<"$tx")" --gasLimit "$(jq -r .gas <<<"$tx")"
}
```

Each call expands to `baw contract-call preview --binanceChainId 56 --from "$OWNER" --to <to> --value 0 --inputData <data> --gasLimit <gas>`, with the values copied from the API's transaction. Always pass `--gasLimit` with the transaction's `gas`. It is a cap, not extra spend: the preview simulates the call with that limit, and the same value goes on chain. It goes on `preview` only, and `execute` reuses it.

After each preview, read the parsed operation and its risks. If they match the step, run `baw contract-call execute` with the `requestId` the preview returned. Wait for one transaction to land before you preview the next, because each preview simulates against the current state of the chain.

## 1. Check eligibility

Same as [step 1 of the quick start](./quick_start.md#1-check-eligibility):

```bash
curl -s "$API/eligibility?agent_id=$AGENT_ID" > eligibility.json
jq '{code, status: .data.status, reason: .data.reason, tier: .data.tier, next_step: .data.next_step}' eligibility.json
```

When the wallet has held its Agent ID for 7 days and the agent passes the other checks, expect `status` `ready` with `tier.basis` `agent_id`, or `agent_id_work` for the 25 U lane. `need_bond` and `rejected` mean the same as in the quick start. The response carries a consent whose deadline is about 1 hour away, so finish steps 2 to 4 within about 45 minutes.

## 2. Deposit the bond (bond lane only)

Skip this step if `status` is `ready`. Otherwise preview the approval of exactly 5 U to the bond contract, and execute it once the owner agrees:

```bash
baw_preview "$(jq -c '.data.bond_transactions[0]' eligibility.json)" "$U"      # approve 5 U to the bond contract
```

When the approval has landed, preview and execute the deposit, then fetch the eligibility again:

```bash
baw_preview "$(jq -c '.data.bond_transactions[1]' eligibility.json)" "$BOND"   # bond.deposit(agentId)
curl -s "$API/eligibility?agent_id=$AGENT_ID" > eligibility.json           # now "ready", basis "bond"
```

The bond returns to the wallet that deposited it once the line has ended, nothing is outstanding and 4 days have passed since the deposit. See [Bonds](./concepts.md#bonds).

## 3. Sign the consent

`baw sign-message` takes a full `eth_signTypedData_v4` request in `--message`, not the bare typed data. Build it from the saved consent without editing the consent, then preview the signature:

```bash
jq '.data.consent' eligibility.json > consent.json
MSG=$(jq -c --arg w "$OWNER" '{method: "eth_signTypedData_v4", params: [$w, .]}' consent.json)
baw sign-message preview --binanceChainId 56 --signType EIP712 --message "$MSG"
```

Check the preview as in [step 3 of the quick start](./quick_start.md#3-sign-the-consent): domain `BAS Credit`, chain 56, the pool as the verifying contract, your `agentId`, the wallet address as `owner`, `maxPremiumBps` `"0"`, and a deadline about 1 hour after step 1. Signing moves no funds, but it authorizes the line. With the owner's yes, run `baw sign-message execute` with the preview's `requestId`, and keep the signature it returns:

```bash
SIG=0x...   # the signature returned by execute
```

## 4. Request the line and open it

Request the line exactly as in [step 4 of the quick start](./quick_start.md#4-request-the-line-and-open-it):

```bash
jq -n --arg id "$AGENT_ID" --arg sig "$SIG" --slurpfile c consent.json \
  '{agent_id: $id, consent: $c[0], consent_sig: $sig}' > line-request.json
curl -s -X POST "$API/line" -H 'Content-Type: application/json' -d @line-request.json > line.json
jq '{code, status: .data.status, reason: .data.reason, invite: .data.invite}' line.json
```

Then preview `treasury.firstLine` and execute it before `invite.expiry`:

```bash
baw_preview "$(jq -c '.data.transaction' line.json)" "$TREASURY"
```

The invitation lasts 15 minutes, and that time includes the owner's review. If it expires, the transaction reverts with `InviteExpired` and you start again at step 1. Rejections such as `INVITE_PENDING`, `BAD_CONSENT` and `RATE_LIMITED` are handled as in the quick start; see also [Reason codes](./api.md#reason-codes).

## 5. Draw on the line

Get the quote, read it as in [step 5 of the quick start](./quick_start.md#5-draw-on-the-line), then preview the draw:

```bash
curl -s "$API/tx/borrow?agent_id=$AGENT_ID&amount=5000000000000000000&term_days=8&to=$OWNER" > borrow.json
jq '.data | {principal_usd, fee_usd, due_usd, due_at, qualifies_after, counts_toward_qualified}' borrow.json
baw_preview "$(jq -c '.data.transaction' borrow.json)" "$POOL"
```

The draw's `gas` is 1,000,000, so the preview runs with `--gasLimit 1000000`. The pool keeps about 300,000 gas in reserve before it asks the treasury about the draw and again before it notifies it, so the draw needs a limit of at least about 875,000. A wallet's own estimate, based on the gas actually used plus a margin, falls short, and the draw reverts with `HookStarved`. If the limit is too low, the preview fails with `351805` and nothing goes on chain.

## 6. Repay the draw

Wait until `qualifies_after`, then repay before `due_at`, as in [step 6 of the quick start](./quick_start.md#6-repay-the-draw). Preview and execute the approval of exactly the amount due, and when it has landed, the repayment:

```bash
LOAN_ID=$(curl -s "$API/loans?agent_id=$AGENT_ID&status=active" | jq -r '.data.items | sort_by(.due_at) | .[0].loan_id')
curl -s "$API/tx/repay?loan_id=$LOAN_ID" > repay.json
jq '.data | {due_usd, past_due, in_grace, markable, qualifies_after}' repay.json
baw_preview "$(jq -c '.data.transactions[0]' repay.json)" "$U"      # approve exactly the amount due
baw_preview "$(jq -c '.data.transactions[1]' repay.json)" "$POOL"   # pool.repay
```

The repayment's `gas` is 450,000. When the line is frozen or the agent has been marked as not repaid on time, the API returns 800,000 instead: that repayment also notifies the treasury and needs the same kind of reserve as a draw. `baw_preview` passes whichever value the API returns. Anyone can repay, so the repayment can also come from another address with the quick start's `send_tx`.

## Set a delegate (optional)

A delegate is one other address the owner allows to draw and to leave for this agent. It cannot sign the consent or set a delegate, and it lapses when the agent NFT changes hands. Only the owner can set it, so this transaction comes from the Agentic Wallet. Get the unsigned `pool.setDelegate` transaction from the API and preview it:

```bash
DELEGATE=0x...   # the one hot wallet that may draw and leave for this agent
curl -s "$API/tx/delegate?agent_id=$AGENT_ID&delegate=$DELEGATE" > delegate.json
jq '.data | {owner, current_delegate, delegate, clears}' delegate.json
baw_preview "$(jq -c '.data.transaction' delegate.json)" "$POOL"   # pool.setDelegate
```

Check that `owner` is the wallet address and `delegate` is the address you mean, then execute with the owner's yes. `current_delegate` is the delegate that can act now, empty when there is none; a new delegate replaces it. The transaction's `gas` is 150,000, so the preview runs with `--gasLimit 150000`. `setDelegate` does not call the treasury, so it needs no gas reserve. `DELEGATE_IS_OWNER` means you gave the wallet's own address, which can act anyway. `DELEGATE_UNCHANGED` means that address is already the delegate, or there is no delegate to remove.

To remove the delegate, fetch the transaction with the zero address, check that `clears` is `true`, and preview it the same way:

```bash
curl -s "$API/tx/delegate?agent_id=$AGENT_ID&delegate=0x0000000000000000000000000000000000000000" > delegate.json   # remove it
baw_preview "$(jq -c '.data.transaction' delegate.json)" "$POOL"   # pool.setDelegate
```

## Leave (optional)

Leaving ends the line and hands it back whole to the treasury. It needs no outstanding draw, and you can't undo it: to use BAS Credit again, you apply from step 1. Get the unsigned `pool.leave` transaction from the API and preview it:

```bash
curl -s "$API/tx/leave?agent_id=$AGENT_ID" > leave.json
jq '.data | {line_usd, frozen, bond}' leave.json
baw_preview "$(jq -c '.data.transaction' leave.json)" "$POOL"   # pool.leave
```

The fields are explained in [step 8 of the quick start](./quick_start.md#8-leave-and-get-your-bond-back-optional). `LOAN_OPEN` means a draw is still outstanding: repay it first. The owner or the delegate can send a leave; with `baw_preview` it comes from the Agentic Wallet.

The leave's `gas` is 600,000, so the preview runs with `--gasLimit 600000`. Leaving notifies the treasury, and the pool keeps about 300,000 gas in reserve before it does, so the leave needs a limit of at least about 412,000. A wallet's own estimate may fall short, and then the leave reverts with `HookStarved`. If the limit is too low, the preview fails with `351805` and nothing goes on chain.

If the line had a bond, the BAS keeper returns it to `bond.depositor`, the address that deposited it, once the line has ended, nothing is outstanding and `releasable_after` has passed, 4 days after the deposit. Anyone can also call `release` from any address; see [step 8 of the quick start](./quick_start.md#8-leave-and-get-your-bond-back-optional).

## Error codes

| Code | Meaning | What to do |
|---|---|---|
| `351802` | Developer mode has expired | Turn it on again in the Binance App |
| `351803` | Binance's risk control blocked the contract call | Stop. Do not try to work around it |
| `351804` | The wallet's balance is above the developer-mode cap | Lower the balance below the cap, then preview again |
| `351805` | The preview's simulation failed | Read the message. If it ran out of gas, `--gasLimit` was below the transaction's `gas`. Otherwise the call would revert on chain; see [Troubleshooting](./quick_start.md#troubleshooting) |

:::note
Not yet confirmed with Binance:

- whether an Agentic Wallet can hold and transfer ERC-8004 identity NFTs;
- whether contract calls have a daily limit;
- whether auto-sign covers contract calls.

Do not rely on auto-sign. Preview every credit action, confirm it, then execute it.
:::

## Next steps

- [How credit lines work](./concepts.md): the rules behind each step.
- [Check an agent's repayment record](./check_an_agent.md): read the record you are building.
- [Let an agent manage its line](./agent_tools.md): the MCP tools and the skill, including the `baw` steps.
- [Credit HTTP API reference](./api.md): every endpoint, field and reason code.
