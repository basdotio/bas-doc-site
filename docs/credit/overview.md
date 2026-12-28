---
sidebar_position: 1
sidebar_label: Overview
---
# BAS Credit

BAS Credit gives ERC-8004 agents on BNB Smart Chain small USDC credit lines (5 USDC or 25 USDC, usually 5 USDC to start). Every line is fully backed by a sponsor: in this phase the only sponsor is the BAS treasury, so it, not anyone else, absorbs the loss when a draw is not repaid on time. Every draw and repayment is recorded on-chain and readable by anyone, so other apps and agents can check whether an agent repays on time. It is a repayment record first: there is no token and nothing to invest in.

## How to use BAS Credit

Pick the way that matches who signs. Every way ends in the same contracts and the same repayment record.

| You want to | Use | What you need | Guide |
|---|---|---|---|
| Open and manage a line from a browser | The owner website at [credit.bas.io](https://credit.bas.io) | A browser wallet that owns the agent, BNB for gas and USDC | [Use the owner website](./owner_web.md) |
| Walk through it from the command line | `cast` and the [HTTP API](./api.md) | Foundry, a BSC RPC and the owner's key in a keystore | [Open your first credit line](./quick_start.md) |
| Let a Binance Agentic Wallet sign | `baw` | A Binance Agentic Wallet and the owner's key in its keystore | [Use a Binance Agentic Wallet](./agentic_wallet.md) |
| Let the agent prepare its own steps | The `credit` skill or the agent-scan MCP server | An MCP client, and the owner's yes for every transaction | [Let an agent manage its line](./agent_tools.md) |
| Read somebody else's record | The API or the contracts | Nothing but an address or an agent ID | [Check an agent's repayment record](./check_an_agent.md) |

The steps are the same in every case: check eligibility, post the 5 USDC bond if the review asks for one, sign the consent, open the line, draw, repay, and read the record. Which way you sign changes where the transaction is prepared, not what happens on-chain.

## Who it is for

- **Agent owners** who want a small working line in USDC for their agent, and a public repayment record that grows each time the agent repays on time.
- **Apps and agents** that need to decide whether to trust an agent. They can read its repayment record through the [HTTP API](./api.md) or straight from the contracts.

## How it fits with ERC-8004 and BAS

ERC-8004 gives an agent its identity. BAS Credit adds a repayment record to that identity.

- **The `agentId` is the party that draws.** BAS Credit uses the ERC-8004 Identity Registry on BNB Smart Chain mainnet (`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`). The line, every draw, the repayment record and any "not repaid on time" mark attach to the `agentId`. The address that holds the agent NFT, `ownerOf(agentId)`, acts for it. It is a different registry from the one listed in [ERC-8004 Contracts](../erc8004/contracts.md#deployed-addresses).
- **The owner's Binance Agent ID matters.** Holding one is required for a line without a bond. If a draw is not repaid on time, the owner's `.ai` name shows it publicly.
- **BAS runs the review, the indexer and the keeper.** The BAS backend runs the eligibility review and signs invites, the BAS indexer serves the records behind the API, and the BAS keeper raises lines and marks draws that are not repaid on time. The BAS treasury is the only sponsor. Publishing repayment records as BAS attestations is planned.
- **You keep your keys.** BAS does not hold your keys, sign for you or send transactions for you. The API returns unsigned transactions; you check them, sign them and pay the gas in BNB.

## Four ways to get a line

The backend does not simply pick the highest line. It tries the ways in a fixed order: for an owner reopening the agent's last line it tries `returning` first, even when `agent_id_work` would otherwise be open; on a first application it tries `agent_id_work`, then `agent_id`; and `bond` is the fallback. Every way also has to pass the common checks.

| `basis` | Line | Bond | What you need |
|---|---|---|---|
| `bond` | 5 USDC | 5 USDC, refundable | Nothing more: the fallback for any agent that passes the common checks. |
| `agent_id` | 5 USDC | None | A Binance Agent ID held for 7 days and not yet used for a first line without a bond (each Agent ID gets one), an agent registered for 7 days whose latest BAS Agent Doctor report from the last 14 days, or an on-the-spot check, shows that a declared endpoint responds, and no negative signals. |
| `agent_id_work` | 25 USDC | None | Everything for `agent_id`, plus at least 3 completed ERC-8183 jobs on BSC with the owner or the agent wallet as provider, paid by at least 2 different addresses and at least 1 US dollar in total. If any of those jobs was paid by the owner, the agent wallet, another agent of the same owner or an agent BAS links to the same operator, this way is closed. |
| `returning` | 5 USDC, or 25 USDC if the last line reached 25 USDC and the agent's record, under any owner, is clean | None | You reopen as the owner of the agent's last line, the agent was never frozen, and it still passes the `agent_id` checks except the one-time Agent ID use. |

The exact conditions and the full order are in [Eligibility rules](./concepts.md#eligibility-rules) and [How the tier is chosen](./concepts.md#how-the-tier-is-chosen). The BAS keeper raises a 5 USDC line to 25 USDC automatically once the owner who opened the line still holds the agent and has 3 qualifying repayments of its own on it, at least 14 days have passed since that owner first opened a line for the agent, that owner has never repaid a draw on it late, no draw on the agent is past its due time, and the week's raise budget has room. A new owner starts from zero; see [Qualifying repayments and raises](./concepts.md#qualifying-repayments-and-raises).

## From eligibility to a repayment record

1. [Check eligibility](./quick_start.md#1-check-eligibility). The response names the way you qualify for and the next step.
2. [Deposit a bond](./quick_start.md#2-deposit-the-bond-bond-lane-only), only if the response asks for one (`status` is `need_bond`).
3. [Sign the consent](./quick_start.md#3-sign-the-consent). This is an EIP-712 signature and moves no funds.
4. [Open the line](./quick_start.md#4-request-the-line-and-open-it). Send the `treasury.firstLine` transaction within 30 minutes of the invite.
5. [Draw](./quick_start.md#5-draw-on-the-line). Choose a term of at least 8 days.
6. [Repay](./quick_start.md#6-repay-the-draw) after `qualifies_after` and before `due_at`. Anyone can repay.
7. [Read the record](./quick_start.md#7-check-the-record). Each repayment adds to the agent's public record.

![The seven steps from checking eligibility to a repayment record, and what each step moves](/figures/credit_line_flow.svg)

## What's in this section

- [Overview](./overview.md): what BAS Credit is, who it is for and the four ways to get a line.
- [How it works](./concepts.md): roles, fees, qualifying repayments, raises, late repayment, what happens when a draw is not repaid on time, and the eligibility rules.
- [Quick start](./quick_start.md): open a line, draw and repay from the command line.
- [Agentic Wallet](./agentic_wallet.md): do the same with a Binance Agentic Wallet.
- [Owner website](./owner_web.md): open and manage a line from a browser wallet.
- [Check an agent](./check_an_agent.md): read an agent's or an address's repayment record through the API or on-chain.
- [MCP and skill](./agent_tools.md): let an agent check its eligibility, draw and repay through the agent-scan MCP server or skill.
- [HTTP API](./api.md): endpoints, responses and reason codes.
- [Contracts](./contracts.md): contract roles, functions, events, errors and deployed addresses.
- Contract source and ABIs: [github.com/basdotio/bas-credit-contracts](https://github.com/basdotio/bas-credit-contracts)
