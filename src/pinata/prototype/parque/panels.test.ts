import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// One backdrop-filter over the always-changing canvas makes Chrome stop handing the canvas to CoreAnimation (the
// CALayer fallback is all-or-nothing) and composite the whole frame itself, so no panel may have one.
const root = fileURLToPath(new URL('..', import.meta.url))

/** every file:line under the prototype whose text matches `re` */
function find(pattern: string, re: RegExp): string[] {
  const hits: string[] = []
  for (const file of globSync(pattern, { cwd: root }).sort()) {
    readFileSync(root + file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (re.test(line)) hits.push(`${file}:${i + 1}`)
      })
  }
  return hits
}

test('no prototype stylesheet blurs what is behind it', () => {
  const hits = find('**/*.css', /backdrop-filter/i)
  assert.deepEqual(hits, [], `backdrop-filter in:\n${hits.join('\n')}`)
})

test('no prototype component sets a backdrop filter inline', () => {
  const hits = find('**/*.tsx', /backdrop-?filter/i)
  assert.deepEqual(hits, [], `backdropFilter in:\n${hits.join('\n')}`)
})
