# zizd pull requests and zeehub: plan

Status: plan, nothing built. Owner: David. Single user for now.
Supersedes `forge-plan.md` and the first `zeehub-plan.md` (both deleted).

## Implementation status (2026-11-22)

Built and tested, all committed locally and **nothing pushed, deployed or opened as a pull request**:

| Piece | Where | State |
|---|---|---|
| zizd-core (Rust, records, strict Ed25519, WebAuthn, replay verifier, policy, gates, reading time) | zizd `core/`, `core-wasm/`; vendored in zazzle `src/macos/zizd-core` | 51 tests; compiled to a 388 KB WebAssembly module in the Worker |
| Pull request ingest, `list_pull_requests`, `get_pull_request` (MCP and REST) | zizd | 35 Worker tests, including a pull request written by zazzle replayed in the WebAssembly |
| UI facade (`/ui/v1`: queue, board, pull request, passkey approval challenge and submit), pending records, reading calibration | zizd | tested with a real P-256 passkey |
| `flow` state in `.zazzle/zizd/flow`, `flow.json` in `.zazzle/zizd/`, `flow identity`, delivery `zeehub` (pull request file, merge request, `review --publish`) | zazzle daemon | 46 flow tests |
| `zazzle-pr`: signing, history replay, the merger, deploy-time check | zazzle | 24 tests on real git remotes |
| `zazzle builder merge` (merger, checks from the target branch in a container), `zazzle builder scribe`, deploy refuses unverified commits | zazzle-builder | 86 tests |
| zeehub: Queue, pull request with passkey approval, Board, Connect | zeehub | 14 tests, seen in a browser against a mock |

Not built, or not as planned:

- **Nothing is deployed.** zizd migrations 0003 and 0004 are not applied to production, and `ZEEHUB_ORIGIN` is not set anywhere.
- **GitHub push restrictions and the home git endpoint** are a precondition you settle (section 6); nothing enforces that only the merger writes the target branch.
- **Merge claims** in the orchestrator (`claims/merge/…`) are not written: two mergers would race, and only one push can win because the push is never forced.
- **The reading-time calibration factor** is stored and tuned by approvals but not yet fed back into the estimate at delivery; every estimate uses a factor of 1000.
- **`flow ci` and waiting for the merger** are not built for zeehub delivery; `get_pull_request` says what is missing.
- **zeehub signs in with a user API key**, not icelander.net single sign-on; registering a passkey from the page, and "Ask", are not built.
- **zizd is still a TypeScript Worker** that calls the core for signatures, pull request replay, policy and approvals; ingest validation for builds and claims and the rest of the REST code were not ported.
- **Only the `merge` style** is supported (squash and rebase would lose the replayable history).
- zazzle's 95% coverage gate was not measured.

## 1. Premise

**Human-assisted, AI-driven development.** Agents write, review and merge. The human is a scarce, authoritative approver whose attention the system protects. Agents are untrusted by default.

Two products, split cleanly:

- **zizd holds all the logic.** It defines pull requests, verifies them, runs merges and deploys, and exposes everything over MCP and OpenAPI.
- **zeehub is only a UI.** A TypeScript app over zizd's UI-facade API. It holds no rules and no state of its own.

GitHub stays what zizd already treats it as: free private storage with its own pull requests, issues and Actions unused. **Git is the write path for everything that matters.**

## 2. Who does what

| Piece | Role |
|---|---|
| **zazzle** | Runs on machines. `zazzle flow` authors and delivers; `zazzle flow review` reviews; `zazzle builder` builds, deploys and (new) **merges**. Holds signing keys. |
| **zizd** | The Worker (D1, Durable Objects) plus Rust core. Verifies records, evaluates policy, indexes, serves MCP, the agent OpenAPI and the **UI-facade OpenAPI**. |
| **zeehub** | Static TypeScript UI: Board, Queue, pull-request page, passkey approval. Sign-in through icelander.net accounts; zizd checks the session itself. |
| **Code repo** | Holds the pull requests and the policy, in `.zazzle/zizd/`. |
| **Orchestrator repo** | Unchanged: pipelines, builders, claims, builds, deployments. |

