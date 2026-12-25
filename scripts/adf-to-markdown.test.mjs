import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adfToMarkdown } from './jira-ticket.mjs';

const doc = (...content) => ({ type: 'doc', version: 1, content });
const text = (t, marks) => ({ type: 'text', text: t, ...(marks && { marks }) });
const para = (...c) => ({ type: 'paragraph', content: c });

test('empty or missing document gives empty string', () => {
  assert.equal(adfToMarkdown(null), '');
  assert.equal(adfToMarkdown({ type: 'doc', content: [] }), '');
});

test('paragraph', () => {
  assert.equal(adfToMarkdown(doc(para(text('Hello')))), 'Hello');
});

test('two paragraphs are separated by a blank line', () => {
  assert.equal(adfToMarkdown(doc(para(text('A')), para(text('B')))), 'A\n\nB');
});

test('heading uses its level', () => {
  const d = doc({ type: 'heading', attrs: { level: 2 }, content: [text('Title')] });
  assert.equal(adfToMarkdown(d), '## Title');
});

test('bulletList', () => {
  const item = (t) => ({ type: 'listItem', content: [para(text(t))] });
  const d = doc({ type: 'bulletList', content: [item('one'), item('two')] });
  assert.equal(adfToMarkdown(d), '- one\n- two');
});

test('orderedList', () => {
  const item = (t) => ({ type: 'listItem', content: [para(text(t))] });
  const d = doc({ type: 'orderedList', content: [item('one'), item('two')] });
  assert.equal(adfToMarkdown(d), '1. one\n2. two');
});

test('nested list is indented', () => {
  const inner = { type: 'bulletList', content: [{ type: 'listItem', content: [para(text('child'))] }] };
  const d = doc({
    type: 'bulletList',
    content: [{ type: 'listItem', content: [para(text('parent')), inner] }],
  });
  assert.equal(adfToMarkdown(d), '- parent\n  - child');
});

test('list item keeps its paragraphs, code block and nested list apart', () => {
  const inner = { type: 'bulletList', content: [{ type: 'listItem', content: [para(text('child'))] }] };
  const code = { type: 'codeBlock', attrs: { language: 'sh' }, content: [text('a\n\nb')] };
  const d = doc({
    type: 'orderedList',
    content: [{ type: 'listItem', content: [para(text('One.')), para(text('Two.')), code, inner] }],
  });
  assert.equal(adfToMarkdown(d), '1. One.\n\n   Two.\n\n   ```sh\n   a\n\n   b\n   ```\n   - child');
});

test('codeBlock keeps language and content', () => {
  const d = doc({ type: 'codeBlock', attrs: { language: 'js' }, content: [text('const a = 1;')] });
  assert.equal(adfToMarkdown(d), '```js\nconst a = 1;\n```');
});

test('text marks: strong, em, code, link', () => {
  const d = doc(
    para(
      text('b', [{ type: 'strong' }]),
      text(' '),
      text('i', [{ type: 'em' }]),
      text(' '),
      text('c', [{ type: 'code' }]),
      text(' '),
      text('l', [{ type: 'link', attrs: { href: 'https://example.com' } }]),
    ),
  );
  assert.equal(adfToMarkdown(d), '**b** *i* `c` [l](https://example.com)');
});

test('hardBreak becomes a Markdown line break', () => {
  const d = doc(para(text('a'), { type: 'hardBreak' }, text('b')));
  assert.equal(adfToMarkdown(d), 'a  \nb');
});

test('mention uses its text, falling back to @id', () => {
  const d = doc(
    para(
      text('Hi '),
      { type: 'mention', attrs: { id: 'u1', text: '@Ann' } },
      text(' and '),
      { type: 'mention', attrs: { id: 'u2' } },
    ),
  );
  assert.equal(adfToMarkdown(d), 'Hi @Ann and @u2');
});

test('emoji uses its text, falling back to shortName', () => {
  const d = doc(
    para({ type: 'emoji', attrs: { shortName: ':smile:', text: '😄' } }, { type: 'emoji', attrs: { shortName: ':ok:' } }),
  );
  assert.equal(adfToMarkdown(d), '😄:ok:');
});

test('inlineCard becomes its url', () => {
  const d = doc(para(text('See '), { type: 'inlineCard', attrs: { url: 'https://example.com/x' } }));
  assert.equal(adfToMarkdown(d), 'See https://example.com/x');
});

test('media nodes become [attachment]', () => {
  const media = { type: 'media', attrs: { id: 'm', type: 'file' } };
  const d = doc(
    { type: 'mediaSingle', content: [media] },
    { type: 'mediaGroup', content: [media] },
    para(text('x'), { type: 'mediaInline', attrs: {} }),
  );
  assert.equal(adfToMarkdown(d), '[attachment]\n\n[attachment]\n\nx[attachment]');
});

test('panel keeps its paragraphs separated', () => {
  const d = doc(
    para(text('Hi')),
    { type: 'panel', attrs: { panelType: 'info' }, content: [para(text('A')), para(text('B'))] },
  );
  assert.equal(adfToMarkdown(d), 'Hi\n\nA\n\nB');
});

test('blockquote prefixes every line with > and keeps paragraph breaks', () => {
  const d = doc({ type: 'blockquote', content: [para(text('A')), para(text('B'))] });
  assert.equal(adfToMarkdown(d), '> A\n>\n> B');
});

test('table becomes a Markdown table with the first row as header and | escaped', () => {
  const row = (type, ...cells) => ({
    type: 'tableRow',
    content: cells.map((c) => ({ type, content: [para(text(c))] })),
  });
  const d = doc({
    type: 'table',
    content: [row('tableHeader', 'Name', 'Value'), row('tableCell', 'a|b', '1')],
  });
  assert.equal(adfToMarkdown(d), '| Name | Value |\n| --- | --- |\n| a\\|b | 1 |');
});

test('rule becomes ---', () => {
  assert.equal(adfToMarkdown(doc(para(text('A')), { type: 'rule' }, para(text('B')))), 'A\n\n---\n\nB');
});

test('unknown nodes: children as blocks, leaf as empty', () => {
  const d = doc(
    { type: 'expand', content: [para(text('A')), para(text('B'))] },
    { type: 'somethingNew' },
    para(text('C')),
  );
  assert.equal(adfToMarkdown(d), 'A\n\nB\n\n\n\nC');
});
