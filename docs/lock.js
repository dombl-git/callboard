// Opens the vault. The listings and the actor's profile are stored only as AES-256-GCM
// ciphertext; the key is derived from the passphrase in this browser and never leaves it.

const enc = new TextEncoder(), dec = new TextDecoder();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export const normalise = (p) => p.normalize('NFKC').trim().toLowerCase().replace(/[\s-]+/g, ' ');

export async function deriveKey(passphrase, vault) {
  const base = await crypto.subtle.importKey('raw', enc.encode(normalise(passphrase)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(vault.salt), iterations: vault.iterations },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
  );
}

export async function openVault(vault, key) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(vault.iv) }, key, bytes(vault.data));
  const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(dec.decode(await new Response(stream).arrayBuffer()));
}

// "Stay unlocked" keeps the non-extractable key object, never the passphrase.
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open('callboard', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('keys');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const tx = async (mode, fn) => {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction('keys', mode), q = fn(t.objectStore('keys'));
    t.oncomplete = () => { d.close(); ok(q.result); };
    t.onerror = () => { d.close(); no(t.error); };
  });
};
export const remember = (key, salt) => tx('readwrite', (s) => s.put({ key, salt }, 'site')).catch(() => {});
export const recall = () => tx('readonly', (s) => s.get('site')).catch(() => null);
export const forget = () => tx('readwrite', (s) => s.delete('site')).catch(() => {});