## 3. Paths and the zazzle convention

Everything zazzle owns is under `.zazzle/zizd/` in the repository it concerns.

```text
.zazzle/zizd/                          (in the CODE repo)
  policy.json                          merge rules, required reviews, gates; READ FROM THE TARGET BRANCH
  contributors.json                    who may act and in which role: people, agents, builders, reviewers, mergers; public keys; READ FROM THE TARGET BRANCH
  pull_requests/PR-ID/
    pull_request.json                  id, title, description, base, author, state, content_tree, reading estimate
    reviews/VIEWPOINT--REVIEWER.json   signed review: viewpoint, model, verdict, findings, content_tree
    comments/ULID.json                 signed comment
    approvals/PERSON.json              human approval (passkey assertion), content_tree
    receipts/ULID.json                 the author's own verify and tidy receipt, published, signed, NOT trusted
  flow.json                            checks, effects, agents (moved here from .zazzle/flow.json)
  flow/                                LOCAL ONLY, git-ignored: verify receipts, logs, drafts, review ledgers
```

- **`.git/zazzle` moves to `.zazzle/zizd/flow/`.** zazzle adds that folder to `.gitignore`, because receipts and ledgers are keyed to a tree on one machine and must not be committed.
- **`zazzle review` becomes `zazzle flow review`.**
- **Records are create-only,** one small file each, ULID-named so concurrent writers never collide.

## 4. A pull request is a set of files on a branch

A branch is a pull request when **its tip commit touches `.zazzle/zizd/pull_requests/PR-ID/`**. Consequences:

- `zazzle flow deliver` ends every delivery with a commit that writes `pull_request.json`. Pushing code after that, with no PR-file commit, leaves a branch that is not currently a pull request: the author must re-assert it. That forces a fresh reading estimate and content hash for every code change.
- **State changes are commits.** `open` becomes `merge-requested` by a commit that alters `pull_request.json`, signed by the author's key. That commit **is** `change.merge`: `zazzle flow merge` writes it. `withdrawn` works the same way.
- **`content_tree`** is the hash of the branch tree **excluding `.zazzle/zizd/pull_requests/`**. Reviews, comments and approvals bind to it, so adding a review (a commit) does not invalidate earlier ones, while any code change does. Both the author and the verifier compute it.

### Reviews are part of the process; trust is policy

`zazzle flow review` launches several agents of different models and viewpoints, and each result becomes a signed file under `reviews/`. A review is an authentic part of the pull request. **Whether it counts is the target branch's policy,** for example:

```json
"reviews": [
  { "viewpoint": "security", "min": 1, "role": "reviewer", "exclude_author_family": true },
  { "viewpoint": "tests",    "min": 1, "role": "reviewer" }
]
```

A reviewer's model family comes from its record in `contributors.json`, never from what the review file claims about itself. The reviewing agent that runs against zizd gets no extra status: it is a reviewer like any other.

## 5. Verification

zizd (in the Rust core, so builders run the identical code natively) verifies a pull request by **replaying the branch history of `.zazzle/zizd/pull_requests/PR-ID/`**:

1. Every record parses and is signed by a key the policy trusts for that role.
2. Records are create-only: nothing deleted or edited except `pull_request.json` state transitions, and each transition is signed by someone allowed to make it.
3. `content_tree` in every record equals the recomputed hash.
4. The branch is fast-forward only: every head zizd ever saw is an ancestor of the current head (zizd records heads as it sees them).
5. The policy is read from the **target branch, never from the pull-request branch**. Otherwise the branch could lower its own requirements.
6. **A pull request touches only its own folder** under `pull_requests/`. Since merged folders sit in `main`, a PR that edited or deleted an earlier PR's records would rewrite history; the verifier rejects it. This rule is hardcoded, not policy.
7. Reading estimate within budget, size and single-concern gates, polish and tests (§7).

**Keeping `main` small:** records are tiny JSON files, comments have a size cap in policy, and pull-request IDs are unique ULIDs. If growth ever matters, old folders can move to an archive ref and a tombstone file in `main` keeps their final hash. That is deferred, not needed at the start.

