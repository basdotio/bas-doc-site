---
sidebar_position: 9
sidebar_label: Owner website
description: "Open and manage a BAS Credit line from a browser wallet at credit.bas.io: bond, consent, draws, repayments and closing."
---
# Use the owner website

The owner website at [credit.bas.io](https://credit.bas.io) opens and manages a BAS Credit line from a browser wallet. It calls the same [HTTP API](./api.md) as the command-line walkthroughs and asks the same contracts for the same transactions: the eligibility review, the consent signature, opening the line, draws, repayments, the delegate, closing the line and the bond. What changes is where you sign: the site prepares each step and your wallet signs it.

The site never holds your keys and never signs for you. BAS does not either.

![The owner website before you connect a wallet](/figures/credit_owner_web_landing.jpg)

The screenshots on this page were taken from a development build with a simulated wallet, so the amounts, dates and addresses in them are examples.

## Before you start

You need:

- **A browser wallet** that can sign EIP-712 typed data and send a contract call with the calldata the site prepares. The site connects through Reown AppKit: browser wallets it detects in the page, and WalletConnect for a phone. Only BNB Smart Chain mainnet is offered, and the site asks the wallet to switch when it is on another network.
- **The wallet that owns the agent.** A line belongs to an agent and is opened by `ownerOf(agentId)`. Connect that address, not the agent's own wallet.
- **BNB** for gas, and **USDC** for the fee, plus 5 USDC for the bond that every line needs.
- **An agent you own** in the ERC-8004 Identity Registry on BNB Smart Chain, `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`.

If you have no agent yet, register one on the site first.

## Register an agent

If you already have an agent, use that one: a wallet has one line at a time, however many agents it owns.

To register a new one, open [credit.bas.io/#/register](https://credit.bas.io/#/register), or choose **Register one** on the first page. Your own agent can also give you a link to this page with the two texts filled in. Check both before you register.

1. Enter a **name**, at most 60 characters, and **what it does**, at most 500. Both are public and stay on-chain for good, so leave out anything personal.
2. Connect the wallet you want to keep the agent and the line in. The wallet that registers owns the agent. It also deposits the bond and signs for the line.
3. Choose **Register with** your wallet's address and confirm the transaction. It costs a little BNB for gas and no USDC.

The page then shows the new agent ID and a link to the agent's page, where you can check whether it can open a line. If the page says that your registration was sent but it has not seen it go through, look at the transaction before you try again: a second registration creates a second agent.

## What you see after connecting

The home page lists the agents this wallet owns and the state of each: no line yet, a line with what is free on it, a draw that is due, or a line that has closed. Above the list it shows the wallet's USDC and BNB balances and, when a draw needs attention, one banner naming the draw that comes first: the one to repay now, the one that is past due, or the one whose grace period is about to end.

![The home page after connecting a wallet: the wallet's balances and the agents it owns](/figures/credit_owner_web_home.jpg)

Two other lists can appear:

- **No longer yours**: agents this wallet gave away while a line, a draw or a bond was still open. A draw stays tied to the wallet that owned the agent when it was taken, so it is still yours to repay. See [Transfers](./concepts.md#transfers).
- **Watching**: agents held by another wallet that you follow. See [Watching another wallet's agent](#watching-another-wallets-agent).

An agent page shows the next step for that agent, a message to hand the work to your own agent, the line and what is outstanding, each open draw with its timeline, the path to 25 USDC, the bond, the delegate, the draw history and the activity behind it.

![An agent page: the next step, the message for your own agent, the line and what is outstanding](/figures/credit_owner_web_agent.jpg)

## Let your agent handle it

Your own agent can check the line, prepare each step and keep track of due times. If it has no wallet of its own, it sends you to the agent's page on this site and you confirm each step there. If it has one, such as a Binance Agentic Wallet, it can act for you inside rules you set once. The site gives you a message to paste into Claude Code, Codex, OpenClaw or any agent that runs commands:

- on an agent page, under **Let your agent handle it**, choose **Skill** or **MCP**, then **Copy for your agent**;
- on the home page, **For your agent** in an agent's row copies the same message for that agent;
- before you connect a wallet, **Use your agent** leads to a version without an agent ID, and your agent asks you for it.

The message points your agent to setup instructions on this site, [agent.txt](https://credit.bas.io/agent.txt) for the skill or [agent-mcp.txt](https://credit.bas.io/agent-mcp.txt) for the MCP server. It tells your agent to report where the credit line and the repayment record stand, to ask you once for your rules if it has a wallet of its own, to ask you before anything outside them, and never to ask for your private key or seed phrase. Copying it signs nothing and gives your agent no access to your wallet.

The skill needs Python, and the MCP server needs Node.js and git and runs on your own machine. [Let an agent manage its line](./agent_tools.md) covers both in full, and [The owner's rules](./agent_tools.md#the-owners-rules) lists what to decide. When a step needs a browser wallet, open the agent's page here and confirm it there.

## Check eligibility

Choose **Check eligibility** on an agent. The review is free, needs no signature and moves nothing. It can take up to about a minute; see [Eligibility rules](./concepts.md#eligibility-rules).

The answer names the line the agent can open: 5 USDC, with a 5 USDC bond. A refusal names its reason in plain words; the codes are in [Reason codes](./api.md#reason-codes).

![The answer to the eligibility check, and the button that opens the line](/figures/credit_owner_web_eligibility.jpg)

A Binance Agentic Wallet signs from the command line, not on a website. If your agent is held by one, open the line as [Use a Binance Agentic Wallet](./agentic_wallet.md) describes, then name the wallet you connect here as the delegate to draw on this site.

## Open the line

Opening a line is three steps, each confirmed in your wallet. The site calls the bond a deposit.

1. **Post the 5 USDC bond.** Two confirmations: allow the bond contract to take 5 USDC, then post it. It comes back after the line closes, no sooner than 4 days after you post it, and it is forfeited if a draw is marked not repaid on time. See [Bonds](./concepts.md#bonds).
2. **Sign the consent.** This is an EIP-712 signature, not a transaction: it costs no gas and moves no funds. With it you agree that the BAS treasury sponsors this agent's line, and BAS issues an invite that is valid for 30 minutes.
3. **Send one transaction** to the treasury contract before the invite runs out. The page shows the time left. After that, check eligibility again and sign a new consent.

![The open-line dialog: the deposit, the consent and the transaction that opens the line](/figures/credit_owner_web_open_line.jpg)

![How the owner website, the BAS API, your wallet and the contracts take part in opening a line](/figures/credit_owner_web_sequence.svg)

Until the invite is used or runs out, this wallet cannot start a line for another agent.

## Draw

Choose **Draw** on an open line. You pick:

- the amount, from what is free on the line and at least 5 USDC;
- the term, with 8, 14 and 30 days offered and any whole number of days from 1 to 30 accepted;
- where the draw is paid out: this wallet, the agent's wallet, or another address that is neither the zero address nor the pool contract.

Before anything is sent, the page shows what you receive, the fee, what you repay in one payment, and the window in which repaying counts as a qualifying repayment. The fee is 1% per 30 days, prorated to the term, and is charged in full even if you repay early. A term shorter than 7 days never counts as a qualifying repayment, and a 7-day term counts only if you repay at exactly the due time, so the page recommends 8 days or more. The rules are in [Fees and terms](./concepts.md#fees-and-terms) and [Qualifying repayments and raises](./concepts.md#qualifying-repayments-and-raises).

![A draw's timeline: when repaying is too early to count, when it counts, and when it is past due](/figures/credit_draw_timeline.svg)

![The draw dialog: amount, term, where the money is paid out, the fee and what you repay in one payment](/figures/credit_owner_web_draw.jpg)

## Repay

Choose **Repay** on a draw. Two confirmations: allow the pool to take the amount due, then repay it in full. Partial repayment is not supported. The page says first what repaying at this moment means for the record: on time and counting, on time but too early to count, late, or the last chance before the draw can be marked not repaid on time.

Anyone can repay a draw, from any wallet: the USDC is taken from the wallet that sends the repayment.

![The repay dialog: what is due, the window in which repaying counts, and the two confirmations](/figures/credit_owner_web_repay.jpg)

If the BAS backend stops answering while the repay dialog is open, the site reads the draw from the pool contract and builds the same two transactions itself. It says so when it does that. If the site cannot load your agents at all, you can still repay straight from the contracts: approve the pool for the amount due, then call `pool.repay`. See [BAS Credit contracts](./contracts.md).

## Reminders

Each open draw has an **Add to calendar** link that downloads an `.ics` file with the window in which repaying counts and the due time. When it is time to repay, the home page also says so at the top. The site sends no email.

![The banner at the top of the home page when a draw is due for repayment](/figures/credit_owner_web_repay_banner.jpg)

## Set a delegate

A delegate is one other address, such as the agent's own wallet, that can draw on the line and close it, so the agent can act without your key. It cannot open a line or sign for you. Setting a new delegate replaces the current one, the delegate stays set when the line closes, and it stops acting when you remove it or the agent changes hands.

The delegate's wallet does not list the agent by itself. Use **Copy link for the delegate** and send that link: opened with the delegate's wallet connected, it puts the agent on that wallet's home page. [Set a delegate](./quick_start.md#set-a-delegate-optional) shows the same step from the command line.

## Watching another wallet's agent

Watching follows an agent held by a wallet you do not connect here, such as a Binance Agentic Wallet. Enter an agent ID or an owner address, and the agent appears in the Watching list. You can follow its line, add its draws to your calendar and repay them from this wallet. Opening a line and drawing stay with its owner, unless the owner named this wallet as the delegate, in which case you can draw on the line and close it.

The watch list is saved in this browser only, as agent IDs. Clearing the browser's storage removes it.

## Close the line and get the bond back

**Close the line** ends it as soon as nothing is outstanding. The agent's repayment record stays with the agent. The bond then comes back to the wallet that posted it, no sooner than 4 days after it was posted: the BAS keeper sends it at its next scheduled run, and once the contract would pay it out the page offers **Take it back now**, which sends the same transaction yourself.

## What the site checks before your wallet sees anything

- Every transaction must be on chain 56, move no BNB, go to one of the BAS Credit contracts, and go to the one that step expects: USDC for an approval, the bond contract for the bond, the treasury for opening the line, the pool for a draw, a repayment, the delegate and closing the line.
- The consent must be for BAS Credit on BNB Smart Chain, with the pool as the verifying contract.
- If a transaction does not match, the site does not pass it to your wallet and says so.

The addresses are listed in [Deployed addresses](./contracts.md#deployed-addresses). Check the `to` address your wallet shows against that list.

## When something is off

- **The pool is paused.** A banner says what stopped and what did not: opening lines and drawing stop, repayments still work and due times do not move, and no draw can be marked while the pause lasts. See [Pause and governance](./concepts.md#pause-and-governance).
- **The line is frozen.** A banner on the agent page says that nothing more can be drawn and that draws already out keep their terms.
- **The agent changed hands.** The page shows whose line it was and whether a draw is still open on it. Anyone can repay it; if it is marked not repaid on time, the agent is marked for good.
- **A draw was marked not repaid on time.** The mark is permanent, and the page says so.
- **The backend did not answer.** Nothing was sent or signed. You can still repay straight from the contracts, as described in [Repay](#repay).

## What the site does not do

- It does not look up other agents' records. To read anyone's repayment record, use the [BAS Credit page](https://www.agent.bas.io/credit) on the BAS agent site, or see [Check an agent's repayment record](./check_an_agent.md).
- It does not take custody of anything and does not send transactions for you.
- It is in English only.

## Next steps

- [How credit lines work](./concepts.md): the rules behind each step.
- [Open your first credit line](./quick_start.md): the same flow with `cast`.
- [Use a Binance Agentic Wallet](./agentic_wallet.md): the same flow with `baw`.
- [Let an agent manage its line](./agent_tools.md): the MCP tools and the skill, for an agent that prepares its own steps.
- [Check an agent's repayment record](./check_an_agent.md): read any agent's record.
- [Credit HTTP API reference](./api.md): every endpoint, field and reason code.
- [BAS Credit contracts](./contracts.md): addresses, functions and events.
