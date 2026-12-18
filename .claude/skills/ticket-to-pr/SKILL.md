---
name: ticket-to-pr
description: Take a Jira ticket (for example DEMO-123) from reading to a green pull request. Use when the user gives a ticket key and asks to implement it, open a PR, or follow CI and review comments.
argument-hint: [JIRA-KEY]
disable-model-invocation: true
---

# Ticket to PR

Input: a Jira issue key such as `DEMO-123`. If the user did not give one, ask.

## Rules

- Never run `gh pr merge`. Merging is the human's job.
- Ask the human and wait for a yes before: `git push`, `gh pr create`, `gh pr comment`, replying to review threads, or anything irreversible (force push, deleting branches, rewriting history).
- Never write tokens or credentials to a file or print them. Jira credentials live in environment variables only.

## Steps

1. **Read the ticket.** Run `node scripts/jira-ticket.mjs <KEY>`. If it reports missing env vars or a non-200 response, stop and tell the human what to fix.
2. **Restate the acceptance criteria.** Write them as a short numbered list in your own words. Flag anything ambiguous and ask before guessing.
3. **Create a branch** named `<KEY>-short-slug` (lowercase slug, 2–5 words), for example `DEMO-123-validate-email`. Use `git switch -c`.
4. **Write failing tests first.** One test per acceptance criterion at least. Run the test command and confirm the new tests fail for the right reason. Show the human the failure.
5. **Implement** the smallest change that makes the tests pass. Do not refactor unrelated code.
6. **Run the full test suite.** Fix until green.
7. **Commit** with a message that starts with the key: `DEMO-123: validate email on signup`.
8. **Ask the human to approve the push**, then push and open the PR with `gh pr create`. The title starts with the key; the body links the ticket (`$JIRA_BASE_URL/browse/<KEY>`) and lists the acceptance criteria and how each is covered.
9. **Follow CI and review.** Wait on CI with `gh pr checks --watch --fail-fast`. Without `--watch`, `gh pr checks` exits 8 while checks are pending and 1 on failure or when it reports "no checks reported". If CI outlasts the shell tool's timeout, run the watch in the background or re-run it. Read review feedback with `gh pr view --comments` (conversation and review summaries) plus `gh api repos/{owner}/{repo}/pulls/<n>/comments` (inline comments) and `gh api repos/{owner}/{repo}/pulls/<n>/reviews`.
   - Failing check: read its log, fix locally, run tests, commit, then ask before pushing.
   - Review comment: propose the code change and a draft reply to the human; post a reply only after approval.
   - Repeat until all checks pass and every review comment has been addressed (answered in code or with a reply the human approved); the REST endpoints don't report whether a thread is resolved, so the human checks threads before merging. If stuck after three attempts on the same failure, stop and report.
10. **Finish.** Summarise what changed and the PR link, and tell the human it is ready for them to merge.
