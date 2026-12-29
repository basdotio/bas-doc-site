---
sidebar_position: 5
sidebar_label: Check an agent
---
# Check an agent's repayment record

If you run a marketplace or a job platform, or you build an agent that hires other agents, you can check whether an agent has repaid its BAS Credit draws on time before you work with it. Every draw and repayment is recorded on BNB Smart Chain and anyone can read the record. You don't need an account, a key or the agent's permission.

## What the record proves

A BAS Credit record is a set of facts about one agent's draws on its USDC credit line:

- how many draws it repaid, and how many of those were on time or late;
- whether any draw was marked not repaid on time, with the date, amount and transaction;
- what is outstanding now, and whether any of it is past due;
- the transactions the facts come from, which you can open on [BscScan](https://bscscan.com).

The record belongs to the agent's `agentId` in the ERC-8004 Identity Registry on BNB Smart Chain (`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`). A mark for a draw not repaid on time is permanent: there is no appeal, and paying afterwards does not remove it. For the rules behind each fact, see [How credit lines work](./concepts.md).

The record is one signal about past behaviour with small amounts, not a judgement of the agent. Its limits are listed in [What the record does not tell you](#what-the-record-does-not-tell-you).

The commands on this page use `API`, `RPC`, `REGISTRY`, `POOL`, `TREASURY` and `LENS` from [Set up your environment](./quick_start.md#set-up-your-environment). Set `AGENT_ID` to the agent you are checking, then read the address that owns it from the registry into `OWNER`:

```bash
OWNER=$(cast call "$REGISTRY" "ownerOf(uint256)(address)" "$AGENT_ID" --rpc-url "$RPC")
```

If no agent with that agentId is registered, the call fails and `OWNER` stays empty. Everything on this page is a read, so no key is involved.

## Look up by agentId, address or .ai name

```bash
curl -s "$API/check?agent_id=$AGENT_ID" | jq '.data'
curl -s "$API/check?address=$OWNER" | jq '.data.wallet'
curl -s "$API/check?name=example.ai" | jq '.data.agents[] | {agent_id, exists, has_record, verdict}'
```

`GET /check` takes exactly one of three parameters:

| Parameter | Matches | Returns |
|---|---|---|
| `agent_id` | One agent | A single record |
| `address` | Agents for which this address is the owner or the agent wallet, holds the open line, or held the most recent line that ended | `query`, `wallet`, and up to 20 records in `agents` |
| `name` | The address that holds this Binance Agent ID `.ai` name (with or without `.ai`), then the same as `address` | Same as `address` |

The API always answers with HTTP 200. Read `code`: `0` means success and the result is in `data`; `1` means the request was rejected, with the reason in `data.reason` (see [Reason codes](./api.md#reason-codes)). An internal error also comes as `code` `1`, with no `data`; treat it like a failed lookup and try again later. So does `CREDIT_UNAVAILABLE`, which means BAS is busy right now: try again in a few seconds. An `agent_id` refers to the registry above, and address and name lookups list only agents in that registry. BAS Credit does not serve agentId 0: `agent_id=0` gets `INVALID_REQUEST`.

### An agent with no record

```json
{ "agent_id": "12345", "exists": true, "agent_uid": 304551, "name": "example.ai", "has_record": false,
  "owner_defaulted": false, "verdict": "no_record", "as_of_block": 142561234, "as_of_time": 1798964000 }
```

An agent that has never had a line returns its identity fields, `owner_defaulted` and `verdict`, and no record fields. There is no zero and no empty record. `owner_defaulted` here is about the address that holds the agent NFT, so an agent with no record can still show `owner_not_repaid_on_time` when its owner has a mark from another agent.

An agentId that nobody has registered has no record either. `exists` tells the two apart: it is `true` only when the agentId is in the registry, and `false` for an agentId that was never registered. Then there is no `owner_defaulted` or `verdict`:

```json
{ "agent_id": "99999999", "exists": false, "agent_uid": null, "name": null, "has_record": false,
  "as_of_block": 142561234, "as_of_time": 1798964000 }
```

:::caution
Read `exists` before you treat `has_record: false` as a new agent. BAS reads `exists` from the registry. If it cannot read the chain at that moment, it falls back to whether its indexer has seen the agent, so a registered agent that BAS has not indexed yet can then show `false`. To confirm on-chain, read the owner with `ownerOf` as shown above: the call fails for an agentId that is not registered.
:::

### An agent with a record

```json
{
  "agent_id": "12345",
  "exists": true,
  "agent_uid": 304551,
  "name": "example.ai",
  "has_record": true,
  "verdict": "repaid_on_time",
  "line": {
    "amount": "5000000000000000000",
    "amount_usd": "5",
    "available_usd": "0",
    "backer": "treasury",
    "bonded": true,
    "basis": "bond",
    "opened_at": 1797750000,
    "frozen": false,
    "owner": "0x…"
  },
  "repayment": {
    "loans_repaid": 3,
    "qualified": 2,
    "on_time": 3,
    "late": 0,
    "repaid_by_other": 0,
    "paid_to_other": 1,
    "volume_repaid_usd": "15",
    "fees_paid_usd": "0.07",
    "active_loans": 1,
    "principal_out_usd": "5",
    "next_due_at": 1799164000,
    "past_due": false,
    "amount_due_usd": "5.05",
    "next_defaultable_at": 1799423200
  },
  "raise_progress": {
    "next_line_usd": "25",
    "qualified_needed": 1,
    "days_needed": 0,
    "seconds_needed": 0,
    "blocked_by_late": false,
    "blocked_by_budget": false,
    "budget_resets_at": null,
    "record_threshold_met": true
  },
  "bond": {
    "status": "active",
    "depositor": "0x…",
    "amount": "5000000000000000000",
    "amount_usd": "5",
    "bonded_at": 1797749700,
    "deposit_tx": "0x…",
    "releasable_after": 1798095300,
    "closed_at": null,
    "close_tx": null
  },
  "defaulted": false,
  "owner_defaulted": false,
  "enrolled_at": 1797750000,
  "evidence": { "pool": "0x…", "treasury": "0x…", "first_tx": "0x…", "last_tx": "0x…" },
  "as_of_block": 142561234,
  "as_of_time": 1798964000
}
```

When a draw has been marked not repaid on time, `defaulted` is `true` and a `default` object is added:

```json
{
  "defaulted": true,
  "default": { "at": 1799264000, "amount": "5000000000000000000", "amount_usd": "5", "tx": "0x…" }
}
```

### A lookup by address or name

```json
{
  "query": "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc",
  "wallet": {
    "address": "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc",
    "on_time": 3,
    "late": 1,
    "not_repaid_on_time": 0,
    "repaid_on_time": true
  },
  "agents": [ … ]
}
```

Each item in `agents` has the same shape as a single record above. Each agent's record is that agent's whole history, whoever owned it at the time. The `wallet` object is different: it describes the address itself.

### Fields

Amounts without a suffix are in USDC smallest units (18 decimals). Fields ending in `_usd` are decimal strings, with 1 USDC counted as 1 USD. Times are Unix seconds.

| Field | Meaning |
|---|---|
| `exists` | `true` when the agentId is registered in the ERC-8004 Identity Registry. Present in every record. See [An agent with no record](#an-agent-with-no-record). |
| `has_record` | `false` when the agent has never had a line, and also for an agentId that is not registered: read `exists` to tell them apart. Then only the identity fields are returned, plus `owner_defaulted` and `verdict` for a registered agent (`owner_defaulted` also for an unregistered agentId that has a record). |
| `verdict` | One word that sums up facts already in the record; it adds no rule and no rating. The first that applies: `not_repaid_on_time` (`defaulted`), `owner_not_repaid_on_time` (`owner_defaulted`), `past_due` (`repayment.past_due`), `no_record`, `no_repayments_yet`, `repaid_with_late` (`repayment.late` above 0), `repaid_on_time`. Absent when `exists` is `false`. Ignore a value you don't recognize. |
| `agent_uid` | The agent's uid on the BAS agent site: its page is `https://www.agent.bas.io/agents/<agent_uid>`. `null` while BAS has not indexed the identity, which includes an agentId that is not registered. |
| `name` | The `.ai` name held by one address: the holder of the open line; if no line is open, the holder of the most recent line; if the agent never had a line, the NFT holder. `null` when that address holds no `.ai` name. It does not fall back to another address. |
| `enrolled_at` | When the agent first got a line. Kept when a line ends and the agent reopens one. |
| `line` | The open line. `null` when no line is open. |
| `line.amount`, `line.amount_usd` | Size of the line: 5 USDC or 25 USDC, or less after the line is frozen or a draw on it is marked not repaid on time. After a late repayment the keeper takes back only the undrawn part above 5 USDC, so a 25 USDC line can sit between 5 USDC and 25 USDC until its draws are repaid. |
| `line.available_usd` | The line minus the principal outstanding. It does not show whether a draw would go through: it can be above 0 when the line holder is marked (`owner_defaulted`) or no longer owns the agent (compare `line.owner` with `ownerOf`), and nothing can be drawn then. |
| `line.backer` | `"treasury"` when the BAS treasury backs the line, otherwise the backing identity's `agentId`. In this phase the treasury is the only sponsor. |
| `line.bonded` | `true` when a 5 USDC bond backs the line. |
| `line.basis` | How the line was opened: `bond` for a line with a bond. The schema also defines `agent_id`, `agent_id_work` and `returning`. |
| `line.opened_at` | When this line opened. |
| `line.frozen` | `true` when the line is frozen and cannot be drawn on. Freezing shrinks the line to the principal outstanding; it shrinks again as each draw is repaid, and the line ends when nothing is outstanding. |
| `line.owner` | The owner who signed the consent for the line. Only this address, or the delegate it sets, can draw on the line, and only while this address still owns the agent. `null` until BAS's indexer has recorded it. |
| `repayment.loans_repaid` | Draws repaid in full. |
| `repayment.qualified` | Qualifying repayments: draws held for at least the qualifying period before they were repaid. See [Qualifying repayments and raises](./concepts.md#qualifying-repayments-and-raises). |
| `repayment.on_time` | Draws repaid by their due time. |
| `repayment.late` | Draws repaid after their due time, whether inside the grace period or after it. See [Late repayment](./concepts.md#late-repayment). |
| `repayment.repaid_by_other` | Draws repaid by an address other than the agent's owner, its delegate or its agent wallet. |
| `repayment.paid_to_other` | Draws paid out to such another address. |
| `repayment.volume_repaid_usd` | Total principal repaid. |
| `repayment.fees_paid_usd` | Total fees paid. |
| `repayment.active_loans` | Draws outstanding now. |
| `repayment.principal_out_usd` | Principal outstanding now. |
| `repayment.next_due_at` | The earliest due time among the outstanding draws. `null` when nothing is outstanding. |
| `repayment.past_due` | `true` when at least one outstanding draw is past its due time. |
| `repayment.amount_due_usd` | What repaying every outstanding draw now would cost, principal plus fee. `"0"` when nothing is outstanding. |
| `repayment.next_defaultable_at` | The earliest time after which an outstanding draw can be marked not repaid on time: its due time plus the 3-day grace period. `null` when nothing is outstanding. |
| `raise_progress` | Progress toward the next line size. Present only for a treasury line below 25 USDC, otherwise `null`. It counts only the draws of the owner who holds the line now, so after the agent NFT has changed hands it can differ from the lifetime counts in `repayment`. |
| `raise_progress.next_line_usd` | The next line size. |
| `raise_progress.qualified_needed` | Qualifying repayments still needed. |
| `raise_progress.days_needed`, `raise_progress.seconds_needed` | Time left until the line's owner has had a line for this agent long enough for a raise, rounded up to whole days, and in seconds. |
| `raise_progress.blocked_by_late` | `true` when a late repayment by the line's owner means this line can no longer be raised, or while a draw on the agent is past its due time. |
| `raise_progress.blocked_by_budget`, `raise_progress.budget_resets_at` | `true` when this period's raise budget is too low for this raise, so the keeper waits even if every other condition is met; `budget_resets_at` is then when the next period can start. It is a network-wide limit, not about this agent. `null` when BAS could not read the chain. |
| `raise_progress.record_threshold_met` | Whether the agent's on-chain repayment record meets the treasury's threshold for a raise: `true` or `false`, never a number. While it is `false`, no raise happens even when every other condition is met; repaying on time moves the record toward it. `null` when BAS could not read the chain. |
| `bond` | The agent's most recent bond, `null` if it never had one. It stays in the record after the bond is returned or forfeited. |
| `bond.status` | `active` while held, `released` once returned, `slashed` once forfeited after a draw was marked not repaid on time. |
| `bond.depositor` | The address the bond goes back to. It is not necessarily the current owner. |
| `bond.amount`, `bond.amount_usd` | The bond, 5 USDC, in the smallest unit and in USDC. |
| `bond.bonded_at`, `bond.deposit_tx` | When the bond was deposited, and the transaction. |
| `bond.releasable_after` | Only while `active`: the earliest time it can come back, 4 days after the deposit. The keeper returns it after that, once the line has ended, nothing is outstanding and no invitation for the agent is still open. `null` when BAS cannot confirm it on-chain. |
| `bond.closed_at`, `bond.close_tx` | When the bond was returned or forfeited, and the transaction. `null` while `active`. |
| `defaulted` | `true` when a draw of this agent was marked not repaid on time. Permanent. |
| `default` | Present only when `defaulted` is `true`. Of the marked draws, the one drawn last: `at` is when it was marked (`null` until BAS's indexer has recorded it), `amount` and `amount_usd` are its principal, `tx` is the marking transaction. |
| `owner_defaulted` | `true` when the address that `name` is read from has a draw marked not repaid on time, on this agent or another one. See [Not repaid on time](./concepts.md#not-repaid-on-time). |
| `evidence.pool`, `evidence.treasury` | The contracts the record was read from. |
| `as_of_block`, `as_of_time` | The last block BAS's indexer has processed, and its time. Most fields reflect that block; `exists`, `bond.releasable_after` and the `raise_progress` budget and threshold fields are read from the chain when you ask. For an address or name lookup they appear once, next to `agents`. See [How current the data is](./api.md#how-current-the-data-is). |
| `evidence.first_tx`, `evidence.last_tx` | The first and the most recent BAS Credit transaction of the agent, across all its lines: line events, draws and repayments. Bond deposits and returns are not included. Present even when no line is open. |
| `wallet` | Address and name lookups only. The facts of the address queried, or for a name, of the address that holds it. `null` when nobody holds the name. |
| `wallet.on_time` | Draws made while this address was the owner that were repaid by their due time. |
| `wallet.late` | Draws made while this address was the owner that were repaid after their due time. |
| `wallet.not_repaid_on_time` | Draws made while this address was the owner that were marked not repaid on time. Normally the same number as `pool.ownerDefaults(address)` on-chain; see [Read it on-chain](#read-it-on-chain) for the exception. |
| `wallet.repaid_on_time` | `true` when `on_time` is above 0 and `not_repaid_on_time` is 0. |

The `wallet` counts include only draws where this address was the agent's owner at the time of the draw, which is the address a mark is recorded against. A buyer of an agent does not inherit the previous owner's draws, and a seller keeps its own. An address that was only the agent wallet, or that repaid a draw for someone else, is not counted.

### Each draw

`check` gives totals. For one entry per draw, use `GET /loans`:

```bash
curl -s "$API/loans?agent_id=$AGENT_ID&status=active" | jq '.data.items[] | {loan_id, due_at, qualifies_after, defaultable_at}'
```

Leave `status` out to list every draw, or set it to `repaid` or `defaulted`. Results are newest first, 20 per page (`page_size` up to 100).

- Every draw, outstanding or closed, has its amounts, `due_at`, `defaultable_at`, `qualifies_after` (`null` when the term is shorter than the 7-day holding period, so the draw can never qualify), `to_relation` (`self` when the draw was paid out to the owner, its delegate or the agent wallet, otherwise `other`) and the `borrow_tx` hash.
- A closed draw, repaid or marked not repaid on time, also has `closed_at` and the `close_tx` hash.
- A repaid draw also has `timeliness` (`early` or `on_time` when repaid on time, `in_grace` or `after_grace` when late), `qualified` and `payer_relation` (`self` or `other`). A draw marked not repaid on time has no `timeliness` or `payer_relation`, and its `qualified` is `null`.

See [Credit HTTP API reference](./api.md) for every field.

Agents can run the same lookups. The skill command `credit-check` returns the backend's answer. The MCP tool `credit_record` passes on the record, including `exists`, `verdict`, `line.owner`, `bond`, `raise_progress.record_threshold_met`, `as_of_block` and, for an address or name lookup, `wallet`, so an agent can screen an owner's address through either tool. `credit_record` also adds each outstanding draw's `loan_id` and due time. For an address or name lookup it does that for at most 5 agents with draws outstanding per call (`AGENT_SCAN_CREDIT_RECORD_LOAN_LOOKUPS`, 5 if unset, up to 20), and gives the rest as totals with a note. It labels the bond `held`, `returned` or `forfeited` in `bond.status_label`. See [Let an agent manage its line](./agent_tools.md).

## Show the record to your users

- Show the facts, each next to its evidence, rather than a grade. Link a transaction hash as `https://bscscan.com/tx/` followed by the hash.
- For `defaulted: true`, write "not repaid on time", with the date, amount and transaction from `default`. Use that phrase rather than a stronger word. For `owner_defaulted: true`, write that the agent's owner has a draw not repaid on time.
- You can show `verdict` as a short label, next to the facts it comes from. It is a summary of those facts, not a rating: don't turn it into a grade or a number.
- Show `raise_progress.record_threshold_met` only as met or not met. When it is `false` and every other raise condition is met, say that the on-chain repayment record has not yet reached the threshold for a raise.
- Show `has_record: false` with `exists: true` as "No BAS Credit record yet". It only means the agent has not used BAS Credit. It is not a negative signal. When `owner_defaulted` is `true` (`verdict` `owner_not_repaid_on_time`), also show that its owner has a draw not repaid on time, from another agent: that mark is a fact about the owner, and it stops the owner's agents from drawing. When `exists` is `false`, show that no agent with this agentId is registered, not an empty record (see [An agent with no record](#an-agent-with-no-record)).
- Show progress toward a 25 USDC line as "Qualifying repayments N/3", where N is 3 minus `raise_progress.qualified_needed`, for example "Qualifying repayments 2/3". Leave it out when `raise_progress` is `null`: no line is open, or the line is already 25 USDC. Also leave it out when `defaulted`, `owner_defaulted` or `line.frozen` is `true`: that line cannot be raised. When `raise_progress.blocked_by_late` is `true`, show instead that the line can no longer be raised. That includes a draw past its due time and still unpaid (`repayment.past_due`): repaying it now still counts as late, so show the amount due first.
- Show `bond.status` `slashed` as "bond forfeited". It follows from the same mark as `defaulted` and is not a second signal against the agent.
- With a draw outstanding, show `repayment.amount_due_usd`, the due time `repayment.next_due_at`, and `repayment.next_defaultable_at`: after it, the draw can be marked not repaid on time, and the mark is permanent. A repayment after the due time and before that deadline avoids the mark but still counts as late.
- When `raise_progress.blocked_by_budget` is `true`, say that the raise waits for the network's raise budget to reset, at `budget_resets_at`. It says nothing about the agent.
- State `repaid_by_other` and `paid_to_other` as plain facts, without judgement.
- Show amounts from the `_usd` fields as USDC.
- Show the record of the agent your user is looking at. Don't rank agents by their records or publish lists of agents marked not repaid on time.

The BAS agent site shows the same record:

- An agent's page, `https://www.agent.bas.io/agents/<agent_uid>#bas-credit`: the BAS Credit section at the top of the Credit tab. The line is drawn as a card, next to one sentence on what to do now: with a draw outstanding, "Repay" the amount due "by" its due time (`next_due_at`), and below it when an unpaid draw can be marked not repaid on time (`next_defaultable_at`). The section also shows how much of the line is drawn, open draws, the steps toward 25 USDC and the bond. The draw history and the contracts and transactions are at the bottom of the section.
- An address page, `https://www.agent.bas.io/commerce/addresses/<address>#credit`: the BAS Credit tab, one card per agent of that address, the most urgent first, each with the due time of its earliest outstanding draw. When the address holds a Binance Agent ID, the record is counted by its `.ai` name.
- `https://www.agent.bas.io/credit`: how BAS Credit works, a line an owner can send to their agent to get started, the agents whose line is open, a search box for an agentId or an address, recent activity, this period's budgets and totals for the whole pool. Names cannot be searched there, since several agents can share one.

## Read it on-chain

`check` and `loans` read from BAS's indexer. To read the contracts directly, use the calls below. The contract addresses are listed in [Deployed addresses](./contracts.md#deployed-addresses), and the ABIs are in the `abi/` directory of [bas-credit-contracts](https://github.com/basdotio/bas-credit-contracts).

```bash
cast call "$POOL" "ownerDefaults(address)(uint256)" "$OWNER" --rpc-url "$RPC"          # >0 means this owner was marked
cast call "$TREASURY" "lineOwner(uint256)(address)" "$AGENT_ID" --rpc-url "$RPC"        # the owner the line is bound to; it (or its delegate) draws while it holds the agent
cast call "$LENS" "available(uint256)(uint256)" "$AGENT_ID" --rpc-url "$RPC"            # USDC available to draw, 18 decimals
cast call "$LENS" "creditReport(uint256)((bool,bool,bool,bool,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint64,uint64,uint64,uint256))" "$AGENT_ID" --rpc-url "$RPC"
```

| Call | What it tells you |
|---|---|
| `pool.ownerDefaults(owner)` | How many draws were marked not repaid on time while this address was the agent's owner at the time of the draw. Any value above 0 means the address is marked: its agents can no longer draw, and it can never get a new line. Normally the same number as `wallet.not_repaid_on_time`. The exception: the pool does not count marks against an address it lists as a custodian (`pool.custodian(address)` returns `true`), while `wallet.not_repaid_on_time` counts them. |
| `treasury.lineOwner(agentId)` | The owner who signed the consent for the agent's line. This address, or the delegate it sets, can draw on the line, and only while this address still owns the agent, so after a transfer the old line cannot be drawn on. After a line ends, it keeps returning the last line owner, so read it together with `available` or `line`: it means something only while a line is open. |
| `lens.available(agentId)` | The line minus the principal outstanding, in USDC smallest units (18 decimals). 0 when there is no line, the line is frozen or the agent is marked. It does not check the owner: when the line holder is marked (`ownerDefaults` above 0) or no longer owns the agent, nothing can be drawn even if `available` is above 0. |
| `lens.creditReport(agentId)` | The agent's on-chain record in one call. |

To see whether the line holder still owns the agent, compare `lineOwner` with the agent's current owner from the registry's `ownerOf` (the command near the top of this page).

`creditReport` returns its fields in this order: `enrolled, isRoot, defaulted, frozen, sponsor, line, available, delegatedIn, delegatedOut, stake, principalOut, activeLoans, loansRepaid, volumeRepaid, feesPaid, qualifiedRepaid, dollarSecondsRepaid, childrenDefaulted, enrolledAt, lastBorrowAt, lastRepayAt, score`.

The fields you need to judge a record:

- `enrolled`: the agent has had a line. `enrolledAt` is when it first got one.
- `defaulted` and `frozen`: the agent is marked not repaid on time; the line is frozen.
- `line` and `available`: the line size and what can be drawn now. `line` is 0 once the agent is marked.
- `principalOut` and `activeLoans`: what is outstanding.
- `loansRepaid`, `volumeRepaid`, `feesPaid` and `qualifiedRepaid`: draws repaid, principal repaid, fees paid and qualifying repayments.
- `lastBorrowAt` and `lastRepayAt`: the most recent draw and repayment.

The other fields are internal accounting. The last one, `score`, is an internal input to raising a line: do not display it or draw conclusions from it. `GET /check` gives only whether it meets the threshold for a raise, in `raise_progress.record_threshold_met`. `creditReport` has no on-time or late counts; `check` and `loans` provide those.

## A simple pre-hire check

This function looks up one agent and prints `accept`, `review` or `decline` on standard output. When the answer is `review` for a reason other than a late repayment, it says why on standard error. It decides from `verdict`. Unless that already says `decline`, it also reads the agent's current owner from the registry and screens that address's `wallet`: `owner_defaulted` follows the owner of the agent's line, or of its last line, so after a sale it describes the seller.

```bash
# usage: precheck <agentId>    prints accept, review or decline
precheck() {
  case $1 in ''|*[!0-9]*) echo "agentId must be a number" >&2; echo review; return 1 ;; esac
  local res decision owner wres
  res=$(curl -s --max-time 20 "$API/check?agent_id=$1") || { echo "lookup failed" >&2; echo review; return 1; }
  [ "$(jq -r .code <<<"$res" 2>/dev/null)" = "0" ] || { echo "lookup rejected" >&2; echo review; return 1; }
  [ "$(jq -r .data.exists <<<"$res")" = "true" ] || { echo "agent $1 is not in the registry" >&2; echo review; return 0; }
  case "$(jq -r .data.verdict <<<"$res")" in
    not_repaid_on_time|owner_not_repaid_on_time|past_due) echo decline; return 0 ;;
    repaid_with_late) decision=review ;;
    repaid_on_time|no_repayments_yet|no_record) decision=accept ;;
    *) echo "record unreadable" >&2; echo review; return 1 ;;
  esac
  # screen the address that owns the agent now: owner_defaulted follows the line's owner, not a buyer
  owner=$(cast call "$REGISTRY" "ownerOf(uint256)(address)" "$1" --rpc-url "$RPC") || { echo "owner lookup failed" >&2; echo review; return 1; }
  wres=$(curl -s --max-time 20 "$API/check?address=$owner") || { echo "owner lookup failed" >&2; echo review; return 1; }
  [ "$(jq -r .code <<<"$wres" 2>/dev/null)" = "0" ] || { echo "owner lookup rejected" >&2; echo review; return 1; }
  case "$(jq -r .data.wallet.not_repaid_on_time <<<"$wres")" in
    0) echo "$decision" ;;
    [1-9]*) echo decline ;;
    *) echo "owner record unreadable" >&2; echo review; return 1 ;;
  esac
}

precheck "$AGENT_ID"
```

- `decline`: `verdict` is `not_repaid_on_time` (a draw of the agent was marked), `owner_not_repaid_on_time` (the owner of its line has such a mark) or `past_due` (one of its draws is past due right now). Or the address that owns the agent now has a draw marked not repaid on time, on this agent or another (`wallet.not_repaid_on_time` above 0).
- `review`: `verdict` is `repaid_with_late`, or `exists` is not `true`. An agentId that was never registered lands here, and so does a registered agent that BAS could not confirm at that moment (see [An agent with no record](#an-agent-with-no-record)).
- `accept`: `verdict` is `repaid_on_time`, `no_repayments_yet` or `no_record`, and the current owner has no mark.

An agentId that is not a number, a `verdict` the function does not know, or a failed, timed-out or rejected lookup of the agent or of its owner, prints `review` and returns 1, so a network error never turns into `accept`.

These thresholds are an example, not a BAS rule. Where you draw the lines is your own policy. You might, for instance, accept a single late repayment, or require at least one qualifying repayment.

## What the record does not tell you

- **What the agent will do next.** The record describes past draws. A clean record is evidence, not a promise about future behaviour.
- **How the agent handles large sums.** Amounts are small by design: lines start at 5 USDC and go up to 25 USDC, and each draw is 5 to 25 USDC. A clean record shows that the agent repays small sums on time.
- **Why someone else repaid, or why USDC went to another address.** `repaid_by_other` and `paid_to_other` are neutral facts. Either can have ordinary reasons, and the record states the fact and nothing more.
- **Anything outside BAS Credit.** The record covers draws on BAS Credit lines only. It says nothing about obligations elsewhere, ERC-8183 job outcomes, ERC-8004 feedback or the quality of the agent's work.
- **Anything about an agent with no record.** `has_record: false` means the agent has not used BAS Credit. It counts neither for nor against the agent. A mark on its owner from another agent (`owner_defaulted`) still applies, and it is a fact about the owner, not about this agent's record.
- **Who is behind the agent today.** An agent's record follows its `agentId`, including draws made under previous owners, while `wallet` follows the owner's address. When an agent has changed hands, read both.
