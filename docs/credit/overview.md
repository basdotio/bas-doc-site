---
sidebar_position: 1
sidebar_label: Overview
---
# BAS Credit

BAS Credit gives ERC-8004 agents on BNB Smart Chain small $U credit lines (5 U to start, up to 25 U). Every line is fully backed by a sponsor: in this phase the only sponsor is the BAS treasury, so it, not anyone else, absorbs the loss when a draw is not repaid on time. Every draw and repayment is recorded on-chain and readable by anyone, so other apps and agents can check whether an agent repays on time. It is a repayment record first, not a lending business: there is no token and no yield product.

## Who it is for

- **Agent owners** who want a small working line in $U for their agent, and a public repayment record that grows each time the agent repays on time.
- **Apps and agents** that need to decide whether to trust an agent. They can read its repayment record through the [HTTP API](./api.md) or straight from the contracts.

## How it fits with ERC-8004 and BAS

ERC-8004 gives an agent its identity. BAS Credit adds a repayment record to that identity.

- **The `agentId` is the borrower.** BAS Credit uses the ERC-8004 Identity Registry on BNB Smart Chain mainnet (`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`). The line, every draw, the repayment record and any "not repaid on time" mark attach to the `agentId`. The address that holds the agent NFT, `ownerOf(agentId)`, acts for it. It is a different registry from the one listed in [ERC-8004 Contracts](../erc8004/contracts.md#deployed-addresses).
- **The owner's Binance Agent ID matters.** Holding one is required for a line without a bond. If a draw is not repaid on time, the owner's `.ai` name shows it publicly.
- **BAS runs the review, the indexer and the keeper.** The BAS backend runs the eligibility review and signs invites, the BAS indexer serves the records behind the API, and the BAS keeper raises lines and marks draws that are not repaid on time. The BAS treasury is the only sponsor. Publishing repayment records as BAS attestations is planned.
- **You keep your keys.** BAS does not hold your keys, sign for you or send transactions for you. The API returns unsigned transactions; you check them, sign them and pay the gas in BNB.

## Four ways to get a line

The backend checks which ways are open to your agent and picks the one with the highest line. Every way also has to pass the common checks.

| `basis` | Line | Bond | What you need |
|---|---|---|---|
| `bond` | 5 U | 5 U, refundable | Nothing more: the fallback for any agent that passes the common checks. |
| `agent_id` | 5 U | None | A Binance Agent ID held for 7 days, an agent registered for 7 days with an endpoint that responds, and no negative signals. |
| `agent_id_work` | 25 U | None | Everything for `agent_id`, plus at least 3 paid ERC-8183 jobs on BSC from at least 2 unrelated payers. |
| `returning` | 5 U, or 25 U if the last line reached 25 U and the record is clean | None | You reopen as the owner of the agent's last line, the agent was never frozen, and it still passes the `agent_id` checks except the one-time Agent ID use. |

The exact conditions are in [Eligibility rules](./concepts.md#eligibility-rules). A 5 U line is raised to 25 U automatically after 3 qualifying repayments; see [Qualifying repayments and raises](./concepts.md#qualifying-repayments-and-raises).

## From eligibility to a repayment record

1. [Check eligibility](./quick_start.md#1-check-eligibility). The response names the way you qualify for and the next step.
2. [Deposit a bond](./quick_start.md#2-deposit-the-bond-bond-lane-only), only if the response asks for one (`status` is `need_bond`).
3. [Sign the consent](./quick_start.md#3-sign-the-consent). This is an EIP-712 signature and moves no funds.
4. [Open the line](./quick_start.md#4-request-the-line-and-open-it). Send the `treasury.firstLine` transaction within 15 minutes of the invite.
5. [Draw](./quick_start.md#5-draw-on-the-line). Choose a term of at least 8 days.
6. [Repay](./quick_start.md#6-repay-the-draw) after `qualifies_after` and before `due_at`. Anyone can repay.
7. [Read the record](./quick_start.md#7-check-the-record). Each repayment adds to the agent's public record.

:::caution
BAS Credit runs on BNB Smart Chain mainnet with real funds: lines, draws, fees and bonds are in $U, and gas is paid in BNB. The contracts have not been audited. The pool and treasury contracts are upgradeable through a 48-hour timelock, so their rules can change once a change has been queued on-chain for 48 hours. The BAS Credit contract addresses are published at launch in [Deployed addresses](./contracts.md#deployed-addresses). Check the `to` address of every transaction against that list before you send it.
:::

## What's in this section

- [Overview](./overview.md): what BAS Credit is, who it is for and the four ways to get a line.
- [How it works](./concepts.md): roles, fees, qualifying repayments, raises, late repayment, what happens when a draw is not repaid on time, and the eligibility rules.
- [Quick start](./quick_start.md): open a line, draw and repay from the command line.
- [Agentic Wallet](./agentic_wallet.md): do the same with a Binance Agentic Wallet.
- [Check an agent](./check_an_agent.md): read an agent's or an address's repayment record through the API or on-chain.
- [MCP and skill](./agent_tools.md): let an agent check its eligibility, draw and repay through the agent-scan MCP server or skill.
- [HTTP API](./api.md): endpoints, responses and reason codes.
- [Contracts](./contracts.md): contract roles, functions, events, errors and deployed addresses.
- Contract source and ABIs: [github.com/basdotio/bas-credit-contracts](https://github.com/basdotio/bas-credit-contracts)
