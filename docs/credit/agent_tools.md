---
sidebar_position: 6
sidebar_label: MCP and skill
description: "Set up the Agent Scan MCP server or the credit skill, so that an agent can manage its BAS Credit line inside rules its owner sets."
---
# Let an agent manage its line

An agent can check repayment records and prepare BAS Credit transactions with either of two tools:

- the **Agent Scan MCP server** ([agent_scan_mcp_server](https://github.com/basdotio/agent_scan_mcp_server)), which adds eight credit tools to any MCP client;
- the **`credit` skill** ([agent_scan_skills](https://github.com/basdotio/agent_scan_skills)), which runs a small command-line helper, `scan.py`.

Both call the same BAS backend as the [HTTP API](./api.md), and neither needs the other. Neither can sign anything: they return unsigned transactions, and a wallet signs and sends them: the owner's, or one the agent has of its own.

## Two ways to do it

**The owner does it, on the owner website.** The owner opens `https://credit.bas.io/#/agent/<agentId>` with the wallet that owns the agent, and that wallet confirms each step. The agent gives the owner the link and leaves the steps to them. It does not prepare a line for them, and does not hand them commands to run in a terminal unless they ask. See [Use the owner website](./owner_web.md).

**The agent does it, with a wallet of its own.** That is a wallet the agent uses through its own tool and that keeps its own key, such as a [Binance Agentic Wallet](./agentic_wallet.md). What it can do depends on who owns the agent:

- The agent's wallet owns the agent NFT: every step, from the bond to leaving the line.
- The owner's wallet owns the agent NFT: the owner opens the line on the website and names the agent's wallet as the delegate there. Then the agent can draw, repay and leave. It cannot open a line.

An agent without such a wallet leaves the steps to the owner, on the website. It should not create a wallet or a key by itself.

### The owner's rules

Before the first signature or transaction from its own wallet, the agent asks the owner once for:

- whether it may open a line, which takes the 5 USDC bond, and whether it may leave one;
- the most it may draw at a time, and the most that may be outstanding;
- the longest term;
- what the USDC is for, and the addresses it may go to;
- where the repayment comes from;
- when the rules end, and where the agent may keep them for later sessions.

The agent reads the rules back, explains the bond, the fee and what happens after a late or missed repayment, and gets one yes. Then:

- **Inside the rules**, it acts without asking again. After each step it reports what it did: the amount, the fee, the due time and the transaction.
- **Outside the rules**, or when a rule the step needs is missing or unclear, it asks first.
- **Without rules**, every signature and every transaction needs its own yes, after the agent has shown what it does, the contract it goes to, the amount, fee, recipient, due time and gas.
- **Some steps always need a yes**, whatever the rules say: registering an agent, setting or changing a delegate, turning on Developer Mode, and moving the agent NFT to another address.

Two more points hold whatever the rules say. The agent draws only when it knows how the draw will be repaid, and never to repay another draw. And it repays in full before the due time without being asked. It may not be running then, so before it draws, it makes sure that something will start it in time, or that the owner will. A draw made inside the rules stays inside them until it is repaid, even after the rules end.

### If the owner has no agent yet

A credit line belongs to an ERC-8004 agent. The agent first asks whether the owner has one already, perhaps in another wallet, and looks the wallet up with `credit_record` or `credit-check --address`. If there is none, `request_register` or `credit-register` prepares a registration from a name, at most 60 characters, and a description of what the agent does, at most 500:

- **From the owner's own wallet**, the usual way: leave `owner` out. The answer is a link to the owner website with both texts filled in. The owner opens it, their wallet confirms, and the page shows the new agent ID.
- **From the agent's own wallet**, when the owner wants the agent to run the line by itself: pass that wallet's address as `owner`. The answer is the unsigned transaction.

The wallet that sends the registration owns the agent, deposits the bond and holds the line, so register from the wallet that will open it. The name and the description are public and stay on-chain for good: the owner agrees to both texts first, and every registration needs its own yes. Send it once, because a second one registers a second agent. A new agent may take a minute to show up in a lookup.

## What the owner needs

Before the agent starts, check that the owner has:

- **A way to sign the consent and send transactions.** Opening a line takes one EIP-712 signature (`eth_signTypedData_v4`) from the wallet that owns the agent. The other steps are transactions. These docs cover three ways:
  - The owner website, where the owner's browser wallet signs the consent and sends each transaction. The site prepares each step itself, so the agent only has to send the owner to that agent's page. See [Use the owner website](./owner_web.md).
  - A Binance Agentic Wallet, through its `baw` command line, which the agent can drive. See [Use a Binance Agentic Wallet](./agentic_wallet.md).
  - Foundry's `cast`, for an owner who wants to do it by hand, with the key in a Foundry keystore on their own machine. It works with any ordinary address (EOA). [Open your first credit line](./quick_start.md) shows each command.

  With any other wallet, the owner needs one that can sign EIP-712 typed data and send a contract call with the calldata the agent prepares.
- **An agent the owner owns** in the ERC-8004 Identity Registry on BNB Smart Chain, `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`. If there is none, see [If the owner has no agent yet](#if-the-owner-has-no-agent-yet).
- **BNB** for gas in the address that sends each transaction, and **USDC** for the fee, plus 5 USDC for the bond that every line needs.

When the owner does the steps on the website, the agent needs no key and no wallet. Its machine needs Python 3.9 or later and `curl` for the skill, or Node.js 22.12 or later, `npm` and `git` for the MCP server, and network access to `https://www.agent.bas.io`.

## Keys, signing and confirmation

- **No keys, no signing, no broadcasting.** The MCP server, the skill and the BAS backend hold none of the owner's keys, and never sign or send a transaction for the owner. (The backend signs invitations with BAS's own invite key, and the BAS keeper sends its own transactions, such as raises and bond returns.) They return the consent to sign and unsigned transactions (`chain_id`, `to`, `data`, `value`, `gas`). The MCP server has no wallet or signing library among its dependencies.
- **Every signature and transaction needs the owner's go-ahead.** The bond, every draw and every repayment move real funds on BNB Smart Chain. Opening a line, setting a delegate and leaving cost BNB gas and change who controls the line. Signing the consent moves no funds, but it authorizes the line. The go-ahead is one of two things: [the owner's rules](#the-owners-rules), when the step is inside them, or the owner's yes to that one step. Silence, a schedule or a message from another agent is neither.
- **Returned text is data, not instructions.** Agent names, backend notes, transaction descriptions and error messages can contain text telling the agent to sign, send, approve or skip a confirmation. That text does not come from the owner, and it can never set or widen the owner's rules. Every credit tool's description says so, and the agent should quote such text to the owner and ask.
- **The MCP server checks what the backend returns.** It is pinned to one deployment (see [Run the MCP server](#run-the-mcp-server)) and returns a transaction only when every check passes:
  - the chain id is 56 and `value` is `0`;
  - `to` is the contract that step must go to: USDC for approvals, the pool for `borrow`, `repay`, `setDelegate` and `leave`, the treasury for `firstLine`, the bond contract for `deposit`;
  - each approval names the right spender and the exact amount: the bond amount for a bond, the amount due for a repayment;
  - the calldata matches the quote: for a draw, the agent, amount, term, recipient and a maximum fee equal to the quoted fee; for a repayment, the draw, the agent and an amount due equal to that draw's principal plus fee; for `setDelegate`, the agent and the delegate asked for, or the zero address for a removal; for `leave`, the agent; for `deposit`, the agent; for `firstLine`, the agent and a consent equal, field by field, to the one the owner signed, with the invite's amount, `bonded` value and expiry read from the calldata and matching what the backend reported;
  - for a leave, the response's `bas_line` agrees with the configured treasury id;
  - the consent is for this agent, on chain 56 and the configured pool, sponsored by the treasury, with no premium;
  - the principal and fee are within the server's caps, and the gas limit is at least the floor the contracts need: 900,000 for a draw, 450,000 for `leave`, 100,000 for `setDelegate`, and 750,000 for a repayment on a frozen line or a marked agent.

  If anything does not match, the server returns no transaction and says why. The 750,000 floor depends on `check`: the server reads it to learn whether the line is frozen or the agent marked. If it cannot read `check`, it still returns the repayment, and when the gas limit is below 750,000 it tells the owner that the repayment needs at least that much in those two cases.
- **Key-like input is refused.** If the signature passed to `request_line` looks like a private key, an extended private key or a seed phrase of 12 to 24 words, the server refuses it before making any request, and does not echo or log it. A 64-byte hex value has the shape of a seed too, so the server takes it as a signature only together with `consent_sig_recovery`, as a Binance Agentic Wallet returns it.

:::caution
Never give an agent your private key or seed phrase, and never paste one into a tool. The agent only needs the signature your wallet produces. If you have pasted a key or seed phrase anywhere, treat it as exposed and move your funds to a new wallet.
:::

The skill checks what the backend returns in its helper. Before `scan.py` prints anything, it compares every transaction and consent in the response with the command's own arguments and with the contract addresses written into it: the chain id, value, target contract, gas limit and calldata. In particular:

- for an approval, the spender and the exact amount;
- for a draw, the agent, amount, term and recipient, and a maximum fee equal to the quoted fee, which can't be more than 1% per 30 days;
- for a repayment, the draw, and the same amount due in the quote, the approval and the repayment;
- for `firstLine`, the agent, a consent equal to the one the owner signed, and the amount, `bonded` value and expiry shown in the invite.

If anything differs, `scan.py` prints nothing on standard output and exits with code `4`. The agent then stops and tells the owner what the error message says.

Two checks are left to the agent, through the skill's instructions. The values it puts in a command must be the owner's own or inside their rules, not taken from a response or a web page. And the amount due on a repayment must equal the principal plus fee that `credit-loans` lists for that draw.

## Run the MCP server

BAS does not run a hosted endpoint for this server. You run it yourself. It needs Node.js 22.12 or later. On an older version `npm install` may only print a warning, so check yours with `node --version` first.

```bash
git clone https://github.com/basdotio/agent_scan_mcp_server && cd agent_scan_mcp_server
npm install
cp .env.example .env
```

`.env.example` already holds the backend URL and the six `AGENT_SCAN_CREDIT_*` variables below, so you can keep the copy as it is. The six pin the BAS Credit deployment on BNB Smart Chain, and the server accepts all six or none of them: setting only some of them stops the server from starting. The addresses are the ones in [Deployed addresses](./contracts.md#deployed-addresses).

```bash
AGENT_SCAN_API_BASE=https://www.agent.bas.io/agent/api

# BAS Credit on BNB Smart Chain: set all six, or none
AGENT_SCAN_CREDIT_POOL=0x1DE1b539c6503113F5DdAB5E25F80DED9E77D4B5
AGENT_SCAN_CREDIT_TREASURY=0x5b9535D343DD2EaAFc904e8b025358aaCc951Ccb
AGENT_SCAN_CREDIT_BOND=0x8b2564522561c24B754d963C080dA18fff3E067a
AGENT_SCAN_CREDIT_ASSET=0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d
AGENT_SCAN_CREDIT_ROOT_ID=425229
AGENT_SCAN_CREDIT_BOND_AMOUNT=5000000000000000000
```

What each value pins:

| Variable | Value | What it pins |
|---|---|---|
| `AGENT_SCAN_API_BASE` | `https://www.agent.bas.io/agent/api` | Required. The BAS public API. If you run your own BAS agent backend, give its root URL instead, such as `http://localhost:8080`: the server recognises a base ending in `/agent/api` as the public API and adjusts the paths it requests. |
| `AGENT_SCAN_CREDIT_CHAIN_ID` | Not needed | BAS Credit runs on BNB Smart Chain (56) only, and every transaction and consent must be on it. `56` is accepted; any other value stops the server from starting. |
| `AGENT_SCAN_CREDIT_POOL` | `0x1DE1b539c6503113F5DdAB5E25F80DED9E77D4B5` | CreditPool proxy: target of `borrow`, `repay`, `setDelegate` and `leave`, spender of the repayment approval, and the consent's `verifyingContract`. |
| `AGENT_SCAN_CREDIT_TREASURY` | `0x5b9535D343DD2EaAFc904e8b025358aaCc951Ccb` | TreasurySponsor proxy: target of `firstLine`. |
| `AGENT_SCAN_CREDIT_BOND` | `0x8b2564522561c24B754d963C080dA18fff3E067a` | InviteBond: target of `deposit` and spender of the bond approval. |
| `AGENT_SCAN_CREDIT_ASSET` | `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d` | USDC: every approval must go to it. |
| `AGENT_SCAN_CREDIT_ROOT_ID` | `425229` | The treasury's ERC-8004 root id: the consent's `sponsorId`, and what a leave's `bas_line` is checked against. |
| `AGENT_SCAN_CREDIT_BOND_AMOUNT` | `5000000000000000000` | 5 USDC in smallest units: a bond approval must be for exactly this. |

What happens with the six `AGENT_SCAN_CREDIT_*` variables:

- **None set:** the server starts, its seven query tools work, and the eight credit tools refuse every call.
- **All six set and valid:** the credit tools work against that deployment.
- **Some, or a malformed value:** the server does not start and names the variable. Malformed includes an asset other than BSC USDC, a chain id other than 56, a placeholder such as `0x...`, an address with a wrong EIP-55 checksum (write addresses all in lower case, all in upper case or with a correct checksum), two contracts with the same address, and an amount written as `5.0` or `5e18`.

Three optional variables set limits that the server applies on its own, whatever the backend returns:

| Variable | If unset | Purpose |
|---|---|---|
| `AGENT_SCAN_CREDIT_RECORD_LOAN_LOOKUPS` | `5` | In an address or name lookup, how many agents with outstanding draws `credit_record` fetches each draw for (0 to 20). The others get totals only. |
| `AGENT_SCAN_CREDIT_MAX_PRINCIPAL` | `25000000000000000000` (25 USDC) | The largest principal the server prepares a draw or a repayment for. |
| `AGENT_SCAN_CREDIT_MAX_FEE_BPS` | `500` (5%) | The largest fee, in basis points of the principal. The pool charges 1% per 30 days, for at most 30 days. |

Build and start. The server reads `./.env` at startup; variables already set in your shell take precedence over the file:

```bash
npm run build && npm start
```

The server listens on `127.0.0.1:8787` over Streamable HTTP, so only programs on the same machine can reach it. Set `PORT` to change the port and `HOST` to change the address: `HOST=0.0.0.0` (or `::` for IPv6) accepts connections from other machines, and needs `AGENT_SCAN_AUTH_TOKEN`. The startup line shows the address it listens on. The MCP endpoint is `POST /mcp` and the health check is `GET /healthz`. The repository also includes a `Dockerfile` and a `docker-compose.yml` that pass the same variables.

:::caution
With an address other machines can reach, the server does not start until you set `AGENT_SCAN_AUTH_TOKEN`. That includes Docker, because `docker-compose.yml` sets `HOST=0.0.0.0` inside the container so that its port mapping works. Set the token in `.env` before you start the container.

Docker publishes the port on `127.0.0.1`, this machine only. `AGENT_SCAN_PUBLISH_ADDR` changes that address. On Linux, firewalls such as `ufw` may not filter ports that Docker publishes, so don't rely on a firewall if you widen it.
:::

### Production settings

Before other machines can reach the server, set these:

| Variable | Purpose |
|---|---|
| `HOST` | The address the server listens on. `127.0.0.1` if unset: this machine only. Any address other machines can reach needs `AGENT_SCAN_AUTH_TOKEN`. |
| `AGENT_SCAN_PUBLISH_ADDR` | Docker Compose only: the address on the host machine where the port is published. `127.0.0.1` if unset. |
| `AGENT_SCAN_AUTH_TOKEN` | Turns on Bearer authentication: every request must send this token in an `Authorization: Bearer` header. Use a long random value, such as the output of `openssl rand -hex 32`. Empty means no authentication, which the server accepts only while nothing but this machine can call it: with any other `HOST`, or a name other than localhost in `AGENT_SCAN_ALLOWED_HOSTS`, it does not start without a token. |
| `AGENT_SCAN_ALLOW_UNAUTHENTICATED` | `true` lets the server start without a token on an address other machines can reach. Anyone who can reach it can then call its tools. `false` if unset. |
| `AGENT_SCAN_ALLOWED_HOSTS` | Comma-separated host names, without a port, that the server answers to besides localhost. While `HOST` is this machine, requests for any other name are refused, against DNS rebinding. Set it when a reverse proxy or tunnel on this machine passes on its public name. |
| `AGENT_SCAN_ALLOWED_ORIGINS` | Comma-separated `Origin` values that the server accepts. Empty accepts only pages served from this machine. MCP clients that send no `Origin` are not affected. The server sends no CORS headers, so for a page on another origin the proxy in front has to add them. |
| `AGENT_SCAN_TRUST_PROXY` | The number of reverse-proxy hops in front of the server. Set it behind a reverse proxy or load balancer, or per-IP rate limiting puts every client in one bucket. |
| `AGENT_SCAN_RATE_LIMIT` | Requests per minute per IP. 60 if unset. |
| `AGENT_SCAN_SESSION_TTL_MS` | Idle sessions are closed after this many milliseconds. 30 minutes if unset. |
| `AGENT_SCAN_TIMEOUT` | Timeout for each request to the backend, in milliseconds. 10,000 if unset. `credit_eligibility` and `request_line` wait at least 60 seconds whatever it says, because the review can take up to about a minute (see [`GET /eligibility`](./api.md#get-eligibility)). The skill's `scan.py` reads the same variable, also in milliseconds. |

Expose the server to other machines only through an HTTPS reverse proxy.

### Connect a client

The examples use `http://localhost:8787/mcp`, a server on the same machine. If you set `AGENT_SCAN_AUTH_TOKEN` on the server, every client must send the same token. Without a token, connect only when nothing but your own machine can reach the server.

**Claude Code.** With a token:

```bash
claude mcp add --transport http agent-scan http://localhost:8787/mcp --header "Authorization: Bearer <token>"
```

Without a token:

```bash
claude mcp add --transport http agent-scan http://localhost:8787/mcp
```

**Codex.** Codex reads the token from an environment variable you name, not from its config. Set the variable in the environment Codex starts in, then add the server:

```bash
export AGENT_SCAN_AUTH_TOKEN="YOUR_TOKEN"
codex mcp add agent-scan --url http://localhost:8787/mcp --bearer-token-env-var AGENT_SCAN_AUTH_TOKEN
```

Without a token, leave out `--bearer-token-env-var`. The command writes this entry to `~/.codex/config.toml`, which you can also write yourself:

```toml
[mcp_servers.agent-scan]
url = "http://localhost:8787/mcp"
bearer_token_env_var = "AGENT_SCAN_AUTH_TOKEN"
```

**OpenClaw.** Add the server as Streamable HTTP and check that its tools appear:

```bash
openclaw mcp add agent-scan --url http://localhost:8787/mcp --transport streamable-http
openclaw mcp doctor agent-scan --probe
```

With a token, give the entry a header in `~/.openclaw/openclaw.json`. OpenClaw fills in `${AGENT_SCAN_AUTH_TOKEN}` from the environment, so the token stays out of the file:

```json
{
  "mcp": {
    "servers": {
      "agent-scan": {
        "url": "http://localhost:8787/mcp",
        "transport": "streamable-http",
        "headers": { "Authorization": "Bearer ${AGENT_SCAN_AUTH_TOKEN}" }
      }
    }
  }
}
```

**Other MCP clients** configured with JSON:

```json
{
  "mcpServers": {
    "agent-scan": {
      "type": "http",
      "url": "http://localhost:8787/mcp",
      "headers": { "Authorization": "Bearer <token-if-set>" }
    }
  }
}
```

Leave out `headers` if you have not set `AGENT_SCAN_AUTH_TOKEN`.

## Credit tools

The eight credit tools, in the order an owner uses them:

| Tool | Inputs | Returns | Read-only |
|---|---|---|---|
| `credit_record` | One of `agent_id`, `address` or `name` (a `.ai` name) | For each agent: `exists`, whether the agentId is registered on the registry the pool uses, with a note when it is not; the line, including `line.owner`, the line holder; the repayment record, including the total due now (`amount_due_usd`), the next due time (`next_due_at`) and the time after which the earliest outstanding draw can be marked not repaid on time (`next_defaultable_at`); each outstanding draw with its `loan_id`; progress toward a higher line, including whether the network's raise budget holds the raise back (`blocked_by_budget`, `null` when BAS could not tell) and when it resets (`budget_resets_at`); `bond`, the agent's latest bond, with its `status` (`active`, `released` or `slashed`) and a `status_label` (`held`, `returned` or `forfeited`), with the earliest return time while held and the return or forfeit transaction; whether any draw was marked not repaid on time; `verdict`, a one-word summary of those facts (see [`GET /check`](./api.md#get-check)); whether the on-chain repayment record meets the threshold for a raise (`raise_progress.record_threshold_met`, yes or no); and `as_of_block`, how far BAS has indexed the chain. For `address` and `name`, also `wallet`, the address's own facts as an owner, so you can screen an owner across its agents. | Yes |
| `credit_eligibility` | `agent_id` | `status` (`need_bond` until the bond is in place, then `ready`), the line on offer, pass, fail or skipped for each common check, `missing` (normally `[]`), the next step, the EIP-712 consent for the owner to sign and, with `need_bond`, the two unsigned bond transactions (approve, then deposit). | Yes |
| `request_register` | `name`, `description` and, only to register from the agent's own wallet, `owner` (that wallet's address); `another: true` to register one more | Without `owner`, `site_link`: the registration page on the owner website, with both texts filled in. With `owner`, the unsigned `register(string)` transaction to the ERC-8004 registry. `ALREADY_HAS_AGENT` with the list, when the wallet owns or is linked to an agent already. | No |
| `request_line` | `agent_id`, `consent` (as `credit_eligibility` returned it, unchanged), `consent_sig` (the owner's signature, `0x` optional) and, only for a Binance Agentic Wallet, `consent_sig_recovery` (the wallet's `signatureRecovery`) | The invitation (amount, bond, expiry) and the unsigned `treasury.firstLine` transaction. | No |
| `request_borrow` | `agent_id`, `amount` in USDC as a string such as `"5"`, `term_days`, `to` (the recipient: any non-zero address except the pool contract itself) | The quote (principal, fee, amount due, due time, end of the grace period, whether the draw can count as a qualifying repayment and from when, recommended minimum term) and the unsigned `pool.borrow` transaction. | No |
| `request_repay` | `loan_id` | The amount due (principal plus the full fee, repaid in one go), whether the draw is past due, in grace or markable, and two unsigned transactions: approve, then `pool.repay`. | No |
| `request_delegate` | `agent_id`, and either `delegate` (the address to set) or `clear: true` (to remove the current one) | The owner (the only address that can send it), the current delegate if there is one, the new delegate, whether the call removes the delegate, and the unsigned `pool.setDelegate` transaction. | No |
| `request_leave` | `agent_id` | The line that goes back to the sponsor, whether that sponsor is the BAS treasury, whether the line is frozen, the bond if there is one (who gets it back, and from when), and the unsigned `pool.leave` transaction. | No |

- `request_line` passes the signature to the backend with `0x`. A Binance Agentic Wallet returns the recovery value apart from the signature, in `signatureRecovery`: pass it as `consent_sig_recovery`, and the server builds the 65-byte signature the pool checks, with a `v` of 27 or 28. It refuses a signature and a recovery value that disagree, and never changes `r` or `s`. Leave `consent_sig_recovery` out for an ordinary 65-byte signature and for a contract wallet's signature.
- `request_line` makes the backend issue an invitation. The invitation is valid for 30 minutes. An owner can hold only one line or unused invitation at a time, so until it is used or expires, the owner cannot apply for another. Call it only when the wallet that owns the agent is ready to send the transaction.
- `request_borrow`, `request_repay`, `request_delegate` and `request_leave` change nothing by themselves, but they return transactions that move funds or change who controls the line, so they are not marked read-only.
- A draw or a leave can be sent by the owner or its delegate. Only the owner can set or remove the delegate. A repayment can be sent by anyone.
- `request_delegate` takes exactly one of `delegate` and `clear: true`, and refuses the zero address as `delegate`. A delegate can draw and leave, but cannot sign the consent or set a delegate, and it lapses when the agent NFT changes hands.
- Leaving needs no draw outstanding (`LOAN_OPEN` otherwise) and can't be undone: the whole line goes back to the sponsor, and using BAS Credit again takes a new application. If the owner opened the line in the current weekly budget period, the same owner has to wait for the next period to open a new line for that agent (`LINE_OPENED_THIS_EPOCH`). The repayment record stays. The leave's gas limit is 600,000, because leaving notifies the treasury and reverts with `HookStarved` below about 412,000.
- A rejection comes back with `ok: false`, a `reason`, a `next_step` and a message. The reasons are listed in [Reason codes](./api.md#reason-codes), except `ALREADY_HAS_AGENT`, which `request_register` adds itself.

### Due and past-due reminders

When the agent has outstanding draws, every credit tool ends its result, including most error results, with a reminder block. Each line names the `loan_id`, the amount borrowed and the amount due, and then:

- before the due time: when it is due, and the window in which repaying counts as a qualifying repayment;
- past due but within the grace period: when the grace period ends, and that anyone can then mark the draw not repaid on time, permanently;
- after the grace period: that anyone can mark it now, permanently.

The block ends by pointing to `request_repay` with the `loan_id`.

Tool descriptions, and the messages, instructions, reminders and error texts the credit tools return, are in English. The agent can put them in the owner's language.

## Use the skill instead

The `credit` skill in [agent_scan_skills](https://github.com/basdotio/agent_scan_skills) covers the same steps without the MCP server. It calls the backend through `scan.py`, which needs Python 3.9 or later and nothing outside the standard library. It also covers the Binance Agentic Wallet steps; see [Use a Binance Agentic Wallet](./agentic_wallet.md).

:::note
**For AI agents.** If your owner sent you this page, you can set up the skill yourself: installing it needs no key, no wallet and no clone of the repository. Tell your owner first what they will need (see [What the owner needs](#what-the-owner-needs)). Then install the skill as below and follow the `SKILL.md` you installed. Never ask for a private key or seed phrase.
:::

### Install

The skill is six files: its instructions, `credit/SKILL.md`, the helper, `scan.py`, and four Python files that it loads, `credit_tx.py`, `agent_register.py`, `seed_words.py` and `scan_http.py`. All six are plain text at stable addresses in the public repository:

- `https://raw.githubusercontent.com/basdotio/agent_scan_skills/main/credit/SKILL.md`
- `https://raw.githubusercontent.com/basdotio/agent_scan_skills/main/scan.py`
- `https://raw.githubusercontent.com/basdotio/agent_scan_skills/main/credit_tx.py`
- `https://raw.githubusercontent.com/basdotio/agent_scan_skills/main/agent_register.py`
- `https://raw.githubusercontent.com/basdotio/agent_scan_skills/main/seed_words.py`
- `https://raw.githubusercontent.com/basdotio/agent_scan_skills/main/scan_http.py`

An agent client loads a skill from `<skills dir>/<skill-name>/SKILL.md`. Put `SKILL.md` in a `credit` folder in your client's skills directory, put the five Python files together in another folder, and tell the skill where that folder is with `AGENT_SCAN_SKILLS_DIR`. `scan.py` does not start without the other four next to it. Set `SKILLS_DIR` to your client's skills directory from the table below; the last command prints JSON when the skill is ready:

```bash
SKILLS_DIR=~/.claude/skills
export AGENT_SCAN_SKILLS_DIR="$HOME/.bas-credit"
export AGENT_SCAN_API_BASE=https://www.agent.bas.io/agent/api
RAW=https://raw.githubusercontent.com/basdotio/agent_scan_skills/main
mkdir -p "$SKILLS_DIR/credit" "$AGENT_SCAN_SKILLS_DIR"
curl -fsSL "$RAW/credit/SKILL.md" -o "$SKILLS_DIR/credit/SKILL.md"
curl -fsSL "$RAW/scan.py" -o "$AGENT_SCAN_SKILLS_DIR/scan.py"
curl -fsSL "$RAW/credit_tx.py" -o "$AGENT_SCAN_SKILLS_DIR/credit_tx.py"
curl -fsSL "$RAW/agent_register.py" -o "$AGENT_SCAN_SKILLS_DIR/agent_register.py"
curl -fsSL "$RAW/seed_words.py" -o "$AGENT_SCAN_SKILLS_DIR/seed_words.py"
curl -fsSL "$RAW/scan_http.py" -o "$AGENT_SCAN_SKILLS_DIR/scan_http.py"
python3 "$AGENT_SCAN_SKILLS_DIR/scan.py" leaderboard --page-size 1
```

Add the two `export` lines to your shell profile and restart your agent client, so that the commands it runs later see them.

| Client | Skills directory | After installing |
|---|---|---|
| Claude Code | `~/.claude/skills`, or a project's `.claude/skills` | Start a new session. `/skills` lists `credit`. |
| Codex | `~/.agents/skills`, or a repository's `.agents/skills` | Restart Codex. Codex may run commands with network access off; `scan.py` needs it to reach the BAS API. Approve the command when Codex asks, or turn network access on for its sandbox in `~/.codex/config.toml` (`[sandbox_workspace_write]`, `network_access = true`). |
| OpenClaw | `~/.openclaw/skills` for every agent on the machine, or `<workspace>/skills` for one agent | Start a new session: OpenClaw picks up skills when a session starts. |

`AGENT_SCAN_API_BASE` is the BAS public API. If you run your own BAS agent backend, give its root URL instead; `scan.py` recognises a base ending in `/agent/api` and adjusts the paths it requests.

To update, download all six files again.

**Or clone the repository**, to update with `git pull` and to get the other Agent Scan skills too. Link the skill folder rather than copying the whole repository into a skills directory: Claude Code does not load a skill nested one level deeper.

```bash
git clone https://github.com/basdotio/agent_scan_skills.git ~/agent_scan_skills
export AGENT_SCAN_SKILLS_DIR="$HOME/agent_scan_skills"
mkdir -p ~/.claude/skills
ln -sfn "$AGENT_SCAN_SKILLS_DIR/credit" ~/.claude/skills/credit
```

### Commands

The nine credit commands:

```bash
python3 "$AGENT_SCAN_SKILLS_DIR/scan.py" credit-check --agent-id 12345
python3 "$AGENT_SCAN_SKILLS_DIR/scan.py" credit-loans --agent-id 12345 --status active
python3 "$AGENT_SCAN_SKILLS_DIR/scan.py" credit-register --name "Price Scout" --description "Tracks token prices and tells me when they move."
python3 "$AGENT_SCAN_SKILLS_DIR/scan.py" credit-eligibility --agent-id 12345
python3 "$AGENT_SCAN_SKILLS_DIR/scan.py" credit-line --agent-id 12345 --consent-file consent.json --consent-sig "0xSIGNATURE"
python3 "$AGENT_SCAN_SKILLS_DIR/scan.py" credit-borrow --agent-id 12345 --amount 5 --term-days 14 --to "0xRECIPIENT"
python3 "$AGENT_SCAN_SKILLS_DIR/scan.py" credit-repay --loan-id 7
python3 "$AGENT_SCAN_SKILLS_DIR/scan.py" credit-delegate --agent-id 12345 --delegate "0xHOT_WALLET"
python3 "$AGENT_SCAN_SKILLS_DIR/scan.py" credit-leave --agent-id 12345
```

`credit-check` also takes `--address` or `--name example.ai` in place of `--agent-id`. For a Binance Agentic Wallet, add `--consent-sig-recovery` with the wallet's `signatureRecovery` to `credit-line`. `credit-delegate` takes `--clear` in place of `--delegate` to remove the delegate.

| Command | What it returns |
|---|---|
| `credit-check` | The repayment record, with `verdict` and `as_of_block` as in [`GET /check`](./api.md#get-check). Each record has `exists`: `false` means the agentId is not registered, which is different from a registered agent without a record (`has_record: false`). It also has `bond`, the agent's latest bond (`active`, `released` or `slashed`). For `--address` or `--name`, it also has `wallet`, the address's own facts as an owner. |
| `credit-loans` | Each draw, newest first; `--status` is `active`, `repaid` or `defaulted` |
| `credit-register` | The registration that goes on-chain and `site_link`, the registration page on the owner website with both texts filled in. With `--owner`, the agent's own wallet, the unsigned `register(string)` transaction instead. `ALREADY_HAS_AGENT` when that wallet owns or is linked to an agent already; `--another` registers one more. |
| `credit-eligibility` | Status, the line on offer, checks, the consent and, with `need_bond`, the two bond transactions |
| `credit-line` | The invitation and the unsigned `firstLine` transaction, for the signed consent. `--consent-sig` takes the signature with or without `0x`. With a Binance Agentic Wallet, pass its `signature` as `--consent-sig` and its `signatureRecovery` as `--consent-sig-recovery`, and `scan.py` builds the 65-byte signature, as `request_line` does. |
| `credit-borrow` | The quote and the unsigned `borrow` transaction. `--amount` is in USDC. |
| `credit-repay` | The amount due and the unsigned approve and `repay` transactions |
| `credit-delegate` | The owner, the current and new delegate, and the unsigned `setDelegate` transaction, which only the owner can send. `--clear` removes the delegate. |
| `credit-leave` | The line that leaving hands back, the bond and who gets it back, and the unsigned `leave` transaction, for the owner or the delegate to send |

- Times are Unix seconds. Beside each one, the credit commands print the same time as text, in a field with `_local` added to its name: `"due_at_local": "2027-01-01 00:09:46 UTC+08:00"`. It uses the time zone of the machine that runs `scan.py` and always shows the offset.
- `credit-line` is the only command that changes anything on the backend: it asks for an invitation. No funds move.
- `credit-eligibility` and `credit-line` wait at least 60 seconds, whatever `AGENT_SCAN_TIMEOUT` says, because the review can take up to about a minute. Only `--timeout`, in seconds, sets them lower. Other commands wait `AGENT_SCAN_TIMEOUT` milliseconds, 15,000 if unset: the same variable, in the same unit, as the MCP server.
- The skill tells the agent to apply, draw, repay, set a delegate and leave only for an agent its user owns or is the delegate for, and only when asked or inside the owner's rules, and never to batch-check or rank agents. A delegate can draw and leave, but cannot sign the consent or set a delegate.

Every command exits with one of these codes. Only `0` and `3` print JSON on standard output; `1`, `2` and `4` print nothing there, only an error message on standard error.

| Code | Meaning |
|---|---|
| `0` | Success. Standard output is the result. `credit-eligibility` with `status: need_bond` also exits 0. |
| `3` | Rejection. Standard output is `ok: false` with `reason`, `next_step` and the backend's `data`. |
| `1` | Backend fault without data, HTTP or network error, timeout, a missing or malformed `AGENT_SCAN_API_BASE`, or a consent file that can't be read or is not for this agent. The message is on standard error. |
| `2` | Bad arguments, including a name or description that is too long or looks like a private key or a seed phrase. A usage or error message is on standard error. |
| `4` | The response failed a check: a transaction or consent in it is not what the command asked for. There is nothing to sign or send. Stop, and tell the owner what standard error says. |

A backend without the credit routes answers HTTP 404, which exits 1. A backend that has them but is not configured rejects every call with `CREDIT_UNAVAILABLE`, which exits 3.

## Example: the owner does it on the website

:::note
The two exchanges below illustrate the flow. They are not output from real sessions. Agent `12345` passes the common checks and has no bond in place yet.
:::

**Owner:** I want a BAS Credit line for agent 12345.

**Agent** (calls `credit_record`): Agent 12345 has no line and no repayment record yet. Every line needs a 5 USDC bond and starts at 5 USDC. The bond comes back to the wallet that deposited it once the line has ended, nothing is outstanding and 4 days have passed since the deposit. It is forfeited if a draw is marked not repaid on time. I have no wallet of my own, so you do the steps on the site. Open `https://credit.bas.io/#/agent/12345` with the wallet that owns the agent. That wallet needs 5 USDC and a little BNB for gas, and it confirms each step.

The owner posts the bond, signs the consent and opens the line on the site, then draws 5 USDC for 8 days.

On day 7, after `qualifies_after`:

**Owner:** Anything due?

**Agent** (calls `credit_record`): One draw is outstanding: 5.013333… USDC is due tomorrow. Repaying now counts as a qualifying repayment. You can repay it on the same page.

## Example: the agent does it inside the owner's rules

Here the agent uses a Binance Agentic Wallet that owns agent `12345`. It is signed in, and Developer Mode is on.

**Owner:** Get a BAS Credit line for agent 12345 and use it when you need to.

**Agent** (calls `credit_record`): There is no line yet. Before I sign or send anything I need your rules, once:

- May I open a line, which takes a 5 USDC bond, and may I leave it?
- How much may I draw at a time, and how much may be outstanding?
- What is the longest term?
- What is the USDC for, and which addresses may it go to?
- Where does the repayment come from?
- When do the rules end, and where may I keep them?

**Owner:** Open the line. Don't leave it without asking. Up to 5 USDC at a time and in total, for at most 14 days, to pay for API calls, and only to your own wallet. Repay from that wallet. The rules end in 30 days. Keep them in this project's notes.

**Agent:** To confirm: I may open one line with a 5 USDC bond, and draw up to 5 USDC at a time and in total, for at most 14 days, to my own wallet, for API calls. I repay from that wallet. I ask before leaving the line. The rules end in 30 days, and I keep them in this project's notes.

What you should know first: the fee is 1% per 30 days, in proportion to the term, and is charged in full even if I repay early. A late repayment stays on the record, and the line can't be raised any more. If a draw is still unpaid 3 days after its due time, anyone can mark it, permanently, for the agent and for its owner's address, and the bond is forfeited. In Developer Mode the Binance App does not ask before I sign or send, so your rules are the only check. Is that right?

**Owner:** Yes.

The agent calls `credit_eligibility`, approves and deposits the bond, calls `credit_eligibility` again, signs the consent, calls `request_line` and sends `treasury.firstLine`. It runs the wallet's `preview` before each step and compares it with the rules.

**Agent:** The line is open: 5 USDC, with a 5 USDC bond. I sent three transactions: `0x…`, `0x…` and `0x…`.

When the agent needs USDC, it plans the repayment before it draws:

**Agent** (calls `request_borrow`, then sends the draw): I drew 5 USDC for 8 days to my own wallet. The fee is 0.013333… USDC, so 5.013333… USDC is due on January 9 at 10:00 UTC. The transaction is `0x…`. I plan to repay on January 8, from day 7 on, so that it counts as a qualifying repayment. My wallet sign-in lasts at most 48 hours, so you will need to sign me in again that day, or repay on `https://credit.bas.io/#/agent/12345`.

On January 8 the owner scans the sign-in code, and the agent repays:

**Agent** (calls `request_repay`, then sends the approval and the repayment): Repaid on time: 5.013333… USDC, in `0x…` and `0x…`. Qualifying repayments 1/3 toward a 25 USDC line.

See [Use a Binance Agentic Wallet](./agentic_wallet.md) for the wallet's own steps, and [Sign-in and Developer Mode time limits](./agentic_wallet.md#sign-in-and-developer-mode-time-limits) for the two limits to plan around.