**Verification happens at merge time by replay, so no server-side hook is needed for correctness.** GitHub.com has no custom server-side hooks. zizd also verifies on push or webhook, only to give early feedback as a commit status.

## 6. Merging: zizd merges, nobody else

**GitHub must allow only zizd's account to write the target branches** (main, staging, production). This is what makes the rest enforceable. *To verify:* whether your GitHub plan offers push restrictions on private repositories. If not, put the home git endpoint in front (a pre-receive hook rejects any push to a target branch that does not come from zizd) and make it the only remote agents know.

The **merger** is a role of a `zazzle builder` machine, like deployer, and it has a record in **`.zazzle/zizd/contributors.json`**: its id, role `merger`, its Ed25519 public key (it signs claims and results with it) and the target branches it may merge into. The record is read from the target branch, so adding or changing a merger is a policy change (§8).

Two credentials sit **in the merger's zazzle vault, on its local machine**:

- the **GitHub credential** of the zizd account, which is the only identity allowed to write the target branches;
- an **API key from the icelander.net auth system**, with which it authenticates to zizd.

The zizd Worker holds no git credential. zizd's old rule "never keep a token" is relaxed to match what it was for: **a secret in a zazzle vault on a person's or machine's own computer is fine.** What stays forbidden is storing secrets in zizd's database or Worker, in logs, or in git.

Procedure on a `merge-requested` pull request:

1. **Claim** `(repo, PR-ID, content_tree)` in the **orchestrator repo**, at `claims/merge/OWNER/REPO/PR-ID/CONTENT_TREE.json`. First claim wins, exactly as build claims do today.
2. **Verify** by replay (§5), against policy from the target branch.
3. **Bring the base up to date.** If the target moved:
   - clean three-way merge and the repo allows `merge.auto: "simple"` → zizd merges it itself;
   - otherwise → the pull request is marked `needs-update`; **the author resolves conflicts first** (`zazzle flow update`) and makes a new merge request.
