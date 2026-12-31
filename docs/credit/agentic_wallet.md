---
sidebar_position: 4
sidebar_label: Agentic Wallet
description: "Open, draw on and repay a BAS Credit line when a Binance Agentic Wallet owns the agent, with the baw command line."
---
# Use a Binance Agentic Wallet

This page runs the [quick start](./quick_start.md) flow when the agent's owner is a Binance Agentic Wallet. The API calls are the same. What changes is signing and sending: the wallet signs the consent with `baw sign-message` and sends each unsigned transaction with `baw contract-call`.

An Agentic Wallet can hold an agent NFT: an agent registered from the wallet is minted straight into it (see [Register an agent from the wallet](#register-an-agent-from-the-wallet)). Check who owns the agent before you start. If the NFT stays in another wallet, that wallet opens the line and the Agentic Wallet can draw as its delegate; see [If the agent NFT stays in another wallet](#if-the-agent-nft-stays-in-another-wallet). What we have and haven't tried with a real Agentic Wallet is listed in the note at the end of this page.

Every action follows the same pattern: run `preview`, read what it shows, and run `execute` only with the owner's go-ahead. When an agent drives `baw`, the go-ahead is one of two things:

- **The owner's rules**, set once: whether the agent may open and leave a line, how much it may draw at a time and in total, the longest term, what the USDC is for and where it may go, where the repayment comes from, and when the rules end. Inside them the agent compares each preview with the rules, executes it and reports afterwards. See [The owner's rules](./agent_tools.md#the-owners-rules).
- **The owner's yes to that one step**, after seeing its preview. This applies when there are no rules, or when the step is outside them.

Registering an agent, setting or changing a delegate, turning on Developer Mode and moving the agent NFT always need a yes.

:::caution
Every step below moves real USDC and BNB on BNB Smart Chain mainnet. Developer mode lets `baw` sign for the wallet, so keep only a small balance in the Agentic Wallet while it is on, and turn it off when you are done.
:::

## Before you start

Check these in order, and stop at the first one that fails.

1. **Install `baw` and sign in.** `baw auth signin --json` returns a `qrCodeId` and a `urlForWeb` link. Open the link and scan the QR code with the Binance App. The App then shows a 6-character pairing code: submit it with `baw auth verify` to finish signing in. A sign-in lasts at most 48 hours; see [Sign-in and Developer Mode time limits](#sign-in-and-developer-mode-time-limits).

   ```bash
   npm install -g @binance/agentic-wallet
   baw auth signin --json > signin.json
   jq -r '.data.urlForWeb' signin.json
   ```

   With the pairing code from the App in place of `PAIRING_CODE`:

   ```bash
   baw auth verify --qrCodeId "$(jq -r '.data.qrCodeId' signin.json)" --code "PAIRING_CODE" --json
   ```

   `baw` connects to Binance directly and does not read `HTTPS_PROXY`. If your network needs a proxy, use a system-wide one, or the sign-in fails with `NETWORK_ERROR`.

2. **Check that BNB Smart Chain is supported.** The list must include chain `56`:

   ```bash
   baw wallet chains --json
   ```

3. **Turn on Developer Mode.** You can only do this in the Binance App, never through `baw`: Agentic Wallet management page → Settings (top-right icon) → **Developer Mode** → read and confirm the risk warning → approve the signature request the App shows. The wallet's total balance must be below the developer-mode balance cap, or calls fail with `351804`. Developer Mode turns off after 7 days without use; after that, calls fail with `351802`, and only the owner can turn it on again, in the App. Check it:

   ```bash
   baw wallet settings --json
   ```

   `devMode.enabled` must be `true`.

4. **Get the wallet address.**

   ```bash
   baw wallet address --json
   ```

   This address sends every transaction on this page: it is the `--from` of every contract call. You set it as `WALLET` in [Set up your environment](#set-up-your-environment). When the wallet owns the agent, it is also the owner and signs the consent, so it must equal the consent's `owner` and must be `ownerOf(agentId)`. [Check that the wallet owns the agent](#check-that-the-wallet-owns-the-agent) shows how to confirm this.

5. **Fund the wallet.** It needs BNB for gas and USDC for the fee (0.013333… USDC for 5 USDC over 8 days), plus 5 USDC for the bond that every line needs. Keep the total below the developer-mode cap. In our test, a whole run, from registering the agent to the repayment, cost about 0.00008 BNB in gas.

You also need `curl` and `jq`, and Foundry's `cast` to decode approvals. To register an agent from the wallet, you also need the `credit` skill or the MCP server, or `cast` for an agent with a registration file of its own.

## Sign-in and Developer Mode time limits

Two limits can run out between a draw and its repayment:

| | How long | When it runs out |
|---|---|---|
| Sign-in | At most 48 hours | The owner signs in again: a new QR code, scanned with the Binance App, and a new pairing code |
| Developer Mode | 7 days without use | The owner turns it on again in the Binance App |

`baw wallet settings --json` shows both. `maxSigninDuration` and `inactiveSignoutDuration` were 48 hours when we read them on December 31, 2026. `signInMaxTime` is when the current sign-in ends at the latest, and `devMode.expiresAt` is when Developer Mode ends.

A draw has to be held for 7 days to count as a [qualifying repayment](./concepts.md#qualifying-repayments-and-raises), so on the day you repay, the sign-in will usually have ended, and Developer Mode may be off too. An agent cannot renew either one by itself. Before you draw, settle one of these with the owner:

- **The owner signs the wallet in again** on a day you agree on: after `qualifies_after` and before `due_at`. A term of more than 8 days leaves more room.
- **The owner repays on the [owner website](./owner_web.md#repay)**, from any browser wallet with the amount due in USDC and BNB for gas. Anyone can repay, and this needs no sign-in to the Agentic Wallet.

Don't let a draw run past its due time while you wait for a sign-in.

## Set up your environment

Use the environment block from [Set up your environment](./quick_start.md#set-up-your-environment), with `OWNER` set to the address that owns the agent and `AGENT_ID` set to the agent. On the main path of this page, the owner is the Agentic Wallet itself. In zsh, run `setopt interactive_comments` first, as described there. Then add the Agentic Wallet's address, as `baw wallet address` prints it, which sends every transaction on this page:

```bash
export WALLET=0x...
```

`ACCOUNT`, the keystore import and `send_tx` are not needed for anything the Agentic Wallet sends: the wallet holds its key and sends its own transactions. You need them only when another address of yours sends a transaction with Foundry, as on the quick start page: the owner's steps when the agent NFT stays in another wallet, or a repayment from another address.

### Register an agent from the wallet

If you already have an agent, use it. If not, register one from the Agentic Wallet. The registry mints the agent NFT to the address that calls it, so the wallet owns the agent from the start.

The `credit` skill builds the transaction from a name, at most 60 characters, and a description of what the agent does, at most 500. Both are public and stay on-chain for good, so agree on them with the owner first and leave out anything personal. With the skill [installed](./agent_tools.md#install):

```bash
python3 "$AGENT_SCAN_SKILLS_DIR/scan.py" credit-register --owner "$WALLET" \
  --name "Price Scout" --description "Tracks token prices and tells me when they move." > register.json
jq '{ok, reason, registration}' register.json
baw contract-call preview --binanceChainId "$CHAIN_ID" --from "$WALLET" --to "$REGISTRY" --value 0 \
  --inputData "$(jq -r .transaction.data register.json)" --gasLimit "$(jq -r .transaction.gas register.json)" --json | tee preview.json
```

With the MCP server, `request_register` returns the same transaction when you pass the wallet's address as `owner`. If the answer is `ALREADY_HAS_AGENT`, there is no transaction: the wallet owns, or is linked to, the agents it lists. Use one that it owns.

If the agent has a registration file of its own, build the call from the file's address with `cast` instead:

```bash
DATA=$(cast calldata "register(string)" "https://example.com/agent.json")
baw contract-call preview --binanceChainId "$CHAIN_ID" --from "$WALLET" \
  --to "$REGISTRY" --value 0 --inputData "$DATA" --gasLimit 200000 --json | tee preview.json
```

Either way, the preview shows a mint: one ERC-721 token coming into the wallet, with the new `agentId` as its token ID. Registering always needs the owner's yes to this step, even when there are rules. With that yes, execute it at once, because a preview expires within a minute or two:

```bash
baw contract-call execute --requestId "$(jq -r '.data.requestId' preview.json)" --json
```

Execute it once: a second registration creates a second agent. If you are not sure that it went through, look at the wallet's transactions first. Set `AGENT_ID` to the new token ID. 200,000 gas covers a registration-file URL of ordinary length; ours used about 133,000. A name and a description take more, and the skill sets the limit for them. Once the transaction is in a block, the next section confirms that the wallet owns the agent. A newly registered agent can apply for a line right away.

### Check that the wallet owns the agent

`baw` has no read-only call, so ask a BNB Smart Chain node directly. This reads `ownerOf(agentId)` from the registry and prints the owner:

```bash
curl -s "$RPC" -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg to "$REGISTRY" --arg data "0x6352211e$(printf '%064x' "$AGENT_ID")" \
        '{jsonrpc: "2.0", id: 1, method: "eth_call", params: [{to: $to, data: $data}, "latest"]}')" \
  | jq -r 'if .result then "0x" + .result[26:] else .error.message end'
```

It prints the owner in lower case. Compare it with `WALLET`, ignoring case: they must be the same address. An `execution reverted` error means there is no such `agentId` in the registry: check `AGENT_ID`. With Foundry installed, `cast call "$REGISTRY" "ownerOf(uint256)(address)" "$AGENT_ID" --rpc-url "$RPC"` reads the same value.

If the owner is `WALLET`, continue with [Preview, execute and confirm](#preview-execute-and-confirm). If it is another address, follow the next section.

### If the agent NFT stays in another wallet

This page doesn't cover moving an existing agent NFT into an Agentic Wallet. The wallet can hold one, but moving it is a transfer: nobody can draw on the agent's line any more, and BAS closes the line once nothing on it is outstanding. We also have not tried sending an agent NFT back out of an Agentic Wallet. Keep the NFT in the wallet that holds it now, and make the Agentic Wallet the agent's delegate:

1. With `OWNER` set to the wallet that holds the NFT, follow [steps 1 to 4 of the quick start](./quick_start.md#1-check-eligibility) from that wallet. It is the owner: it deposits the bond, signs the consent and opens the line.
2. From the same wallet, set the Agentic Wallet as the delegate, as in [Set a delegate](./quick_start.md#set-a-delegate-optional), with `DELEGATE` set to the Agentic Wallet's address.
3. From the Agentic Wallet, with the helpers from [Preview, execute and confirm](#preview-execute-and-confirm), draw as in [step 5](#5-draw-on-the-line) and, when you are done, leave as in [Leave](#leave-optional). Keep `OWNER` set to the NFT's wallet and `WALLET` to the Agentic Wallet. In step 5, replace `to=$OWNER` with `to=$WALLET` if the draw should be paid to the Agentic Wallet. The Agentic Wallet can also repay, as in [step 6](#6-repay-the-draw), because anyone can repay.

Skip steps 1 to 4 and [Set a delegate](#set-a-delegate-optional) on this page: they are for an Agentic Wallet that owns the agent. A delegate cannot sign the consent or set a delegate, and it lapses when the agent NFT changes hands.

### Preview, execute and confirm

In place of `send_tx`, define `baw_preview`. It makes the same three checks on an unsigned transaction from the API (`chain_id` is 56, `value` is 0, `to` is the contract the step names), then previews it from `WALLET` with the transaction's own `to`, `data` and `gas`:

```bash
# usage: baw_preview TRANSACTION_JSON EXPECTED_TO_ADDRESS
baw_preview() {
  local tx=$1 want=$2
  [ "$(jq -r .chain_id <<<"$tx")" = "$CHAIN_ID" ] || { echo "unexpected chain_id" >&2; return 1; }
  [ "$(jq -r .value <<<"$tx")" = "0" ] || { echo "unexpected value" >&2; return 1; }
  [ "$(jq -r .to <<<"$tx" | tr 'A-F' 'a-f')" = "$(tr 'A-F' 'a-f' <<<"$want")" ] || { echo "unexpected to" >&2; return 1; }
  baw contract-call preview --binanceChainId "$CHAIN_ID" --from "$WALLET" \
    --to "$(jq -r .to <<<"$tx")" --value 0 \
    --inputData "$(jq -r .data <<<"$tx")" --gasLimit "$(jq -r .gas <<<"$tx")" --json | tee preview.json
}
```

Each call expands to `baw contract-call preview --binanceChainId "$CHAIN_ID" --from "$WALLET" --to <to> --value 0 --inputData <data> --gasLimit <gas> --json`, with the values copied from the API's transaction, and saves the preview to `preview.json`. Always pass `--gasLimit` with the transaction's `gas`. It is a cap, not extra spend: the preview simulates the call with that limit, and the same value goes on chain. It goes on `preview` only, and `execute` reuses it.

When the API rejects a request, `code` is 1 and there is usually no transaction, so `baw_preview` stops with `unexpected chain_id`. The exception is `INVITE_PENDING` from step 4: when an invitation issued to the same owner for this agent is still open, the response carries its `firstLine` transaction, which you can preview and send before `data.invite.expiry`. Each step's `jq` line prints `code` and `reason`: read them first, and look the reason up in [Reason codes](./api.md#reason-codes).

After each preview, read the parsed operation and its risks. If they match the step and you have the owner's go-ahead, execute it at once with the `requestId` the preview returned:

```bash
baw contract-call execute --requestId "$(jq -r '.data.requestId' preview.json)" --json
```

`execute` returns a `status`:

- `BROADCASTED`: the wallet signed and sent the transaction. `txHash` is its hash.
- `PENDING_CONFIRMATION`: the owner must approve it in the Binance App first. Once it is approved, find its `txHash` with `baw wallet tx-history --binanceChainId "$CHAIN_ID" --json`.

With developer mode on, our test never needed the App: every preview showed `requireConfirmation` `false`, and every `execute` returned `BROADCASTED`.

A preview expires within a minute or two. If `execute` reports `Preview has expired` (`351806`), run the preview again. An unknown `requestId`, such as a placeholder copied as it is, gives the same error.

A sent transaction can still revert. Define `tx_status`, which reads the transaction's receipt from the node:

```bash
# usage: tx_status TX_HASH   prints 0x1 for succeeded, 0x0 for reverted, null when not in a block yet
tx_status() {
  curl -s "$RPC" -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg h "$1" '{jsonrpc: "2.0", id: 1, method: "eth_getTransactionReceipt", params: [$h]}')" \
    | jq -r '.result.status'
}
```

Preview the next transaction only after `tx_status` prints `0x1`, because each preview simulates against the current state of the chain. `null` means the transaction is not in a block yet, or the node has not caught up: wait a few seconds and run it again. `0x0` means it reverted; see [Troubleshooting](./quick_start.md#troubleshooting). You can also look up the `txHash` on [BscScan](https://bscscan.com).

## 1. Check eligibility

Same as [step 1 of the quick start](./quick_start.md#1-check-eligibility):

```bash
curl -s "$API/eligibility?agent_id=$AGENT_ID" > eligibility.json
jq '{code, status: .data.status, reason: .data.reason, tier: .data.tier, next_step: .data.next_step}' eligibility.json
```

Expect `status` `need_bond` the first time, and `ready` once the bond is in place. The statuses mean the same as in the quick start. The response carries a consent whose deadline is about 1 hour away, so finish steps 2 to 4 within 30 minutes. Step 2 fetches the eligibility again, and the hour counts from that new consent.

## 2. Deposit the bond

Every line needs a 5 USDC bond. If `status` is already `ready`, your bond is in place: go to step 3. Otherwise, preview the approval of exactly 5 USDC to the bond contract:

```bash
baw_preview "$(jq -c '.data.bond_transactions[0]' eligibility.json)" "$USDC"      # approve 5 USDC to the bond contract
```

`baw_preview` checks that the approval goes to the USDC contract, but not whom it approves or how much. Decode the call data as in [step 2 of the quick start](./quick_start.md#2-deposit-the-bond) and check that it approves 5 USDC (`5000000000000000000` in the smallest unit), with the bond contract as the spender. Go by the decoded amount, not the one the preview displays, which can be rounded. Then execute it with the owner's go-ahead.

When `tx_status` prints `0x1` for the approval, preview the deposit and execute it with the owner's go-ahead:

```bash
baw_preview "$(jq -c '.data.bond_transactions[1]' eligibility.json)" "$BOND"   # bond.deposit
```

When `tx_status` prints `0x1` for the deposit, fetch the eligibility again:

```bash
curl -s "$API/eligibility?agent_id=$AGENT_ID" > eligibility.json           # now "ready"
```

The bond returns to the wallet that deposited it once the line has ended, nothing is outstanding and 4 days have passed since the deposit. See [Bonds](./concepts.md#bonds).

## 3. Sign the consent

`baw sign-message` takes a full `eth_signTypedData_v4` request in `--message`, not the bare typed data. Build it from the saved consent without editing the consent, then preview the signature:

```bash
jq '.data.consent' eligibility.json > consent.json
MSG=$(jq -c --arg w "$WALLET" '{method: "eth_signTypedData_v4", params: [$w, .]}' consent.json)
baw sign-message preview --binanceChainId "$CHAIN_ID" --signType EIP712 --message "$MSG" --json | tee preview.json
```

Check the preview as in [step 3 of the quick start](./quick_start.md#3-sign-the-consent): domain `BAS Credit`, chain 56, the pool as the verifying contract, your `agentId`, the wallet address as `owner`, `maxPremiumBps` `"0"`, and a deadline about 1 hour after you fetched the eligibility (step 2, or step 1 if the bond was already in place). Signing moves no funds, but it authorizes the line. With the owner's go-ahead, execute it at once with the preview's `requestId`:

```bash
baw sign-message execute --requestId "$(jq -r '.data.requestId' preview.json)" --json
```

A `status` of `COMPLETED` comes with two fields: `signature`, hex without `0x`, and `signatureRecovery`, the recovery value, for example `01`. With developer mode on, our test got `COMPLETED` at once. `PENDING_CONFIRMATION` means the owner must approve the request in the Binance App first; then `baw sign-message result --order-id <orderId> --json`, with the `orderId` that `execute` returned, returns the same two fields. Keep both:

```bash
SIG_HEX=...        # signature from execute or result: hex, without 0x
SIG_RECOVERY=...   # signatureRecovery from execute or result, for example 01
```

The pool checks a 65-byte signature that ends in a `v` of 27 or 28. `baw` returns the recovery value apart from the signature. In our test with `baw` 1.13.3, `signature` was 64 bytes (`r` and `s`, 128 hex digits) and `signatureRecovery` was `01`, so `baw_sig` appended a `v` of 28. Binance's documentation does not fix the format, so `baw_sig` also takes a 65-byte signature. The API accepts a signature with or without `0x`, but it does not combine the two fields for you: a 64-byte signature, or one ending in 0 or 1, is rejected with `BAD_SIGNATURE`. Define `baw_sig`, which builds the 65-byte signature from the two fields in either case. It appends `v` to a 64-byte signature, and in a 65-byte one rewrites `v` as 27 or 28:

```bash
# usage: baw_sig SIGNATURE SIGNATURE_RECOVERY   prints the 65-byte signature the pool checks
baw_sig() {
  local sig=${1#0x} rec=${2#0x} v own
  v=$((16#$rec)); [ "$v" -lt 27 ] && v=$((v + 27))
  [ "$v" = 27 ] || [ "$v" = 28 ] || { echo "unexpected signatureRecovery: $2" >&2; return 1; }
  case ${#sig} in
    128) ;;
    130) own=$((16#${sig:128:2})); [ "$own" -lt 27 ] && own=$((own + 27))
         [ "$own" = "$v" ] || { echo "signature and signatureRecovery disagree" >&2; return 1; }
         sig=${sig:0:128} ;;
    *) echo "unexpected signature length: ${#sig} hex digits" >&2; return 1 ;;
  esac
  echo "0x$sig$(printf '%02x' "$v")"
}
SIG=$(baw_sig "$SIG_HEX" "$SIG_RECOVERY") && echo "$SIG"
```

`SIG` is `0x` followed by 130 hex digits. `baw_sig` never changes `r` or `s`. If it prints an error instead, check that both values came from the same `execute` or `result` and were copied whole.

When an agent runs these steps through the MCP server or the skill, it passes the two fields as they are: `consent_sig` and `consent_sig_recovery` to `request_line`, or `--consent-sig` and `--consent-sig-recovery` to `credit-line`. The tool builds the same 65-byte signature. See [Let an agent manage its line](./agent_tools.md).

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

The invitation lasts 30 minutes, and that time includes any review by the owner. Once it has expired, the preview fails with `351805`, because the simulation reverts with `InviteExpired`, and nothing goes on chain. A transaction that lands after `invite.expiry` reverts on chain with `InviteExpired`. Either way, start again at step 1. `BAD_SIGNATURE` means `SIG` does not verify for the wallet: check `SIG_HEX` and `SIG_RECOVERY` as in step 3. Rejections such as `NEED_BOND`, `INVITE_PENDING`, `BAD_CONSENT` and `RATE_LIMITED` are handled as in the quick start; see also [Reason codes](./api.md#reason-codes).

## 5. Draw on the line

Get the quote, read it as in [step 5 of the quick start](./quick_start.md#5-draw-on-the-line), then preview the draw:

```bash
curl -s "$API/tx/borrow?agent_id=$AGENT_ID&amount=5000000000000000000&term_days=8&to=$OWNER" > borrow.json
jq '{code, reason: .data.reason} + (.data | {principal_usd, fee_usd, due_usd, due_at, qualifies_after, counts_toward_qualified})' borrow.json
baw_preview "$(jq -c '.data.transaction' borrow.json)" "$POOL"
```

The draw's `gas` is 1,000,000, so the preview runs with `--gasLimit 1000000`. The pool keeps about 317,000 gas in reserve before it asks the treasury about the draw and again before it notifies it, so the draw needs a limit of at least about 869,000. A wallet's own estimate, based on the gas actually used plus a margin, falls short, and the draw reverts with `HookStarved`. If the limit is too low, the preview fails with `351805` and nothing goes on chain. In our test with a real Agentic Wallet, the draw went on chain with the 1,000,000 limit and used about 498,000 gas.

## 6. Repay the draw

Wait until `qualifies_after`, then repay before `due_at`, as in [step 6 of the quick start](./quick_start.md#6-repay-the-draw). Get the repayment and preview the approval of exactly the amount due:

```bash
LOAN_ID=$(curl -s "$API/loans?agent_id=$AGENT_ID&status=active" | jq -r '.data.items | sort_by(.due_at) | .[0].loan_id')
curl -s "$API/tx/repay?loan_id=$LOAN_ID" > repay.json
jq '{code, reason: .data.reason} + (.data | {due_usd, past_due, in_grace, markable, qualifies_after})' repay.json
baw_preview "$(jq -c '.data.transactions[0]' repay.json)" "$USDC"      # approve exactly the amount due
```

`LOAN_ID` must be a number. If `echo "$LOAN_ID"` prints `null`, the API lists no outstanding draw for this agent: the draw is already repaid, or, right after a draw, the indexer has not caught up yet. A repayment request for `null` only returns `INVALID_REQUEST`.

Decode the call data as in [step 6 of the quick start](./quick_start.md#6-repay-the-draw) and check that it approves the amount due, which `jq -r '.data.due' repay.json` prints in the smallest unit, with the pool as the spender. Go by the decoded amount, not the preview's: in our test the preview showed an approval of `5001666666666666666` as `5001666666666667000`, and the decoded value is the one that goes on chain. Then execute it with the owner's go-ahead. When `tx_status` shows that the approval has landed, preview and execute the repayment:

```bash
baw_preview "$(jq -c '.data.transactions[1]' repay.json)" "$POOL"   # pool.repay
```

The repayment's `gas` is 450,000. When the line is frozen or the agent has been marked as not repaid on time, the API returns 800,000 instead: that repayment also notifies the treasury and needs the same kind of reserve as a draw. `baw_preview` passes whichever value the API returns. Anyone can repay, so the repayment can also come from another address you control, for example with the quick start's `send_tx` and a Foundry keystore.

## Set a delegate (optional)

A delegate is one other address the owner allows to draw and to leave for this agent. It cannot sign the consent or set a delegate, and it lapses when the agent NFT changes hands. Only the owner can set it, so this section applies when the Agentic Wallet owns the agent, and the transaction comes from the Agentic Wallet. Get the unsigned `pool.setDelegate` transaction from the API and preview it:

```bash
DELEGATE=0x...   # the one hot wallet that may draw and leave for this agent
curl -s "$API/tx/delegate?agent_id=$AGENT_ID&delegate=$DELEGATE" > delegate.json
jq '{code, reason: .data.reason} + (.data | {owner, current_delegate, delegate, clears})' delegate.json
baw_preview "$(jq -c '.data.transaction' delegate.json)" "$POOL"   # pool.setDelegate
```

Check that `code` is 0, that `owner` is the wallet address and that `delegate` is the address you mean, then execute it once the owner has said yes to this step. `current_delegate` is the delegate that can act now, empty when there is none; a new delegate replaces it. The transaction's `gas` is 150,000, so the preview runs with `--gasLimit 150000`. `setDelegate` does not call the treasury, so it needs no gas reserve. `DELEGATE_IS_OWNER` means you gave the wallet's own address, which can act anyway. `DELEGATE_UNCHANGED` means that address is already the delegate, or there is no delegate to remove.

To remove the delegate, fetch the transaction with the zero address, check that `clears` is `true`, and preview it the same way:

```bash
curl -s "$API/tx/delegate?agent_id=$AGENT_ID&delegate=0x0000000000000000000000000000000000000000" > delegate.json   # remove it
jq '{code, reason: .data.reason} + (.data | {owner, current_delegate, delegate, clears})' delegate.json
baw_preview "$(jq -c '.data.transaction' delegate.json)" "$POOL"   # pool.setDelegate
```

## Leave (optional)

Leaving ends the line and hands it back whole to the treasury. It needs no outstanding draw, and you can't undo it: to use BAS Credit again, you apply from step 1, with a 5 USDC bond, and the line starts at 5 USDC again. If you opened this line in the current weekly budget period, a new line for the same agent has to wait for the next period. Get the unsigned `pool.leave` transaction from the API and preview it:

```bash
curl -s "$API/tx/leave?agent_id=$AGENT_ID" > leave.json
jq '{code, reason: .data.reason} + (.data | {line_usd, frozen, bond})' leave.json
baw_preview "$(jq -c '.data.transaction' leave.json)" "$POOL"   # pool.leave
```

The fields are explained in [step 8 of the quick start](./quick_start.md#8-leave-and-get-your-bond-back-optional). `LOAN_OPEN` means a draw is still outstanding: repay it first. The owner or the delegate can send a leave; with `baw_preview` it comes from the Agentic Wallet.

The leave's `gas` is 600,000, so the preview runs with `--gasLimit 600000`. Leaving notifies the treasury, and the pool keeps about 317,000 gas in reserve before it does, so the leave needs a limit of at least about 412,000. A wallet's own estimate may fall short, and then the leave reverts with `HookStarved`. If the limit is too low, the preview fails with `351805` and nothing goes on chain. Our leave from an Agentic Wallet used about 72,000.

The BAS keeper returns the bond to `bond.depositor`, the address that deposited it, once the line has ended, nothing is outstanding and `releasable_after` has passed, 4 days after the deposit. Anyone can also send it back sooner, and the bond still goes to `bond.depositor`. [`GET /tx/release`](./api.md#get-txrelease) returns the `bond.release` transaction once the bond can come back, and `BOND_HELD` before that. Preview it from the Agentic Wallet like the other steps:

```bash
curl -s "$API/tx/release?agent_id=$AGENT_ID" > release.json
jq '{code, reason: .data.reason} + (.data | {depositor, amount_usd})' release.json
baw_preview "$(jq -c '.data.transaction' release.json)" "$BOND"   # bond.release
```

Check that `depositor` is the address that deposited the bond, then execute it with the owner's go-ahead.

## Error codes

| Code | Meaning | What to do |
|---|---|---|
| `351802` | Developer mode has expired | The owner turns it on again in the Binance App. If a draw is due, they can also repay on the [owner website](./owner_web.md#repay) |
| `351803` | Binance's risk control blocked the contract call | Stop. Do not try to work around it |
| `351804` | The wallet's balance is above the developer-mode cap | Lower the balance below the cap, then preview again |
| `351806` | `Preview has expired`: the preview is more than a minute or two old, or the `requestId` is unknown | Preview again, and execute it right away |
| `351805` | The preview's simulation failed | Read the message. If it ran out of gas, `--gasLimit` was below the transaction's `gas`. Otherwise the call would revert on chain, for example because the invitation has expired or the bond can't be released yet; see [Troubleshooting](./quick_start.md#troubleshooting) |

:::note
Tried on BNB Smart Chain mainnet on December 18, 2026, with a real Agentic Wallet and `baw` 1.13.3:

- registering an agent from the wallet: the agent NFT is minted to the wallet, and the wallet holds it;
- signing the consent: `signature` was 64 bytes and `signatureRecovery` was `01`, and the signature `baw_sig` built was accepted;
- for an agent the wallet owns, opening a line, a 5 USDC draw with the 1,000,000 gas limit, and its repayment;
- leaving the line with the 600,000 gas limit;
- with developer mode on, auto-sign covered the contract calls and the consent signature: nothing had to be approved in the Binance App.

Not tried yet:

- depositing the bond from an Agentic Wallet;
- sending an agent NFT out of an Agentic Wallet;
- setting a delegate from an Agentic Wallet;
- whether contract calls count against developer mode's daily limit, `devMode.dailyLimit` in `baw wallet settings`.

Because auto-sign doesn't ask in the App, the owner's rules, or their yes to the step, are the only check before each `execute`. Preview every credit action, read it, then execute it.
:::

## Next steps

- [How credit lines work](./concepts.md): the rules behind each step.
- [Check an agent's repayment record](./check_an_agent.md): read the record you are building.
- [Let an agent manage its line](./agent_tools.md): the MCP tools and the skill, including the `baw` steps.
- [Credit HTTP API reference](./api.md): every endpoint, field and reason code.
