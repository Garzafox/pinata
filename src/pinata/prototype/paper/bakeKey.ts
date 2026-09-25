// PROTOTYPE — where a pre-baked model lives in a build: shared by the page (./bake.ts) and the build step
// (scripts/pinata/bake-static.mjs), which must agree to the byte. No imports, so Node loads it as is.

/**
 * The file for model `name` built with `argsJson` (its arguments exactly as the page sends them, JSON.stringify(args)),
 * relative to the site root: `pinata/<name>-<hash>.json`. The hash is cyrb53, a quick 53-bit string hash that comes
 * out the same in Node and in the browser (crypto.subtle is async and missing outside secure contexts).
 */
export function bakedFile(name: string, argsJson: string): string {
  const s = `${name}:${argsJson}`
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  const hash = (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
  return `pinata/${name}-${hash}.json`
}
