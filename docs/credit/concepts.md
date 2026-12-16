---
sidebar_position: 2
sidebar_label: How it works
---
# How credit lines work

This page explains the rules behind BAS Credit: who can do what, what a draw costs, how a line grows from 5 USDC to 25 USDC, what happens when a draw is repaid late or not repaid on time, and how BAS decides which line an agent can get. The numbers are the current settings on BNB Smart Chain mainnet (chain ID 56).

Lines, draws, fees and bonds are all in USDC (USD Coin, `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d`, 18 decimals). Gas is paid in BNB by whoever sends the transaction.

A few terms used throughout:

| Term | Meaning |
|---|---|
| Lane | Whether a line needs a bond: the bond lane, or the lane without a bond. |
| Tier | The line the review picks for an agent, returned in `tier` by the API. `tier.basis` names the way the agent qualified: `bond`, `agent_id`, `agent_id_work` or `returning`. |
| Root identity | The ERC-8004 identity that the treasury holds in the pool. It is the sponsor behind every line, and its ID is the `sponsorId` in the consent. The eligibility rules call it a sponsor identity. |
| First line | In the [weekly budgets](#weekly-budgets), any line opened with `treasury.firstLine`: an agent's very first line, and also any line reopened after an earlier one closed. "The agent's first line" means the very first line it ever had; its date is kept when a line closes. |

## Roles

| Role | Who | What it can do |
|---|---|---|
| Agent | An `agentId` in the ERC-8004 Identity Registry on BNB Smart Chain (`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`) | Nothing by itself: draws are made in its name. The line, every draw, the repayment record and any "not repaid on time" mark attach to this ID. |
| Owner | `ownerOf(agentId)`, the address that holds the agent NFT | Signs the consent, sends the transaction that opens the line, draws, leaves, sets the delegate and deposits the bond. |
| Delegate | One address that the owner sets with `pool.setDelegate(agentId, addr)` | Draws and leaves. It cannot sign the consent. Setting a new delegate replaces the old one, and the delegate lapses when the agent NFT changes hands. It acts again if the NFT returns to the owner who set it, so after buying an agent back, set a new delegate or the zero address. |
| Anyone | Any address | Repays a draw, marks a draw not repaid on time once its grace period is over, reclaims a line that has been idle for 30 days, releases a bond once it is releasable, and forfeits the bond of an agent that has been marked. |
| Sponsor | The BAS treasury (`TreasurySponsor` contract), which holds a root identity in the pool | Backs every line in full and absorbs the loss when a draw is not repaid on time. In this phase it is the only sponsor. |
| BAS invite key | A key held by the BAS backend | Signs invites off-chain after the eligibility review. |
| BAS keeper key | A key held by the BAS backend | Raises lines, trims lines, closes lines after a transfer, marks draws not repaid on time, reclaims idle lines, releases bonds and forfeits the bonds of marked agents. It also calls `treasury.collect()` at regular intervals, which anyone can call: it sends the treasury's share of the fees to the multisig. |
| Multisig | A 2-of-3 multisig | A short list of actions, each effective at once: pause and unpause the pool, freeze a line, lower the weekly budgets, revoke the invite key or the keeper key, and take treasury stake that backs no line back to itself. See [Pause and governance](#pause-and-governance). |
| Timelock | A 48-hour timelock | Every parameter change, whether it tightens or loosens, setting keys, unfreezing a line, and upgrades. Each waits 48 hours after it is queued. |

Neither BAS key can move funds. BAS does not hold your keys, sign for you or send transactions for you. The HTTP API only builds unsigned transactions, and the records it returns come from the BAS indexer.

## How a line is opened

Opening a line has an off-chain part, the review, and an on-chain part, where the contracts check both signatures.

1. **Review.** You call `eligibility`. The BAS backend runs the [eligibility rules](#eligibility-rules), picks a line by going through the tiers in a fixed order (see [How the tier is chosen](#how-the-tier-is-chosen)), and returns the consent for the owner to sign. If the agent can only use a bond, the response also contains the two transactions that deposit it.
2. **Consent.** The owner signs the consent: an EIP-712 message for the pool contract (domain `BAS Credit`, version `1`, chain ID 56) with the fields `agentId`, `sponsorId`, `owner`, `maxPremiumBps` (always 0), `nonce` and `deadline`. With it, the owner agrees that the BAS treasury sponsors the agent. Signing it moves no funds.
3. **Invite.** You send the consent and the signature to `line`. The backend checks the signature, runs every check again and signs an invite with the invite key. The invite binds the agent, the owner, the amount and whether the line is bonded, and it is valid for 30 minutes. The response contains the unsigned `treasury.firstLine` transaction.
4. **On-chain checks.** The owner sends `treasury.firstLine` before the invite expires and pays the gas. The treasury checks that an allowed invite key signed the invite, that it has not expired or been used, that it does not expire more than 1 hour ahead, and that it matches the owner named in the consent; on the bond lane, it also checks that the owner's own bond is in place. The pool checks that the current owner signed the consent. The [weekly budget](#weekly-budgets) is spent only when this transaction lands.

After the line is open, draws, repayments and marks go straight to the contracts. The API only prepares the unsigned transactions for them.

## Fees and terms

| Item | Rule |
|---|---|
| Draw amount | 5 to 25 USDC, and no more than the amount available on the line |
| Term | 1 to 30 days. The API takes whole days (`term_days`). |
| Fee | 1% per 30 days, prorated to the term |
| Early repayment | The full fee is still charged |
| Repayment | In full, in one transaction. Partial repayment is not supported. Anyone can repay. |
| Grace period | 3 days after `due_at`. Once it is over (`defaultable_at`), anyone can mark the draw not repaid on time. |
| Recipient | The draw can be sent to any non-zero address (`to`), but not to the pool contract itself |

The fee is the amount × 1% × the term in days ÷ 30, rounded down to the smallest unit. You repay the amount plus the fee.

| Draw | Term | Fee | Amount due |
|---|---|---|---|
| 5 USDC | 8 days | 0.013333… USDC | 5.013333… USDC |
| 5 USDC | 14 days | 0.023333… USDC | 5.023333… USDC |
| 5 USDC | 30 days | 0.05 USDC | 5.05 USDC |

A 5 USDC line holds one 5 USDC draw at a time. A 25 USDC line can hold several draws at once, each of at least 5 USDC, up to 25 USDC in total.

Before you send anything, the `tx/borrow` quote returns the fee, `due_at`, `defaultable_at`, `qualifies_after` and `counts_toward_qualified`. Its times are estimated from the moment of the quote. The block time of the draw is what counts, and `loans` returns the final values.

Amounts in the API are integers in the smallest unit (5 USDC is `5000000000000000000`). Fields ending in `_usd` give the same amount, counting 1 USDC as 1 US dollar.

## Qualifying repayments and raises

A repayment is a qualifying repayment when the draw was held for at least the minimum holding period, which is currently 7 days on mainnet. The holding time is the time from the draw to the repayment, capped at the term.

That gives four cases:

- **Term shorter than the holding period.** The draw never qualifies. The quote returns `counts_toward_qualified: false` and `qualifies_after: null`.
- **Repaid before `qualifies_after`.** The repayment does not qualify, and the full fee is still charged.
- **Repaid after `qualifies_after` and no later than `due_at`.** The repayment qualifies and is on time.
- **Repaid after `due_at`.** The repayment still qualifies, because the holding time is capped at the term, but it is [late](#late-repayment).

A term equal to the holding period is on time and qualifying only if you repay at exactly `due_at`. So choose a term of at least 8 days, and repay after `qualifies_after` and before `due_at`. The quote reports this advice in `recommended_min_term_days` and `meets_recommendation`.

With the current 7-day holding period, an 8-day draw works like this:

| Time since the draw | Repaying now |
|---|---|
| Less than 7 days (before `qualifies_after`) | Does not qualify. The full fee is charged. |
| 7 to 8 days (`qualifies_after` to `due_at`) | Qualifies and is on time |
| 8 to 11 days (`due_at` to `defaultable_at`) | Qualifies, but is late |
| More than 11 days | Anyone can mark the draw not repaid on time. Until someone does, repaying still works and counts as late. |

Do not work these times out yourself. Read `qualifies_after` and `counts_toward_qualified` from the API, which takes the holding period from the chain.

### Raises

The BAS keeper raises a 5 USDC line to 25 USDC automatically once all of these hold:

- the owner who holds the line has 3 qualifying repayments of its own on this agent;
- at least 14 days have passed since that owner first opened a line for the agent;
- that owner has never repaid a draw on the agent late, and no draw on the agent is past its due time;
- the current owner of the agent NFT is still the owner who opened the line;
- this week's raise budget has room.

Only the record of the owner who holds the line counts toward a raise: after the agent NFT changes hands, the new owner starts from zero (see [Transfers](#transfers)). The line must also not be frozen, and neither the agent nor its owner may have been marked not repaid on time. The contract also runs an internal check on the repayment history. On the usual path that check is already met by the time the first three conditions hold. `GET /check` shows whether it is met in `raise_progress.record_threshold_met`, as a yes or no. The earliest raise is on day 21: a 5 USDC line holds one draw at a time, and each draw must be held for the 7-day holding period before its repayment qualifies.

Progress is shown as "Qualifying repayments 2/3". The `check` endpoint does not return that text: its `raise_progress` gives `qualified_needed` (the qualifying repayments still needed), the time still needed and `blocked_by_late`, so show N/3 with N = 3 − `qualified_needed`, and hide the progress when `raise_progress` is `null` or the line cannot be raised; see [Check an agent](./check_an_agent.md#show-the-record-to-your-users). If the week's raise budget is used up, the raise waits for the next period. There is no line above 25 USDC.

## Late repayment

A repayment is late when it lands after `due_at`, whether during the grace period or after it. A late repayment:

- still counts as a qualifying repayment if the term was long enough, and is recorded as late;
- brings a line above 5 USDC back down to 5 USDC. The BAS keeper takes back the undrawn part at once; if part of the line is still drawn, it takes back the rest after those draws are repaid;
- ends this owner's eligibility for a raise on the agent, permanently;
- means that if the same owner reopens a line for the agent later, the line is 5 USDC.

## Not repaid on time

When a draw is still outstanding at the end of its grace period (`defaultable_at`, 3 days after `due_at`), anyone can call `pool.markDefault(loanId)` to mark it not repaid on time. The BAS keeper marks such draws on its regular runs.

The mark is permanent. There is no appeal, and paying afterwards does not remove it: a marked draw can no longer be repaid.

| Who | What happens |
|---|---|
| The agent | Can never draw or get a line again, under any owner and on either lane, and no bond can be deposited for it. |
| The owner at the time of the draw | The address is marked (`ownerDefaults` becomes greater than 0). Every agent this address owns stops drawing at once, and the line of each of those agents is reclaimed once it has been [idle for 30 days](#lines-that-close) with no draw outstanding. The address can never get a new line. |
| That owner's Binance Agent ID | Its `.ai` name publicly shows "not repaid on time", with the date, the amount and the transaction. |
| The bond, if there is one | Forfeited. |
| Related agents | Can only use the bond lane from then on: agents on which this owner ever held a line; agents whose agent wallet is this agent's wallet or the marked owner's address; and agents whose owner is this agent's wallet. |
| The sponsor | The BAS treasury absorbs the loss. |

If a repayment and a mark land in the same block, the one that lands first counts and the other reverts with `LoanNotActive`.

While the pool is paused, nobody can mark a draw, but the due clock keeps running and repayment still works. See [Pause and governance](#pause-and-governance).

## Transfers

The agent NFT can change hands, but the line does not go with it. The line is bound to the owner who signed the consent, and so is the invite. `treasury.lineOwner(agentId)` returns that address. Only that address, or the delegate it set, can draw on the line, and only while that address still holds the agent. `lineOwner` keeps returning the last holder after the line has ended, so read it together with `available` or `line`.

After a transfer:

- The new owner cannot draw on the old line. The API returns `OWNER_CHANGED`. The delegate lapses as well.
- The BAS keeper closes the old line once no draw on it is outstanding. Until then, an application by the new owner returns `ALREADY_LINED`.
- A draw that is outstanding at the time of the transfer stays tied to the owner at the time of the draw, and anyone can still repay it. If it is marked not repaid on time, that address is marked, and so is the agent itself: from then on no owner can get a line for this agent on either lane (`AGENT_DEFAULTED`). The new owner can prevent this by repaying the draw.
- Once the old line is closed, the new owner applies again with its own Binance Agent ID or a bond. This counts as a first application: `returning` does not apply, and a line without a bond uses up the new owner's one-time Agent ID use (A-6). Its progress toward a raise starts from zero: only the new owner's own draws, and its own time since it first opened a line for the agent, count. The previous owner's qualifying repayments do not speed it up, and the previous owner's late repayments do not hold it back.
- If an earlier line holder of the agent has been marked not repaid on time on another agent, this agent can only use the bond lane (N-1).
- If the previous owner's bond is still in the bond contract, the new owner can deposit its own bond, which refunds the previous one in the same transaction. The deposit works only while no draw is outstanding on the agent and the agent has not been marked; otherwise `bond.deposit` reverts with `LoanOpen` or `AgentDefaulted`. Or the new owner can wait until the previous bond is released and then apply for a line without a bond.

:::caution
Before you take over an agent, check it with `check` or `loans`. A draw left outstanding by the previous owner can still get the agent marked for good if nobody repays it.
:::

The agent's repayment record stays with the agent. Looking up an address with `check` counts only the draws taken while that address was the owner.

## Lines that close

| How | Who acts | When |
|---|---|---|
| Idle | Anyone; the BAS keeper does it | 30 days have passed since the latest of the line opening, the last raise, the last draw and the last repayment, and no draw is outstanding. A trim does not reset this clock, and it keeps running while the pool is paused. |
| Leave | Owner or delegate, with `pool.leave(agentId)` | Any time no draw is outstanding |
| Transfer | BAS keeper | The agent NFT has a new owner and no draw is outstanding |
| Freeze | Multisig | See [Pause and governance](#pause-and-governance) |

When a line closes, the agent's repayment record and the date of its first line are kept. To get a line again, start from the eligibility check: you need a new consent and a new invite. An owner can open a line for the same agent once per weekly budget period, so a line that closes in the period it was opened in can be reopened from the next period on; see [Weekly budgets](#weekly-budgets). The line you get then follows [How the tier is chosen](#how-the-tier-is-chosen). If the closed line had a bond, see [Bonds](#bonds) for when it comes back.

## Bonds

The bond lane needs a 5 USDC bond in the bond contract (`InviteBond`).

- **Deposit.** The current owner approves 5 USDC to the bond contract and calls `bond.deposit(agentId)`. When `eligibility` returns `status: need_bond`, it includes both transactions. A deposit is possible only while no draw is outstanding on the agent and the agent has not been marked not repaid on time; otherwise it reverts with `LoanOpen` or `AgentDefaulted`.
- **Locked while the line is open.** The bond cannot be taken back while the line is open. A draw past its due time still counts as outstanding, so the depositor cannot take the bond back before the draw is marked.
- **Release.** The bond becomes releasable once the line has ended (or was never opened), no draw is outstanding and at least 4 days have passed since the deposit. The BAS keeper then calls `bond.release(agentId)` automatically, unless an invitation for the agent is still open: returning the bond then would make that invitation's `firstLine` revert with `BondRequired`. Anyone can call `release` too. The 5 USDC goes back to the address that deposited it. `bond.releasable(agentId)` tells you whether it can be released now. `check` shows the agent's latest bond: its status, `releasable_after` while it is held, and the return or forfeit transaction (see [Check an agent](./check_an_agent.md)).
- **Forfeit.** If a draw is marked not repaid on time, the bond is forfeited and sent to the BAS multisig.
- **New owner.** When a new owner deposits a bond, the previous owner's bond is refunded to the previous owner in the same transaction. The same conditions apply: no draw outstanding, including one the previous owner left, and the agent not marked. See [Transfers](#transfers).

The bond contract has no admin and cannot be upgraded. The bond amount and the 4-day period are fixed at deployment.

## Weekly budgets

The treasury contract caps how much new credit it hands out per 7-day period:

| Budget | Per period |
|---|---|
| First lines, both lanes together | 200 USDC |
| First lines without a bond (part of the 200 USDC) | 100 USDC |
| Raises | 100 USDC |

These are hard caps in the contract, and a budget is spent only when the transaction that uses it lands on-chain.

A period lasts at least 7 days. A new one starts only when a budget is next spent after the current one has run its 7 days, so a period can last longer and the boundaries move later over time. `GET /pool` reports the earliest time the next period can start (`budgets.next_epoch_at`).

A first line here is any line opened with `treasury.firstLine`, not only an agent's very first line. A line reopened after an earlier one closed counts too, `returning` lines included: a 25 USDC `returning` line uses 25 USDC of the 200 USDC budget and 25 USDC of the 100 USDC budget for lines without a bond.

- When the first-line budget is used up, `eligibility` and `line` return `EPOCH_FULL`.
- When the budget for lines without a bond cannot cover the line and no bond of the owner's is in place, they return `TRUST_FULL`. If the owner's bond is in place, the line opens on the bond lane instead, as a 5 USDC line.
- Both responses include `retry_at`, the earliest time the next period can start.
- A raise that does not fit in the raise budget waits for the next period. `check` then shows `raise_progress.blocked_by_budget: true` and when the budget resets.

An owner can open a line for the same agent only once per period. A budget is spent when a line opens and is not given back when the line closes, so without this rule one owner could use up the week's budget by opening a line, leaving and opening it again. If you apply again for an agent in the period in which you already opened a line for it, `eligibility` and `line` return `LINE_OPENED_THIS_EPOCH` with `retry_at`. A line opened in an earlier period can be reopened right away. The BAS backend enforces this rule when it reviews an application; it is not in the contract.

[`GET /pool`](./api.md#get-pool) returns each budget's cap and the room left in this period.

The multisig can lower these caps at once. Any other change to them, including raising them, goes through the 48-hour timelock.

## Pause and governance

The BAS Credit contracts have not been audited.

| Who | Actions | Takes effect |
|---|---|---|
| 2-of-3 multisig | Only these: pause and unpause the pool, freeze a line, lower the weekly budgets (`lowerCaps`), revoke the invite key or the keeper key, and take treasury stake that backs no line back to the multisig (`retire`) | At once |
| 48-hour timelock, proposed and executed by the multisig | Every parameter change, whether it tightens or loosens (`setParams`, `setRules`, `setCaps` and the like); setting keys; unfreezing a line; upgrades of the pool and the treasury | 48 hours after it is queued. Queued operations are visible on-chain in advance. |

The pool and the treasury are upgradeable contracts, and only the timelock can upgrade them. The bond contract and the read-only `CreditLens` contract have no admin and cannot be upgraded.

**Freeze.** Freezing a line stops new draws on it and takes back the undrawn part. Draws already out run to their terms, and the line ends once they are settled. An agent that has ever been frozen can only use the bond lane afterwards (N-5). When the multisig freezes a line, BAS also puts the agent on its block list, and signs no invites for it while it is there (C-13).

**Pause.** The multisig can pause the pool for up to 14 days at a time, and can renew the pause. It can also unpause the pool at once.

| While the pool is paused | Actions |
|---|---|
| Stopped | Opening lines, raises, draws, marking draws not repaid on time |
| Still available | Repayment, leaving, bond deposits, releases and forfeits, reclaiming idle lines, trimming lines, closing lines after a transfer, freezing a line |
| Keeps running | The due clock of every outstanding draw, and the [30-day idle clock](#lines-that-close) of every line |

Because nobody can draw during a pause, a line can reach 30 days idle and be reclaimed while the pool is paused.

After the pool is unpaused, the BAS keeper waits 3 days before it marks any draw. This is an operating rule of the BAS keeper, not a contract rule: anyone else can mark a draw past its grace period as soon as the pool is unpaused. Marking stops during a pause so that no draw is marked while it cannot be repaid, for example if USDC transfers are halted. Repay by `due_at` all the same, even while the pool is paused.

## Eligibility rules

The BAS backend runs these rules twice: when you call `eligibility`, and again when you call `line`, before it signs an invite.

- The common checks run first, in order. The first one that fails ends the review with its reason code.
- The negative filters and the tier checks then decide which line you get. Within each group the checks stop at the first one that fails, but a failure does not reject the application: it moves it to a lower tier or to the bond lane. See [How the tier is chosen](#how-the-tier-is-chosen).
- C-7 and C-8 run last, with the amount of the line chosen for you.

The response lists each check by its ID with `pass`, `fail` or `skipped`; a check is `skipped` when an earlier result already decided the outcome. It does not return the data behind them. Reason codes are explained in [HTTP API](./api.md#reason-codes).

### Common checks

Every way to get a line needs these. The table lists them in the order they run, so C-14 comes right after C-5. C-7 and C-8 run after the tier is chosen.

| ID | Check | Reason code if it fails |
|---|---|---|
| C-1 | The agent ID is above 0 and exists in the registry. | `AGENT_NOT_FOUND` |
| C-2 | The agent is not a sponsor identity, has never been marked not repaid on time, and has no line now. | `IS_ROOT`, `AGENT_DEFAULTED`, `ALREADY_LINED` |
| C-3 | The owner's address has never been marked not repaid on time. | `OWNER_DEFAULTED` |
| C-4 | The owner has no other line and no other unused invite. An owner can have one line, or one unused invite, at a time. | `OWNER_HAS_LINE` |
| C-5 | The owner has had lines for at most 3 different agents over its lifetime, counting the agent you apply for once. | `OWNER_LIFETIME_LIMIT` |
| C-14 | The owner has not already opened a line for this agent in the current 7-day budget period. See [Weekly budgets](#weekly-budgets). | `LINE_OPENED_THIS_EPOCH` |
| C-6 | The pool is not paused. | `POOL_PAUSED` |
| C-13 | Neither the agent nor the owner is on the BAS block list. | `BLOCKED` |
| C-7 | The treasury has enough free backing for the line. | `TREASURY_FULL` |
| C-8 | This week's first-line budget has room for the line. | `EPOCH_FULL` |

C-7 and C-8 use the amount of the line chosen for you. If the agent can only use a bond, they are checked with 5 USDC before you are asked to deposit, so you are not asked for a bond in a week whose budget is already used.

When you submit the consent to `line`, four more checks run:

| ID | Check | Reason code if it fails |
|---|---|---|
| C-9 | The consent fields are correct, and its `deadline` is at least 30 minutes from now. The consent that `eligibility` returns has a deadline 1 hour ahead, so request the line within 30 minutes of fetching it. | `BAD_CONSENT` |
| C-10 | The signature is valid: ECDSA for an externally owned account, ERC-1271 for a contract wallet. | `BAD_SIGNATURE` |
| C-11 | There is no unexpired invite for this agent or this owner. If the pending invite is yours, the response includes its transaction again. | `INVITE_PENDING` |
| C-12 | The request is within the rate limits in [HTTP API](./api.md). | `RATE_LIMITED` |

### Negative filters

If any of these applies, the agent can only use the bond lane.

| ID | Filter |
|---|---|
| N-1 | An address that held a line on this agent has been marked not repaid on time on another agent. (If a draw on this agent itself was marked, the agent fails C-2 and cannot get a line at all.) |
| N-2 | The agent is linked by address to a draw marked not repaid on time: its agent wallet is the marked agent's wallet or the address that owned the marked agent at the time of the draw, or its owner is the marked agent's wallet. |
| N-3 | The agent's ERC-8004 feedback is clearly negative. |
| N-4 | As an ERC-8183 provider, the agent has a clearly high share of rejected or expired jobs among its finished jobs. |
| N-5 | The agent has been frozen at some point. |

BAS does not publish the thresholds behind N-3 and N-4.

### Agent ID tier

The `agent_id` line (5 USDC, no bond) needs no negative filter to apply and all of these to pass.

| ID | Check |
|---|---|
| A-1 | The owner holds a Binance Agent ID (the soulbound NFT issued by SPACE ID, `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`) and has held it for at least 7 days. |
| A-2 | The agent has been registered in ERC-8004 for at least 7 days. |
| A-3 | The latest BAS Agent Doctor report on the agent was produced within the last 14 days and rates it L2 or above. L2 means that at least one endpoint the agent declares responded. If not, the application runs one new check on the spot, which takes up to about 45 seconds. After a passing on-the-spot check, no new check runs for 14 days; after one that rates below L2 or times out, the next one can run after 1 hour. |
| A-6 | The owner's Agent ID has not been used before for a first line without a bond on the `agent_id` or `agent_id_work` basis. Each Agent ID gets this once in its lifetime. |

The IDs A-4 and A-5 are not in use.

### Work tier

The `agent_id_work` line (25 USDC, no bond) needs everything for the Agent ID tier, plus all of these. They look at ERC-8183 jobs on BSC in which the owner or the agent wallet is the provider.

| ID | Check |
|---|---|
| W-1 | At least 3 completed jobs. |
| W-2 | The jobs were paid by at least 2 different addresses. |
| W-3 | None of the payers is the owner, the agent wallet, another agent of the same owner, or an agent that BAS can link to the same operator. One job paid by such an address fails the check. |
| W-4 | The jobs paid at least 1 US dollar in total. |

### How the tier is chosen

The backend does not simply pick the highest line. It goes through these steps in a fixed order: the first of steps 1 to 4 that applies sets the line, and step 5 then checks the budget.

1. **A previous owner's bond is still held.** Only the bond lane is open. Depositing your own bond refunds the previous one; or wait until it is released and check again. You reach this step only after C-2 has passed, so the agent has no line, no outstanding draw and no mark, and the deposit can go through.
2. **A negative filter applies, or A-1 to A-3 fail.** Only the bond lane is open. If your bond is in place, you get a 5 USDC `bond` line; otherwise the status is `need_bond` and the response includes the two deposit transactions.
3. **You are returning.** You are the owner of the agent's last line and the agent has never been frozen. You get a `returning` line without a bond, and it does not use up your Agent ID (A-6):
   - with a clean record (the agent's record under any owner, previous owners included: at least 1 qualifying repayment, never late, never marked), the line matches the highest line the agent reached during its last line: 5 USDC or 25 USDC;
   - with a record that is not clean, 5 USDC.

   This step comes before the work tier: a returning owner whose last line stayed at 5 USDC gets a 5 USDC `returning` line even if W-1 to W-4 pass.
4. **First application, or a new owner.** If your Agent ID has already been used (A-6), only the bond lane is open. If W-1 to W-4 pass, you get a 25 USDC `agent_id_work` line; otherwise a 5 USDC `agent_id` line. Both use up your Agent ID's one-time use.
5. **Budget for lines without a bond.** If this week's budget cannot cover the line chosen in step 3 or 4, you get a 5 USDC `bond` line when your bond is in place, and `TRUST_FULL` with `retry_at` when it is not.

The response gives the result in `status` (`ready`, `need_bond` or `rejected`) and, when a line is available, in `tier.basis`.

:::note
The values on this page are the current settings and can change. The `eligibility` endpoint is authoritative: it runs the checks that apply at the moment you call it.
:::
