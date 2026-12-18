---
sidebar_position: 8
sidebar_label: Contracts
---
# BAS Credit contracts

BAS Credit runs on four contracts on BNB Smart Chain:

| Contract | Upgradeable | Role |
|---|---|---|
| `CreditPool` | Yes, transparent proxy | Holds the USDC. Records every line, draw and repayment, and marks draws not repaid on time. |
| `TreasurySponsor` | Yes, transparent proxy | The BAS treasury, the only sponsor in this phase. Opens first lines against a BAS invite and the owner's consent, and raises, lowers and closes lines by rule. |
| `InviteBond` | No | Holds the refundable 5 USDC bonds of the bond lane. |
| `CreditLens` | No | Read-only views over the pool. |

All amounts are USDC integers with 18 decimals: 5 USDC is `5000000000000000000`. All times are Unix seconds. The ABIs are in the [`abi/`](https://github.com/basdotio/bas-credit-contracts/tree/abi-v1/abi) directory of the contracts repository.

The `cast` examples use the variables from [Set up your environment](./quick_start.md#set-up-your-environment).

## Deployed addresses

### BNB Smart Chain

Chain ID 56.

| Contract | Address |
|---|---|
| CreditPool (proxy) | `0x1DE1b539c6503113F5DdAB5E25F80DED9E77D4B5` |
| TreasurySponsor (proxy) | `0x5b9535D343DD2EaAFc904e8b025358aaCc951Ccb` |
| InviteBond | `0x8b2564522561c24B754d963C080dA18fff3E067a` |
| CreditLens | `0x30cF25bd3E845A0C5A634aFcEEef6b44fB80eD23` |
| TimelockController | `0x345A27E1D0DE10b9596f4c4830d3A63918F5067C` |
| BAS Safe (2-of-3 multisig) | `0xd4726a07Ce86D44D0cf3361f964ccb41F69a6B2f` |
| ERC-8004 Identity Registry | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` |
| USDC (USD Coin, 18 decimals) | `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d` |
| Binance Agent ID | `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` |

The BAS Safe is the guardian of the pool and the treasury, the receiver of the treasury's sponsor fees, the beneficiary of slashed bonds, and the only proposer, executor and canceller of the timelock; see [Upgrades and governance](#upgrades-and-governance).

The treasury acts through its own ERC-8004 identity, the root that sponsors every line. Its `agentId` is the `sponsorId` in every consent and the `AGENT_SCAN_CREDIT_ROOT_ID` of the [MCP server](./agent_tools.md). Treasury root `agentId`: `425229`. You can also read it on-chain:

```bash
cast call "$TREASURY" "agentId()(uint256)" --rpc-url "$RPC"
```

The Identity Registry above is the ERC-8004 registry the pool reads agents from. It is a different deployment from the Identity Registry listed in [ERC-8004 Contracts](../erc8004/contracts.md).

### BNB Smart Chain Testnet

Chain ID 97. For trying BAS Credit with test tokens: see [Try it on the testnet](./quick_start.md#try-it-on-the-testnet).

| Contract | Address |
|---|---|
| CreditPool (proxy) | `0xD219476E83C4b9A1901A01C8b95171F1403cfF85` |
| TreasurySponsor (proxy) | `0xfD7FFa647Cd73347f2F0de940ebf144D44Cb6115` |
| InviteBond | `0x126f5f88183350af8074901663F9e4BD1e65892F` |
| CreditLens | `0x032C5d975793F3a4D50FfDddee0d3819994A6437` |
| TimelockController | `0xdA5E02F31E3dD8E356CA451fbF4858aC8F119DDE` |
| BAS Safe (2-of-3 multisig) | `0x887b99a7A62C6A704d85D68A14B591ce3375B13F` |
| ERC-8004 Identity Registry | `0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| MockU (test token, 18 decimals) | `0x4664886cED7928c70339109C19F4Df6DaB4bEcDa` |

Treasury root `agentId`: 3066.

- MockU has no value, and anyone can mint it with `mint(address,uint256)`.
- The amounts, the fee and the bond match mainnet, in MockU instead of USDC. The timers are shorter, the raise's internal check on the repayment history asks for less, and the timelock has no delay. See the [comparison table](./quick_start.md#try-it-on-the-testnet).
- The testnet contracts are the version upgraded on December 4, 2026. They do not have the pre-deployment fixes of December 11, so the testnet does not reject a draw sent to the pool itself, an invite that expires more than 1 hour ahead, or identity 0 as a sponsor.
- As on mainnet, the Identity Registry here is the one the pool reads agents from. It is not the testnet Identity Registry listed in [ERC-8004 Contracts](../erc8004/contracts.md).

## CreditPool

Use the proxy address. The functions an agent's owner, a delegate, a payer or a reader need:

```solidity
// Draw, repay, leave
function borrow(uint256 agentId, uint256 amount, uint64 term, address to, uint256 maxFee)
    external returns (uint256 loanId);
function repay(uint256 loanId, uint256 expectedAgentId, uint256 maxDue) external;
function leave(uint256 agentId) external;
function setDelegate(uint256 id, address delegate) external;
function markDefault(uint256 loanId) external;

// Read
function getAgent(uint256 id) external view returns (Agent memory);
function getLoan(uint256 loanId) external view returns (Loan memory);
function loansOf(uint256 id) external view returns (uint256[] memory);
function quoteFee(uint256 agentId, uint256 principal, uint64 term)
    external view returns (uint256 fee, uint256 sponsorCut, uint256 reserveCut, uint256 premium);
function ownerDefaults(address) external view returns (uint256);
function delegateOf(uint256) external view returns (address);
function isController(uint256 id, address who) external view returns (bool);
function nonces(uint256) external view returns (uint256);
function consentDigest(Consent calldata c) external view returns (bytes32);
function pausedUntil() external view returns (uint64);
function getParams() external view returns (Params memory);
```

- `borrow` draws on the line. The caller must be the agent's NFT owner or its delegate, otherwise it reverts with `NotController`. It reverts while the pool is paused.
  - `amount` must be within 5 to 25 USDC and no more than the line has available.
  - `term` is in seconds, from 1 to 30 days. The HTTP API takes whole days.
  - `to` receives the USDC. It does not have to be the owner, but it must not be the zero address or the pool itself. A draw to the pool reverts with `InvalidParams`.
  - `maxFee` caps the fee. If the fee would be higher, the call reverts with `FeeTooHigh`. The HTTP API sets it to the quoted fee.
  - Before it pays out, the pool asks the treasury. The treasury says yes only when the current NFT holder is the line owner (`lineOwner`) and, on the bond lane, that owner's own bond is in place. On a line without a bond, a bond from another wallet blocks the draw. A refusal reverts with `BorrowBlockedByBacker`.
  - It needs a gas limit of at least about 869,000; send 1,000,000. Emits `Borrowed`.
- `repay` repays one draw in full: principal plus the whole fee, even when repaid early. Anyone can call it, also while the pool is paused and after the due time, until the draw is marked. The caller must first approve the pool for the amount due, and the pool takes the USDC from the caller. `expectedAgentId` and `maxDue` make sure the payer repays the draw it meant to (`WrongLoan`) and no more than it expected (`DueTooHigh`). A repayment counts as a qualifying repayment when the time held, capped at the term, is at least the draw's `minScoreTerm`. Emits `Repaid`.
- `leave` ends the agent's line. The owner or the delegate can call it, only when no draw is outstanding (`LoanOpen` otherwise), also while paused. The whole line goes back to the sponsor. The agent's record and first-line date stay.
- `setDelegate` sets the one address that can draw and leave for the agent. Only the current NFT owner can call it (`NotOwnerOf` otherwise). A new call replaces the previous delegate; the zero address removes it. A delegate cannot sign the consent, and it stops acting for the agent as soon as the NFT changes hands, unless the NFT returns to the owner who set it: after buying an agent back, set a new delegate or the zero address.
- `markDefault` marks a draw not repaid on time. Anyone can call it once the grace period is over (`block.timestamp > defaultableAt`), not while the pool is paused (`Paused`). Before that it reverts with `LoanNotDue`, and on a draw already repaid or marked with `LoanNotActive`. When a repayment and a mark land in the same block, whichever is first wins and the other reverts with `LoanNotActive`. The mark is permanent:
  - the agent is marked (`defaulted`) and can never draw or get a line again;
  - `ownerDefaults` goes up by one for the owner at the time of the draw, which stops every agent of that address from drawing;
  - the sponsor's stake covers the principal and the unpaid fee;
  - once the agent's last outstanding draw closes, the rest of its line goes back to the sponsor.

  Emits `Defaulted`.
- `getAgent` and `getLoan` return the structs below. `getLoan` on an unknown ID returns a zeroed struct with status `None`.
- `loansOf` returns every draw ID of an agent, oldest first. Draw IDs start at 1.
- `quoteFee` returns what a draw would cost now. `fee` is `principal × feeBps × term / (10,000 × 30 days)`, rounded down. `premium` is always 0 on a treasury line.
- `ownerDefaults(owner)` is the number of draws marked not repaid on time against an owner address. Above 0, that address can no longer draw or open a line.
- `delegateOf(id)` returns the delegate last set. After the NFT changes hands it may still return the old address, which no longer acts for the agent. `isController(id, who)` gives the current answer.
- `nonces(id)` is the nonce the next consent must carry. It goes up by one each time a consent is used.
- `consentDigest` returns the EIP-712 digest of a consent, so you can check your signing code against the contract. See [Consent (EIP-712)](#consent-eip-712).
- `pausedUntil` is the end of the current pause. The pool is paused while `block.timestamp < pausedUntil()`.
- `getParams` returns the pool parameters. See [Parameters](#parameters).

```bash
cast call "$POOL" "ownerDefaults(address)(uint256)" "$OWNER" --rpc-url "$RPC"          # >0 means this owner was marked
```

To leave, take the `leave` transaction from [`GET /tx/leave`](./api.md#get-txleave), which fills in the gas limit, and send it with the `send_tx` helper from the [quick start](./quick_start.md). The last two lines get a bond back once the line has ended:

```bash
curl -s "$API/tx/leave?agent_id=$AGENT_ID" > leave.json
jq '{code, reason: .data.reason} + (.data | {line_usd, frozen, bond})' leave.json
send_tx "$(jq -c '.data.transaction' leave.json)" "$POOL"   # pool.leave
cast call "$BOND" "releasable(uint256)(bool)" "$AGENT_ID" --rpc-url "$RPC"   # true 4 days after the deposit, once the line has ended
cast send "$BOND" "release(uint256)" "$AGENT_ID" --account "$ACCOUNT" --rpc-url "$RPC"   # or wait for the keeper
```

To set or remove a delegate, take the `setDelegate` transaction from [`GET /tx/delegate`](./api.md#get-txdelegate) and send it from the owner's address the same way.

The pool also has functions for depositors and sponsors, such as `deposit`, `withdraw`, `enrollRoot` and `vouchWithConsent`. Only approved depositors can deposit, and the only one is the TreasurySponsor proxy, so this page does not cover them. They are in the ABI.

### Structs

```solidity
struct Agent {
    bool enrolled;
    bool isRoot;
    bool defaulted;
    bool frozen;
    uint64 enrolledAt;
    uint64 lastBorrowAt;
    uint64 lastRepayAt;
    uint256 sponsor;
    uint256 delegatedIn;
    uint256 delegatedOut;
    uint256 principalOut;
    uint256 activeLoans;
    uint256 premiumBps;
    uint256 premiumCap;
    uint256 loansRepaid;
    uint256 volumeRepaid;
    uint256 feesPaid;
    uint256 childrenDefaulted;
    uint256 qualifiedRepaid;
    uint256 dollarSecondsRepaid;
}

struct Loan {
    uint256 agentId;
    uint256 sponsorId;
    uint256 principal;
    uint256 fee;
    uint256 sponsorCut;
    uint256 reserveCut;
    uint256 premium;
    address owner;
    uint64 issuedAt;
    uint64 dueAt;
    uint64 defaultableAt;
    uint64 minScoreTerm;
    uint64 closedAt;
    LoanStatus status;
}

enum LoanStatus { None, Active, Repaid, Defaulted }
```

`Agent`:

- `enrolledAt` is when the agent first got a line. It is written once and never reset.
- `defaulted` is permanent. `frozen` is cleared when the line ends.
- `sponsor` is the sponsor's `agentId`, 0 when the agent has no line. `delegatedIn` is the current line, and `principalOut` and `activeLoans` are the draws outstanding.
- `loansRepaid`, `volumeRepaid` and `feesPaid` count repaid draws, their principal and their fees. `qualifiedRepaid` counts qualifying repayments. `dollarSecondsRepaid` is the sum of principal × seconds held, capped at the term, over repaid draws.
- `isRoot`, `delegatedOut` and `childrenDefaulted` apply to sponsor identities. `premiumBps` is always 0 on a treasury line. `premiumCap` records the consent's `maxPremiumBps`, which is 0 for a line opened through the API.

`Loan`:

- Every field is fixed when the draw is made. Only `status` and `closedAt` change later.
- `fee` is charged in full whatever the repayment time. `sponsorCut` and `reserveCut` are its split, worked out at draw time.
- `owner` is the NFT owner at the time of the draw. A mark is recorded against this address.
- `defaultableAt` is `dueAt` plus the grace period. `minScoreTerm` is the hold this draw needs for a qualifying repayment, fixed at draw time, so a later parameter change does not affect it.

### Events

```solidity
event Borrowed(uint256 indexed loanId, uint256 indexed agentId, uint256 indexed sponsorId, uint256 principal, uint256 fee, uint64 dueAt, address to);
event Repaid(uint256 indexed loanId, uint256 indexed agentId, uint256 principal, uint256 fee, address payer);
event Defaulted(uint256 indexed loanId, uint256 indexed agentId, uint256 indexed sponsorId, uint256 principal, uint256 sharesBurnt, address owner);
event SponsorChanged(uint256 indexed agentId, uint256 indexed from, uint256 indexed to);
event PremiumSet(uint256 indexed sponsorId, uint256 indexed agentId, uint256 premiumBps);
event Vouched(uint256 indexed sponsorId, uint256 indexed agentId, uint256 amount, uint256 delegatedIn);
event Released(uint256 indexed sponsorId, uint256 indexed agentId, uint256 amount, Release reason);
event DelegateSet(uint256 indexed agentId, address delegate);
event Frozen(uint256 indexed sponsorId, uint256 indexed agentId, bool frozen);
event PausedUntil(uint64 until);

enum Release { Unvouch, Leave, Handoff, Freeze, DefaultResidual }
```

- `Borrowed`, `Repaid` and `Defaulted` record each draw, repayment and mark. `Defaulted.owner` is the address the mark is recorded against.
- `SponsorChanged` is emitted when an agent gets a sponsor through a consent, with `from` 0 for a first line or the previous sponsor on a handoff, and when the agent leaves with `leave`, with `to` 0. When a line ends any other way (a reclaim, a transfer close, a freeze, or the last draw of a marked agent closing), the pool emits `Released` but no `SponsorChanged`. `getAgent(id).sponsor` is 0 once the line has ended.
- `PremiumSet` is emitted with every consent-based opening, and when a sponsor changes the premium on the agent's future draws. On a treasury line `premiumBps` is always 0.
- `Vouched` is emitted when a line is opened or raised. `delegatedIn` is the line after the change.
- `Released` is emitted when a line, or part of it, goes back to the sponsor. `reason` is:
  - `Unvouch` when the treasury takes it back (reclaim, trim or a transfer close);
  - `Leave` for `leave`;
  - `Handoff` when the agent moves to another sponsor;
  - `Freeze` when a freeze returns the undrawn part of the line, and again with each repayment on a frozen line, which returns the repaid part, until nothing is left and the line has ended;
  - `DefaultResidual` when a marked agent's remaining line returns after its last draw closes.
- `Frozen` is emitted when the Safe freezes a line through the treasury (`frozen` is `true`) or the timelock unfreezes it. A freeze with no draw outstanding ends the line at once.
- `PausedUntil` carries the end of a pause, or 0 when the pool is unpaused.

## TreasurySponsor

The BAS treasury holds one ERC-8004 identity as its sponsor identity (`agentId()`), stakes BAS funds behind it in the pool, and opens lines by rule. Use the proxy address.

```solidity
function firstLine(
    uint256 id,
    uint256 amount,
    bool bonded,
    uint64 expiry,
    bytes calldata invite,
    CreditPool.Consent calldata c,
    bytes calldata consentSig
) external;

function agentId() external view returns (uint256);
function lineOwner(uint256) external view returns (address);
function lineBonded(uint256) external view returns (bool);
function eligibleForRaise(uint256 id) external view returns (bool);
function reclaimableAt(uint256 id) external view returns (uint256);
function epochRoom() external view returns (uint256);
function trustRoom() external view returns (uint256);
function raiseRoom() external view returns (uint256);
function epochCap() external view returns (uint256);
function trustCap() external view returns (uint256);
function raiseCap() external view returns (uint256);
function rules() external view returns (Rules memory);

// Keeper only
function raise(uint256 id) external;
function trim(uint256 id) external;
function closeTransferred(uint256 id) external;

// Anyone
function reclaim(uint256 id) external returns (uint256 amount);
```

- `firstLine` opens a first line. Anyone can submit it; in practice the owner sends the transaction that `POST /line` returns. It needs two signatures: a BAS invite for this agent, this owner, this amount and this lane, valid for 30 minutes, and the owner's [consent](#consent-eip-712).
  - The invite must not have expired, and its `expiry` must be no more than 1 hour ahead (`InviteExpired` otherwise). BAS signs invites for 30 minutes.
  - `amount` must be the first tier (5 USDC) or the second (25 USDC). The bond lane (`bonded`) opens 5 USDC only.
  - On the bond lane the consenting owner's own bond must be in place (`BondRequired`). Without a bond, a bond someone else posted on the agent blocks the line (`StaleBond`).
  - The owner must never have been marked (`OwnerDefaulted`), and the weekly budgets must have room (`EpochCapReached`, `TrustCapReached`).
  - The pool then checks the consent: the owner in it is the current NFT holder and signed it, with the right nonce (`BadConsent` otherwise), before its deadline (`ConsentExpired`).
  - Records `lineOwner` and `lineBonded`. Emits `Invited` and `FirstLine`, and the pool emits `SponsorChanged`, `PremiumSet` and `Vouched`.
- `agentId` is the treasury's identity. It is the `sponsorId` in every consent.
- `lineOwner(id)` is the owner who consented to the line. Draws on the line work only while this address holds the agent NFT, from the address itself or its delegate. After the line ends it still returns the last line owner, so read it together with `lens.available(id)` or the `line` of `creditReport`: it means something only while a line is open.
- `lineBonded(id)` is `true` when the line was opened on the bond lane.
- `eligibleForRaise(id)` says whether a raise to 25 USDC passes the record checks now: a treasury line above 0 and below 25 USDC; the agent never marked and not frozen; at least 3 qualifying repayments; 14 days since its first line; an internal check on repayment history, which on the usual path is already met by the time the other conditions hold; and the current NFT holder is the line owner and has never been marked. A raise also needs room in the weekly raise budget and free treasury stake. The keeper also checks the line owner's own record off-chain: its own 3 qualifying repayments and 14 days since it first opened a line for the agent, no late repayment of its own on the agent, and no draw on the agent past its due time. See [Raises](./concepts.md#raises).
- `reclaimableAt(id)` is when `reclaim` will succeed if nothing else happens: 30 days after the latest of the line's opening or raise, the last draw and the last repayment. It is 0 when there is nothing to reclaim or a draw is outstanding.
- `epochRoom`, `trustRoom` and `raiseRoom` are what is left in the current weekly period for new first lines on both lanes, for first lines without a bond, and for raises. `GET /pool` reports the same values.
- `epochCap`, `trustCap` and `raiseCap` are the three weekly caps those rooms are measured against. They sit outside `Rules`, so a `setRules` call cannot undo a cap the Safe has lowered. See [Parameters](#parameters).
- `rules` returns the `Rules` struct. See [Parameters](#parameters).
- `raise`, `trim` and `closeTransferred` can be called only by the BAS keeper key (`NotKeeper` otherwise):
  - `raise` tops a line up to 25 USDC when `eligibleForRaise` holds. Emits `Raised`.
  - `trim` takes the undrawn part of a line above 5 USDC back after a late repayment, and never takes the line below 5 USDC. With draws outstanding it takes what it can and runs again later. Emits `Trimmed`.
  - `closeTransferred` closes the whole line once the NFT holder is no longer the line owner, or the identity no longer exists, and no draw is outstanding. Emits `ClosedTransferred`.
- `reclaim` takes back the whole line of an agent that has been idle for 30 days with no draw outstanding (`NotIdle`, `LoanOpen` otherwise). Anyone can call it. The agent keeps its record and can apply again. Emits `Reclaimed`.

```bash
cast call "$TREASURY" "lineOwner(uint256)(address)" "$AGENT_ID" --rpc-url "$RPC"        # the owner the line is bound to; it (or its delegate) draws while it holds the agent
```

Invites are EIP-712 messages `Invite(uint256 agentId,address owner,uint256 amount,bool bonded,uint64 expiry)` under the domain `BAS Credit Treasury`, version `1`, on the TreasurySponsor proxy. BAS signs them with its invite key; you never sign one.

### Events

```solidity
event FirstLine(uint256 indexed agentId, uint256 amount, bool bonded, address indexed owner, address caller);
event Invited(uint256 indexed agentId, address indexed inviter, uint64 expiry);
event Raised(uint256 indexed agentId, uint256 added, uint256 lineNow);
event Trimmed(uint256 indexed agentId, uint256 removed, uint256 lineNow);
event Reclaimed(uint256 indexed agentId, uint256 amount, address indexed caller);
event ClosedTransferred(uint256 indexed agentId, address indexed lineOwner, uint256 amount);
```

## InviteBond

The bond contract has no owner and no admin and cannot be upgraded. Its parameters are fixed at deployment.

```solidity
struct Bond {
    address depositor;
    uint64 at;
    uint256 amount;
}

function deposit(uint256 agentId) external;
function release(uint256 agentId) external;
function slash(uint256 agentId) external;

function bonds(uint256 agentId) external view returns (Bond memory);
function isBonded(uint256 agentId) external view returns (bool);
function releasable(uint256 agentId) external view returns (bool);
function slashable(uint256 agentId) external view returns (bool);
function unusedReleaseAt(uint256 agentId) external view returns (uint256);
function amount() external view returns (uint256);
function unusedAfter() external view returns (uint64);
function beneficiary() external view returns (address);
```

- `deposit` locks `amount()`, 5 USDC, behind the agent. Approve that amount to the bond contract first.
  - Only the current NFT owner can deposit (`NotOwner`).
  - The agent must never have been marked (`AgentDefaulted`) and must have no draw outstanding (`LoanOpen`). It must have no line, or a treasury line (`NotTreasuryLine`).
  - One bond per agent. The same depositor cannot deposit twice (`AlreadyBonded`). If a previous owner's bond is on the agent, the new owner's deposit replaces it and refunds it to the previous owner in the same transaction. The new bond starts its own clock.
  - Emits `Bonded`, and `Released` for a refunded previous bond.
- `release` returns the bond to its depositor. Anyone can call it, and the BAS keeper calls it when the conditions hold: the agent has never been marked, has no draw outstanding, has no line, and at least 4 days have passed since the deposit. The bond cannot come back while the line is open. A draw past its due time is still outstanding, so the depositor cannot take the bond back ahead of a mark. Reverts with `NoBond` or `NotReleasable` otherwise. Emits `Released`.
- `slash` sends the bond of a marked agent to the beneficiary, the BAS Safe. Anyone can call it (`NotDefaulted` before a mark). Emits `Slashed`.
- `bonds` returns the depositor, the deposit time and the amount. `isBonded` is `true` while a bond is held. `releasable` and `slashable` say whether `release` and `slash` would succeed now. `unusedReleaseAt` is the deposit time plus 4 days, 0 without a bond; the release still needs no line and no outstanding draw.
- `amount`, `unusedAfter` and `beneficiary` are the fixed parameters: the bond size (5 USDC), the time after a deposit before a release (4 days, in seconds), and the address that receives slashed bonds (the BAS Safe).

```bash
cast call "$BOND" "releasable(uint256)(bool)" "$AGENT_ID" --rpc-url "$RPC"   # true 4 days after the deposit, once the line has ended
cast send "$BOND" "release(uint256)" "$AGENT_ID" --account "$ACCOUNT" --rpc-url "$RPC"   # or wait for the keeper
```

### Events

```solidity
event Bonded(uint256 indexed agentId, address indexed depositor, uint256 amount);
event Released(uint256 indexed agentId, address indexed depositor, uint256 amount);
event Slashed(uint256 indexed agentId, address indexed beneficiary, uint256 amount);
```

## CreditLens

A read-only contract with views over the pool. It cannot be upgraded.

```solidity
struct CreditReport {
    bool enrolled;
    bool isRoot;
    bool defaulted;
    bool frozen;
    uint256 sponsor;
    uint256 line;
    uint256 available;
    uint256 delegatedIn;
    uint256 delegatedOut;
    uint256 stake;
    uint256 principalOut;
    uint256 activeLoans;
    uint256 loansRepaid;
    uint256 volumeRepaid;
    uint256 feesPaid;
    uint256 qualifiedRepaid;
    uint256 dollarSecondsRepaid;
    uint256 childrenDefaulted;
    uint64 enrolledAt;
    uint64 lastBorrowAt;
    uint64 lastRepayAt;
    uint256 score;
}

function creditReport(uint256 id) external view returns (CreditReport memory r);
function available(uint256 id) external view returns (uint256);
```

- `available(id)` is the USDC the agent can draw now: its line minus the draws outstanding. It is 0 when the agent has no line, is frozen or has been marked. For a sponsor identity it returns the free stake. It does not look at the owner: when the owner address has been marked (`ownerDefaults` above 0) or the NFT has changed hands since the line was opened (`lineOwner` is no longer `ownerOf`), nothing can be drawn even though `available` is above 0.
- `creditReport(id)` gathers an agent's record in one call:
  - `enrolled` is `true` once the agent has ever had a line.
  - `line` is the current line, 0 once the agent has been marked. For a sponsor identity it is the stake, which `stake` also holds.
  - `available` is the same value as `available(id)`.
  - The other fields mirror the pool's `Agent` struct.
  - `score` exists in the struct but is not a public signal. Do not display or interpret it.

```bash
cast call "$LENS" "available(uint256)(uint256)" "$AGENT_ID" --rpc-url "$RPC"            # USDC available to draw, 18 decimals
cast call "$LENS" "creditReport(uint256)((bool,bool,bool,bool,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint64,uint64,uint64,uint256))" "$AGENT_ID" --rpc-url "$RPC"
```

## Consent (EIP-712)

The owner signs one consent to open a line. Signing moves no funds.

| Domain field | Value |
|---|---|
| `name` | `BAS Credit` |
| `version` | `1` |
| `chainId` | `56` |
| `verifyingContract` | The CreditPool proxy (`$POOL`) |

```solidity
struct Consent {
    uint256 agentId;
    uint256 sponsorId;
    address owner;
    uint256 maxPremiumBps;
    uint256 nonce;
    uint256 deadline;
}

bytes32 constant CONSENT_TYPEHASH = keccak256(
    "Consent(uint256 agentId,uint256 sponsorId,address owner,uint256 maxPremiumBps,uint256 nonce,uint256 deadline)"
);
```

| Field | Value |
|---|---|
| `agentId` | Your agent. |
| `sponsorId` | The treasury's identity, `TreasurySponsor.agentId()`. |
| `owner` | The agent's current owner, `ownerOf(agentId)` in the Identity Registry. The owner signs. |
| `maxPremiumBps` | Must be `0`. |
| `nonce` | `pool.nonces(agentId)`. |
| `deadline` | Unix seconds. The pool rejects the consent after it (`ConsentExpired`). BAS requires it to be no earlier than the invite's expiry, 30 minutes after `POST /line`. `GET /eligibility` sets it one hour ahead. |

- The pool computes its domain separator from these constants and does not implement ERC-5267 `eip712Domain()`, so a wallet cannot read the domain from the contract. Use the domain above, or the complete `consent` object that `GET /eligibility` returns.
- The pool would accept a `maxPremiumBps` up to 200, but BAS rejects any consent where it is not `0` (`BAD_CONSENT`), and the treasury charges no premium.
- An ordinary address signs with ECDSA. A contract wallet is checked through ERC-1271 `isValidSignature`.
- Only the owner of the identity named in `sponsorId`, the treasury, can use a consent, so a copy of a signed consent is of no use to anyone else. Using one raises the agent's nonce by one.

```bash
jq '.data.consent' eligibility.json > consent.json
SIG=$(cast wallet sign --data --from-file consent.json --account "$ACCOUNT")
```

## Parameters

Mainnet values. Read the live values with `pool.getParams()`, `treasury.rules()`, `treasury.epochCap()`, `treasury.trustCap()`, `treasury.raiseCap()`, `bond.amount()` and `bond.unusedAfter()`. Every change to the pool parameters, the treasury rules or the caps goes through the 48-hour timelock, whether it tightens or loosens them. The only exception is `lowerCaps`: the Safe can lower the three weekly caps at once. See [Upgrades and governance](#upgrades-and-governance).

**CreditPool `Params`**

| Field | Value | Meaning |
|---|---|---|
| `minLoan` | 5 USDC | Smallest draw |
| `maxLoan` | 25 USDC | Largest draw |
| `minTerm` | 1 day | Shortest term |
| `maxTerm` | 30 days | Longest term |
| `grace` | 3 days | Time after `dueAt` before a draw can be marked |
| `minScoreTerm` | 7 days | Hold needed for a qualifying repayment, written into each draw |
| `feeBps` | 100 | Fee of 1% per 30 days of term |
| `sponsorFeeBps` | 2500 | 25% of the fee goes to the sponsor |
| `protocolFeeBps` | 2500 | 25% of the fee goes to the pool reserve; the rest stays in the pool |
| `minStake` | 100 USDC | Smallest stake for a sponsor identity |
| `maxUtilizationBps` | 10000 | Draws outstanding may use up to 100% of pool assets |
| `keeperBounty` | 0 | Nothing is paid to whoever marks a draw |

Fee examples for a 5 USDC draw: 8 days, 0.013333… USDC; 14 days, 0.023333… USDC; 30 days, 0.05 USDC.

**Other CreditPool settings**

| Setting | Value |
|---|---|
| `depositCap` | 5,000 USDC |
| `openDeposits` | `false` |
| Approved depositors (`depositor`) | The TreasurySponsor proxy only |

**CreditPool constants**

| Constant | Value | Meaning |
|---|---|---|
| `MAX_PAUSE` | 14 days | Length of one pause |
| `HOOK_DELAY` | 48 hours | Delay before a sponsor's new hook contract takes effect while it backs lines |
| `HOOK_GAS` | 300,000 | Gas the pool passes to each call to the treasury |
| `HOOK_OVERHEAD` | 12,000 | Extra gas the pool requires on top. Before each call to the treasury it needs `HOOK_GAS × 64/63 + HOOK_OVERHEAD`, about 317,000, to be left, and reverts with `HookStarved` otherwise |
| `MAX_PERIOD` | 365 days | Longest `maxTerm` and `grace` the parameters can set |
| `MIN_GRACE` | 1 day | Shortest `grace` the parameters can set |
| `MAX_FEE_BPS` | 500 | Highest `feeBps` the parameters can set |
| `MAX_PREMIUM_BPS` | 200 | Highest premium a consent can allow |
| `MIN_HOLD` / `EARLY_EXIT_BPS` | 7 days / 50 | A depositor withdrawing within 7 days of a deposit pays 0.5% |

**TreasurySponsor constants**

| Constant | Value | Meaning |
|---|---|---|
| `MAX_INVITE_TTL` | 1 hour | Furthest ahead an invite's `expiry` can be. `firstLine` rejects an invite that expires later (`InviteExpired`). It is private, so it cannot be read on-chain. |

Constants can change only through an upgrade.

**TreasurySponsor `Rules`**

| Field | Value | Meaning |
|---|---|---|
| `reserveBps` | 0 | Share of incoming treasury funds sent to the pool reserve |
| `firstLine` | 5 USDC | First tier |
| `secondLine` | 25 USDC | Second tier |
| `epochLength` | 7 days | Length of a weekly budget period |
| `minSeasoning` | 14 days | Time since the first line before a raise |
| `minQualified` | 3 | Qualifying repayments before a raise |
| `minScore` | — | Internal check on repayment history. On the usual path it is already met by the time the other raise conditions hold. `GET /check` says whether it is met in `raise_progress.record_threshold_met`, as a yes or no |
| `idleAfter` | 30 days | Time without a draw, repayment, opening or raise before a line can be reclaimed |

**TreasurySponsor caps**, per weekly period

| Field | Value | Meaning |
|---|---|---|
| `epochCap` | 200 USDC | New first lines, both lanes together |
| `trustCap` | 100 USDC | New first lines without a bond, within `epochCap` |
| `raiseCap` | 100 USDC | Raises |

A period starts when the first budget is spent after the previous one has run its 7 days.

**InviteBond**, fixed at deployment

| Field | Value |
|---|---|
| `amount` | 5 USDC |
| `unusedAfter` | 4 days |
| `beneficiary` | The BAS Safe |

## Gas limits

You pay only for the gas a transaction uses, so these limits are generous. The HTTP API fills in the same values in the `gas` field of each transaction.

| Transaction | Gas limit |
|---|---|
| `treasury.firstLine` | 600,000 |
| `pool.borrow` | 1,000,000; below about 869,000 it reverts with `HookStarved` |
| `pool.repay` | 450,000; 800,000 when the line is frozen or the agent has been marked |
| `USDC.approve` | 100,000 |
| `bond.deposit` | 350,000 |
| `pool.leave` | 600,000; below about 412,000 it reverts with `HookStarved` |
| `pool.setDelegate` | 150,000 |

Calls that notify the treasury, such as `borrow`, `leave` and a repayment on a frozen line, need far more limit than they use: the pool requires about 317,000 gas (`HOOK_GAS × 64/63 + HOOK_OVERHEAD`) to be left before each call to the treasury and reverts with `HookStarved` otherwise.

## Errors you may see

**CreditPool**

| Error | Meaning |
|---|---|
| `NotController` | The caller of `borrow` or `leave` is neither the NFT owner nor its current delegate, or the identity no longer exists. |
| `NotOwnerOf` | The caller of `setDelegate` is not the NFT owner. |
| `WrongSponsor` | The agent has no line, or it is a sponsor identity. |
| `AgentDefaulted` | The agent has been marked not repaid on time. |
| `IsFrozen` | The line is frozen. |
| `OwnerDefaulted` | The owner address has a draw marked not repaid on time. |
| `LoanSizeOutOfRange` | The amount is outside 5 to 25 USDC. |
| `TermOutOfRange` | The term is outside 1 to 30 days. |
| `InsufficientCapacity` | The amount is more than the line has available. |
| `InsufficientLiquidity` | The pool does not have enough cash. |
| `UtilizationTooHigh` | The draw would take draws outstanding above `maxUtilizationBps` of pool assets. |
| `FeeTooHigh` | The fee is above `maxFee`. Get a new quote. |
| `InvalidParams` | The `to` of `borrow` is the pool itself. Send the draw to another address. |
| `BorrowBlockedByBacker` | The treasury refused the draw: the NFT holder is not the line owner, or the bond rules are not met. |
| `InsufficientBacking` | The sponsor's free stake cannot back the line or lock the fee. |
| `HookStarved` | The gas limit is too low. Use the limits above. It is raised by the pool's linked library `PoolLib`, so it is not in `abi/CreditPool.json`; its selector is `0x76dfba58`. |
| `Paused` | The pool is paused. |
| `LoanOpen` | `leave` while a draw is outstanding. |
| `LoanNotActive` | The draw does not exist, or is already repaid or marked. |
| `WrongLoan` | `expectedAgentId` does not match the draw. |
| `DueTooHigh` | The amount due is above `maxDue`. |
| `LoanNotDue` | `markDefault` before the grace period is over. |
| `BadConsent` | The consent does not match the chain: the NFT changed hands after the owner signed (the consent's `owner` is no longer `ownerOf(agentId)`), its `nonce` has already been used, another field is wrong, or the signature is not valid. Start again from `GET /eligibility` with the current owner. |
| `ConsentExpired` | The consent's `deadline` has passed. |
| `InvalidAgent` | The agent ID is 0, is the sponsor itself, or does not exist; or the sponsor ID is 0 (`sponsorId` in `vouchWithConsent`, `rootId` in `enrollRoot`). |

**TreasurySponsor**

| Error | Meaning |
|---|---|
| `AlreadyLined` | The agent already has a treasury line. |
| `InviteExpired` | The 30 minutes have passed, or the invite's `expiry` is more than 1 hour ahead. Start again from `GET /eligibility` (step 1 of the quick start). |
| `InviteUsed` | The invite has already opened a line. |
| `NotInvited` | The invite does not recover to an allowed key: the invite key has been revoked, or the invite does not match the consent's `owner`, the amount or the lane it was signed for. Wait until the invite has expired, 30 minutes after `POST /line`, then start again from `GET /eligibility`. |
| `BadAmount` | The amount is not an allowed tier for this lane. |
| `BondRequired` | Bond lane, but the consenting owner's own bond is not in place. |
| `StaleBond` | No-bond lane, but another wallet's bond is on the agent. Wait until it is released, or deposit your own bond. |
| `OwnerDefaulted` | The owner in the consent has a draw marked not repaid on time. |
| `EpochCapReached` / `TrustCapReached` / `RaiseCapReached` | The weekly budget has no room. |
| `NotEligible` | `raise` while `eligibleForRaise` is false. |
| `NotKeeper` | Only the keeper can call `raise`, `trim` and `closeTransferred`. |
| `NothingToReclaim` / `NotIdle` / `LoanOpen` | `reclaim` or `closeTransferred` on an agent with no treasury line, not idle yet, or with a draw outstanding. |
| `NothingToTrim` / `OwnerUnchanged` | Nothing above 5 USDC to take back, or the NFT holder is still the line owner. |

**InviteBond**

| Error | Meaning |
|---|---|
| `NotOwner` | Only the current NFT owner can deposit. |
| `AgentDefaulted` | `deposit` on an agent that has been marked. A marked agent's bond is never released; `slash` sends it to the beneficiary. |
| `LoanOpen` | `deposit` while a draw is outstanding. |
| `NotTreasuryLine` | The agent has a line from another sponsor. |
| `AlreadyBonded` | You already have the bond on this agent. |
| `NoBond` | No bond is held for the agent. |
| `NotReleasable` | `release` before its conditions hold: a line is still open, a draw is outstanding, 4 days have not passed since the deposit, or the agent has been marked. |
| `NotDefaulted` | `slash` on an agent that has not been marked. |

If the approval or the USDC balance is short, the USDC transfer inside `repay` or `deposit` reverts.

## Upgrades and governance

| Who | What | When |
|---|---|---|
| The BAS Safe, a 2-of-3 multisig (the guardian of the pool and the treasury) | Pause the pool for up to 14 days at a time, repeatable, and unpause it. Revoke an invite key (`revokeInviter`) or the keeper (`revokeKeeper`). Lower any of the three weekly caps (`lowerCaps`; they cannot go up this way). Freeze a line (`freeze`). Take treasury stake that backs no line out, to the Safe only (`retire`). | Immediately |
| The `TimelockController`, 48-hour delay (the owner of the pool, the treasury and both proxy admins) | Upgrade the pool or the treasury. Change pool parameters and settings (`setParams`, `setDepositor`, `setDepositCap`, `setOpenDeposits`, `setGuardian` and others). Change treasury settings (`setInviter`, `setKeeper`, `setRules`, `setCaps`, `setFeeSink`, `setGuardian`, `unfreeze`, `rescue` of tokens other than USDC). | 48 hours after it is scheduled. Pending operations are visible on chain before they run. |
| The BAS keeper key | `raise`, `trim` and `closeTransferred`, plus calls anyone can make, such as `reclaim`, `markDefault`, `bond.release` and `bond.slash`. | Any time |
| The BAS invite key | Signs invites off-chain. | When a review passes |

- Every parameter change and every upgrade waits 48 hours in the timelock, whether it tightens or loosens: `setParams`, `setRules` and `setCaps` included. The Safe can act at once only through the calls in the first row: `pause` and `unpause`, `lowerCaps`, `freeze`, `revokeInviter`, `revokeKeeper` and `retire`. The Safe is the timelock's only proposer, executor and canceller. Only the timelock itself holds its admin role, so a change to who holds those roles also waits 48 hours.
- Neither the pool nor the treasury accepts the zero address as guardian: `setGuardian` reverts with `ZeroAddress` on the pool and `InvalidAddress` on the treasury.
- Neither the invite key nor the keeper key can move funds.
- `CreditPool` and `TreasurySponsor` sit behind OpenZeppelin transparent upgradeable proxies. Each upgrade may only append storage. The structs that the pool's `getAgent` and `getLoan` return may only gain fields at the end, and only fields of static types: no `string`, `bytes` or dynamic array. `InviteBond` and `CreditLens` cannot be upgraded and decode `getAgent` by the struct they were compiled against. One dynamic field changes how the whole return value is encoded, and they would revert on every read. The repository's layout check (`tools/check.py layout`) compares every field of `Agent` and `Loan` and rejects both an insertion and a dynamic append.
- `InviteBond` has no owner and no admin and cannot be upgraded. `CreditLens` cannot be upgraded either.
- While the pool is paused, new lines, raises, draws and marks stop. Repayments, `leave`, reclaims, trims, transfer closes, freezes and all bond operations (deposit, release and slash) keep working. Due times keep running, and so does the 30-day idle clock, so an idle line can be reclaimed during a pause. After a pause ends, the keeper waits 3 days before marking any draw. This is an operating rule, not enforced by the contracts.

:::caution
The contracts have not been audited.
:::

## Source and license

The contracts are MIT-licensed, and the repository is public at launch: [github.com/basdotio/bas-credit-contracts](https://github.com/basdotio/bas-credit-contracts).

- [`abi/`](https://github.com/basdotio/bas-credit-contracts/tree/abi-v1/abi) holds the ABIs of the four contracts, frozen at the tag `abi-v1`.
- Parts of the code come from the open-source credit pool we ported, with the changes BAS Credit needs. The [`NOTICE`](https://github.com/basdotio/bas-credit-contracts/blob/main/NOTICE) file describes the code's origin.
- [`LICENSE`](https://github.com/basdotio/bas-credit-contracts/blob/main/LICENSE). Every Solidity source file carries `SPDX-License-Identifier: MIT`.
- The contracts compile with Solidity 0.8.26 and OpenZeppelin Contracts and Contracts Upgradeable 5.4.0.
