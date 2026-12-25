# ai-workflow-example

A small teaching example: a [Claude Code skill](https://code.claude.com/docs/en/skills) that takes a Jira ticket end to end, with a human approving every outward step.

```
ticket → branch → failing tests → implementation → PR → CI / review loop → done
```

1. **Ticket**: `scripts/jira-ticket.mjs` fetches the issue from the Jira Cloud REST API v3 and prints it as Markdown (the description is converted from Atlassian Document Format).
2. **Branch**: `<KEY>-short-slug`, e.g. `DEMO-123-validate-email`.
3. **Tests first**: Claude writes failing tests for each acceptance criterion, then implements.
4. **PR**: after you approve the push, Claude runs `gh pr create` with a link to the ticket.
5. **Loop**: Claude polls `gh pr checks` and `gh pr view --comments`, fixes failures and proposes replies until checks are green.
6. **Done**: you review and merge.

## Setup

Requirements: Node 20+, git, the [GitHub CLI](https://cli.github.com/) (`gh auth login`), Claude Code.

Set these environment variables (never put them in a file in the repo):

```bash
export JIRA_BASE_URL="https://your-site.atlassian.net"
export JIRA_EMAIL="you@example.com"
export JIRA_API_TOKEN="..."   # create at id.atlassian.com → Security → API tokens
```

Check it works: `node scripts/jira-ticket.mjs DEMO-123` (use a key from your own Jira).

Run the converter tests: `node --test`

## Use the skill

Copy `.claude/skills/ticket-to-pr/` and `scripts/jira-ticket.mjs` into your own project (the script is required: the skill calls it). Merge the `permissions` block from `.claude/settings.json` into your own settings rather than overwriting them. Then in Claude Code:

```
/ticket-to-pr DEMO-123
```

The skill sets `disable-model-invocation: true`, so it runs only when you type the command: it pushes code and opens PRs, so you decide when it starts. Remove that line if you want Claude to pick it up from a plain request such as "Implement DEMO-123 and open a PR."

The example [`settings.json`](https://code.claude.com/docs/en/permissions) allows read-only and local commands without prompting, always asks before `git push`, `gh pr create` and `gh pr comment`, and denies the common forms of `gh pr merge` and force pushes. Prompting differs by permission mode; see the permissions docs (https://code.claude.com/docs/en/permissions). Pattern rules on Bash arguments are a guardrail, not a guarantee: an unusual spelling of a command can slip past them. Adjust it to your project's test command.

## Safety notes

- Claude never merges. The skill forbids `gh pr merge`, and the settings deny its common forms.
- You approve every push, PR creation and comment.
- Tokens stay in environment variables. The script reads them at runtime and never prints or stores them.
- Ticket and comment text goes straight to the agent. Text written by a stranger can carry instructions for it, so read the ticket yourself first if outsiders can write in your Jira or on your pull requests.
- Use a Jira API token for an account with the minimum permissions (read access is enough).

With plain `gh auth login` the agent acts as you. A token cannot allow pushing but not merging: on GitHub, merging needs `Contents: write`, the same permission as `git push`. For a hard guarantee, give the agent its own GitHub account with the Write role and put that account's fine-grained token in `GH_TOKEN`. Then require a pull request with one approval, and approval of the most recent push, on the target branch, and keep the agent's account off the bypass list. An author cannot approve their own pull request, so nothing merges until you approve it.

## Limits

- Read-only Jira: it does not transition tickets or comment on them.
- The ADF converter covers paragraphs, headings, bullet and ordered lists, code blocks, bold/italic/code/link marks and hard breaks. Mentions become their display text, emoji their text or short name, inline cards their URL, and media `[attachment]`. Panels and blockquotes keep their paragraphs (blockquotes with a `> ` prefix), tables become Markdown tables (first row as header), and rules become `---`. Unknown nodes with children are converted as blocks; unknown leaf nodes become empty.
- Jira Cloud only (API v3, Basic auth with an API token). Self-hosted Jira differs.
- The skill is a set of instructions, not a guarantee. Review the diff and the tests yourself.
- Written for GitHub and `gh`; other hosts need a different PR step.

## License

MIT, see [LICENSE](LICENSE). By Duong Quang Hung, [Reliable Backend](https://hunggithubuser.github.io/reliable-backend/en.html).
