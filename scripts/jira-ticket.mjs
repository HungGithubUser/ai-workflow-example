#!/usr/bin/env node
// Fetch a Jira Cloud issue (REST API v3) and print it as Markdown.
// Usage: node scripts/jira-ticket.mjs DEMO-123
// Requires Node 20+. No dependencies.

import { pathToFileURL } from 'node:url';

function applyMarks(text, marks = []) {
  let out = text;
  for (const mark of marks) {
    switch (mark.type) {
      case 'code':
        out = `\`${out}\``;
        break;
      case 'strong':
        out = `**${out}**`;
        break;
      case 'em':
        out = `*${out}*`;
        break;
      case 'link':
        out = `[${out}](${mark.attrs?.href ?? ''})`;
        break;
      default:
        break;
    }
  }
  return out;
}

const INLINE_TYPES = new Set([
  'text', 'hardBreak', 'mention', 'emoji', 'inlineCard', 'mediaInline',
]);

function inline(nodes = []) {
  return nodes
    .map((n) => {
      switch (n.type) {
        case 'text':
          return applyMarks(n.text ?? '', n.marks);
        case 'hardBreak':
          return '  \n';
        case 'mention':
          return n.attrs?.text ?? (n.attrs?.id ? `@${n.attrs.id}` : '@');
        case 'emoji':
          return n.attrs?.text ?? n.attrs?.shortName ?? '';
        case 'inlineCard':
          return n.attrs?.url ?? '';
        case 'media':
        case 'mediaInline':
          return '[attachment]';
        default:
          return inline(n.content);
      }
    })
    .join('');
}

function blocks(nodes = []) {
  return nodes.map((n) => block(n)).join('\n\n');
}

function cell(node) {
  return blocks(node.content).replace(/\s*\n+\s*/g, ' ').replace(/\|/g, '\\|').trim();
}

function table(node) {
  const rows = (node.content ?? []).map((row) => (row.content ?? []).map(cell));
  if (!rows.length) return '';
  const width = Math.max(1, ...rows.map((r) => r.length));
  const line = (r) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`;
  const sep = `| ${Array.from({ length: width }, () => '---').join(' | ')} |`;
  return [line(rows[0]), sep, ...rows.slice(1).map(line)].join('\n');
}

function list(node, ordered, indent) {
  const pad = '  '.repeat(indent);
  return (node.content ?? [])
    .map((item, i) => {
      const marker = ordered ? `${(node.attrs?.order ?? 1) + i}.` : '-';
      const parts = (item.content ?? []).map((child) => {
        if (child.type === 'bulletList') return '\n' + list(child, false, indent + 1);
        if (child.type === 'orderedList') return '\n' + list(child, true, indent + 1);
        return block(child, indent + 1).trim();
      });
      return `${pad}${marker} ${parts.join('')}`;
    })
    .join('\n');
}

function block(node, indent = 0) {
  switch (node.type) {
    case 'paragraph':
      return inline(node.content);
    case 'heading':
      return `${'#'.repeat(node.attrs?.level ?? 1)} ${inline(node.content)}`;
    case 'bulletList':
      return list(node, false, indent);
    case 'orderedList':
      return list(node, true, indent);
    case 'codeBlock':
      return '```' + (node.attrs?.language ?? '') + '\n' + inline(node.content) + '\n```';
    case 'panel':
      return blocks(node.content);
    case 'blockquote':
      return blocks(node.content)
        .split('\n')
        .map((l) => (l ? `> ${l}` : '>'))
        .join('\n');
    case 'table':
      return table(node);
    case 'rule':
      return '---';
    case 'media':
    case 'mediaSingle':
    case 'mediaGroup':
      return '[attachment]';
    default:
      if (!Array.isArray(node.content)) return INLINE_TYPES.has(node.type) ? inline([node]) : '';
      if (node.content.some((c) => INLINE_TYPES.has(c.type))) return inline(node.content);
      return blocks(node.content);
  }
}

/** Convert an Atlassian Document Format document to Markdown. */
export function adfToMarkdown(doc) {
  if (!doc || !Array.isArray(doc.content)) return '';
  return blocks(doc.content);
}

export function formatIssue(key, issue) {
  const f = issue.fields ?? {};
  const lines = [
    `# ${key}: ${f.summary ?? ''}`,
    '',
    `- Type: ${f.issuetype?.name ?? 'unknown'}`,
    `- Status: ${f.status?.name ?? 'unknown'}`,
    `- Priority: ${f.priority?.name ?? 'none'}`,
    `- Labels: ${(f.labels ?? []).join(', ') || 'none'}`,
    '',
    '## Description',
    '',
    adfToMarkdown(f.description) || '_No description._',
    '',
  ];
  return lines.join('\n');
}

async function main() {
  const key = process.argv[2];
  if (!key || !/^[A-Z][A-Z0-9_]+-\d+$/.test(key)) {
    console.error('Usage: node scripts/jira-ticket.mjs <KEY>   (for example DEMO-123)');
    process.exit(2);
  }
  const { JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
  const missing = ['JIRA_BASE_URL', 'JIRA_EMAIL', 'JIRA_API_TOKEN'].filter((n) => !process.env[n]);
  if (missing.length) {
    console.error(`Missing environment variable(s): ${missing.join(', ')}`);
    process.exit(2);
  }
  const base = JIRA_BASE_URL.replace(/\/+$/, '');
  const url = `${base}/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary,description,status,issuetype,priority,labels`;
  const auth = Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');
  const res = await fetch(url, {
    headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
  });
  if (res.status !== 200) {
    const body = (await res.text()).slice(0, 300);
    console.error(`Jira returned HTTP ${res.status} for ${key}. ${body}`);
    process.exit(1);
  }
  console.log(formatIssue(key, await res.json()));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`Request failed: ${err.message}`);
    process.exit(1);
  });
}