4. **Build and test the merge result,** as policy requires, in a container on the builder: `require.build`, `require.tests`, `require.integration` (zizd's existing integrated-test container kind). Phases and logs upload as signed events, as builds do today.
5. **Push the merge** to the target branch as the zizd account, non-force. If the target moved again, repeat from 3.
6. **Land the record.** The merge result **includes the whole `pull_requests/PR-ID/` folder**, with `pull_request.json` set to `merged` as part of the merge itself. A file cannot contain the hash of the commit that holds it, so the merge commit's message carries a `Zizd-PR: PR-ID` trailer and the merge commit hash is recorded in D1 and the orchestrator build record. Reading the merge hash from git needs no extra file.

Because the folder lands in `main`, **the trail is permanent and self-contained**: anyone with the code repo (a deployer, an auditor, a new machine) can verify any past merge by replay, with no zizd and no orchestrator.

Policy for merge style (`merge`, `squash`, `rebase`) is in `policy.json`. Deployments then follow the existing pipeline and `halt` mechanics.

```json
"merge": { "auto": "simple", "style": "squash",
           "require": { "build": true, "tests": true, "integration": true } }
```

## 7. Gates and the reading budget (all in zizd's Rust core)

- **Polish:** `zazzle flow verify` and a tidy check pass on the content tree. The author's receipt is **published** with the pull request (`receipts/`, signed by the author, bound to `content_tree`) so reviewers and the Queue can see what the author claims, and so a missing receipt rejects early. It is **never trusted**: the authoritative result is a builder running the same checks in a container, whose phases and logs upload as signed events like any build. When the two disagree, the builder wins, and the disagreement is shown, since an author that reports green on a red tree is worth knowing about.
- **Reading-time budget:** each change within a stack must be under **3 minutes** of human reading (configurable per human). Hunks are classified `decide`, `skim`, `mechanical` or `generated`; estimated minutes come from the first two, times a per-human calibration factor. Authors get the same estimator natively through `change preflight`, so a split is suggested before they push. Every approval offers *too long / right / could be longer* to tune the factor. Over budget means rejection with a suggested split.
- **Single concern** and **size** gates, set in `policy.json`.

## 8. Human approval and environments

There are **no per-path risk tiers**. Trust attaches to the **target branch's policy**; pipeline environments are already branches, so a promotion is a pull request into an environment branch.

| Target | Policy typically requires |
|---|---|
| feature, development | Reviews per §4, build and tests. **Agents decide.** |
| staging, production, on-prem | The above plus more **viewpoints** (security, verbosity, branch coverage, migration safety, rollback), integration tests, and a **human passkey approval** |

More viewpoints is the way to add scrutiny; more reviewers per viewpoint is an option, not a default.

**Starter viewpoints** (policy sets them; `zazzle flow review` already picks viewpoints by level and signals):

| Target level | Viewpoints, one review each |
|---|---|
| feature, development | correctness |
| staging | correctness, security, tests (including branch coverage) |
| production, on-prem | the above plus maintainability (including verbosity), compatibility, and rollback and migration safety |

**Per-sitting cap:** 15 minutes of reading per human sitting, on top of the 3-minute limit per change. A promotion bundle that exceeds it is sent back with a request to promote more often.

**The passkey path:** on a phone, zeehub shows a card and the human approves with Face ID. The WebAuthn assertion is posted to zizd, which verifies it and has a zizd-account writer commit it to the branch as `approvals/PERSON.json`. The record binds to `content_tree`. The digest the passkey signs is computed by the same Rust code (a small browser build), so the browser and verifier cannot disagree.

**Changing the policy is itself governed by policy.** `policy.json` has a section for pull requests that edit `.zazzle/zizd/policy.json` or `.zazzle/zizd/contributors.json`, with the same vocabulary as any other rule (reviews, approvals, build, tests). The starter template requires a human approval there, but that is your choice, and you can relax it. This is safe because of the earlier rule that policy is read from the **target branch**: a pull request that edits the policy is judged by the policy as it stands before the edit, so it cannot lower its own bar. The edit takes effect only after it merges.

```json
"policy_changes": { "require": { "approvals": ["human"], "reviews": [{ "viewpoint": "security", "min": 1 }] } }
```

What stays hardcoded is only what the system cannot work without: policy is read from the target branch, a pull request touches only its own folder, and the **first `contributors.json` and policy are bootstrapped by you, locally**, since nothing can approve them before they exist.

**Deploy-time check:** before a deploy container starts, the builder verifies the merged commit's pull request by replay, from the code repo alone. A compromised UI or Cloudflare layer cannot cause a deploy to your houses.

## 9. zazzle changes

1. **Move local state** from `.git/zazzle` to `.zazzle/zizd/flow/` and ignore it. Move `.zazzle/flow.json` to `.zazzle/zizd/flow.json`, reading the old path as a fallback for a while. Rename `zazzle review` to `zazzle flow review`.
2. **`flow deliver`** keeps today's commit and push, and replaces "open a GitHub pull request" with "write and commit `pull_request.json`". It stays idempotent: a PR file already committed with the same content is reused.
3. **`flow merge`** writes the signed merge-request commit and returns zizd's verdict (`ci`-style wait on the merger's result), never merging itself.
4. **`flow review`** emits signed review files; `--read-only` remains.
5. **`flow update`** (exists) resolves base conflicts before a merge request.
6. **Builder gets the merger role** (claim, verify, merge, build on result) and the deploy-time ledger check.
7. **Contributor identity:** a keypair in the vault, registered with `zazzle agent register` (and `builder register` for builders and mergers), parallel to each other. Registration prepares a record for `contributors.json`; adding it is a pull request like any other policy change.
8. **GitHub target:** deliver and merge keep a `GithubPr` mode for repositories that opt out, behind a small trait.

## 10. Language and WASM

Logic is Rust; the UI is TypeScript. One crate, **`zizd-core`**: record types, canonical encoding and digest, signature checks (Ed25519 and WebAuthn ES256), replay verification, policy evaluation, gates, the reading-time estimator, the operation registry. No I/O. Built three ways:

- **native**, a dependency of zazzle (builders, flow), so the wire contract is implemented once instead of in both TypeScript and Rust;
- **wasm32 inside the zizd Worker**, a thin shell owning D1, Durable Objects and routing, with the core a pure function over bytes and JSON. zizd is TypeScript today, so replace its modules (`crypto.ts`, validation, `operations.ts`) one at a time;
- **wasm32 in the browser**, small, exposing only the record digest.

The UI-facade OpenAPI is served by zizd and shaped per screen (for example one call returns the whole Queue). zeehub's types are generated from it; the facade's schemas come from the Rust core. MCP tools and the agent OpenAPI come from the same operation registry that zizd already uses.

Risks to check first: whether the Rust MCP SDK builds to wasm32 (zizd already has a small hand-written adapter); the Worker script-size limit (believed about 3 MB compressed free, 10 MB paid; verify); `workers-rs` and Durable Objects maturity.

## 11. Tools agents see (zizd MCP and OpenAPI)

Writes are git commits through `zazzle flow`; tools are mostly reads, plus verification. Existing: `list_repos`, `get_repo`, `list_builds`, `get_build`, `list_deployments`. New:

`list_pull_requests`, `get_pull_request` (state, verdict, reasons, `next_actions`), `get_pull_request_diff` (by hunk), `preflight_pull_request` (all gates, dry run), `verify_pull_request`, `get_policy`, `events_wait` (long-poll; MCP push is unreliable across clients), `agent_inbox` (reviews requested, feedback). Human-only, via the UI facade: `queue`, `approve`, `reject`, `ask`. Responses are compact, paginated, and tell the agent what to do next.

## 12. zeehub (UI)

Three screens, phone-first: **Queue** (a card per pull request: intent, the one to five hunks needing a decision, CI, reviews, Approve / Reject with reason / Ask), **Board** (repos, branches, builders, builds, deployments, stale or orphan branches: zizd's existing timeline, moved), **Pull request** (thread, reviews, full diff). Notifications through ntfy or Pushover, rate-limited to an attention budget. What moves from zizd: `pages.ts`, the install page and the settings and key pages; zizd keeps ingest, store, crypto, operations and MCP.

## 13. Phasing

1. **`zizd-core`:** extract the contract, build native and wasm, port the builder to use it. zizd keeps working through the WASM shell.
2. **zazzle prep:** move `flow` state to `.zazzle/zizd/flow/`, rename to `flow review`, extract the delivery trait. No behaviour change.
3. **Pull-request format and verifier:** `pull_request.json`, reviews, comments, signing, replay verifier, `flow deliver` writing the PR commit, early status, `get_pull_request`.
4. **Merger role:** claim, verify, auto-simple merge, build and tests on the result, push as zizd, GitHub restriction, `flow merge` as the merge-request commit.
5. **zeehub:** UI split, facade spec, passkey approval, Queue and Board.
6. **Promotions and learning:** viewpoints, integration gates, reading-estimate calibration, rejection reasons fed back.

Deferred: multiple users, leases between agents, stronger sandboxing.

## 14. Decided, and what is still open

Decided:

- Pull-request folders land in `main` (§5, §6).
- `flow.json` moves to `.zazzle/zizd/flow.json` (§3, §9).
- Merge claims live in the orchestrator repo (§6).
- Default viewpoints and the 15-minute per-sitting cap (§8).
- The author's verify receipt is published but never trusted (§7).
- Whether your GitHub plan allows push restrictions on private repositories is **out of scope for this plan**. It is stated as a precondition in §6; you settle it.

Settled in the last round:

- The merger has a record in `.zazzle/zizd/contributors.json` and holds its GitHub credential and its icelander.net API key in its own zazzle vault (§6).
- zizd's "never keep a token" rule is relaxed to "never in zizd's database, Worker, logs or git"; a vault on the owner's own machine is fine.

Open: nothing that blocks phase 1. The questions to revisit are the spelling of `contributors.json`, and whether merger records need to name the branches they may merge (§6 says yes).
