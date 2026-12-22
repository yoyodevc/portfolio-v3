import { useId, useRef, useState } from 'react';


// A browser-only walk through of the vault's envelope encryption.
// Everything runs locally with the Web Crypto API. Nothing is sent anywhere.

const ITERATIONS = 600_000; // PBKDF2-SHA256, OWASP's current minimum
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
type Bytes = Uint8Array<ArrayBuffer>;
const rand = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n));

async function deriveWrappingKey(password: string, salt: Bytes) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

type Envelope = {
  version: 1;
  kdf: { name: 'PBKDF2-SHA256'; iterations: number; salt: string };
  wrappedVaultKey: { alg: 'AES-GCM'; iv: string; data: string };
  record: { alg: 'AES-GCM'; iv: string; ciphertext: string };
};

type Steps = {
  salt?: string;
  derivedMs?: number;
  vaultKey?: string;
  noteIv?: string;
  ciphertext?: string;
  wrapIv?: string;
  wrapped?: string;
  envelope?: Envelope;
};

// Raw bytes kept in memory so the decrypt buttons can reuse them.
type Secrets = { salt: Bytes; wrapIv: Bytes; wrapped: ArrayBuffer; noteIv: Bytes; ciphertext: ArrayBuffer };

export default function VaultDemo() {
  const id = useId();
  const [password, setPassword] = useState('sample master password');
  const [note, setNote] = useState('Sample note: the office Wi-Fi password is not this one.');
  const [wrong, setWrong] = useState('sample master pasword');
  const [steps, setSteps] = useState<Steps>({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const secrets = useRef<Secrets | null>(null);
  const supported = typeof window === 'undefined' || !!window.crypto?.subtle;

  async function run() {
    setBusy(true);
    setResult(null);
    setSteps({});
    setStatus('Working. Deriving the key takes a moment on purpose.');
    try {
      // 1. Random salt
      const salt = rand(16);
      setSteps((s) => ({ ...s, salt: b64(salt) }));

      // 2. Derive the wrapping key from the master password
      const t0 = performance.now();
      const wrappingKey = await deriveWrappingKey(password, salt);
      const derivedMs = Math.round(performance.now() - t0);
      setSteps((s) => ({ ...s, derivedMs }));

      // 3. Random vault key
      const vaultKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
      const rawVault = await crypto.subtle.exportKey('raw', vaultKey);
      setSteps((s) => ({ ...s, vaultKey: b64(rawVault) }));

      // 4. Encrypt the note with the vault key
      const noteIv = rand(12);
      const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: noteIv }, vaultKey, enc.encode(note));
      setSteps((s) => ({ ...s, noteIv: b64(noteIv), ciphertext: b64(ciphertext) }));

      // 5. Wrap (encrypt) the vault key with the wrapping key
      const wrapIv = rand(12);
      const wrapped = await crypto.subtle.wrapKey('raw', vaultKey, wrappingKey, { name: 'AES-GCM', iv: wrapIv });
      setSteps((s) => ({ ...s, wrapIv: b64(wrapIv), wrapped: b64(wrapped) }));

      // 6. The envelope that gets stored or synced
      const envelope: Envelope = {
        version: 1,
        kdf: { name: 'PBKDF2-SHA256', iterations: ITERATIONS, salt: b64(salt) },
        wrappedVaultKey: { alg: 'AES-GCM', iv: b64(wrapIv), data: b64(wrapped) },
        record: { alg: 'AES-GCM', iv: b64(noteIv), ciphertext: b64(ciphertext) },
      };
      setSteps((s) => ({ ...s, envelope }));
      secrets.current = { salt, wrapIv, wrapped, noteIv, ciphertext };
      setStatus('Done. The envelope below is everything that would be stored.');
    } catch (e) {
      setStatus(`Something went wrong: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function tryUnlock(pw: string) {
    const s = secrets.current;
    if (!s) return;
    setBusy(true);
    setResult(null);
    setStatus('Deriving a key from that password and trying to unwrap the vault key.');
    try {
      const wrappingKey = await deriveWrappingKey(pw, s.salt);
      const vaultKey = await crypto.subtle.unwrapKey(
        'raw', s.wrapped, wrappingKey, { name: 'AES-GCM', iv: s.wrapIv }, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
      );
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.noteIv }, vaultKey, s.ciphertext);
      setResult({ ok: true, text: `Unlocked. Decrypted note: "${dec.decode(plain)}"` });
      setStatus('Unlocked.');
    } catch {
      setResult({
        ok: false,
        text: 'Decryption failed. A different password derives a different key, so AES-GCM\'s authentication check rejects the wrapped vault key. There is no partial result and no way around it.',
      });
      setStatus('Decryption failed.');
    } finally {
      setBusy(false);
    }
  }

  const done = !!steps.envelope;

  return (
    <section className="vd" aria-labelledby={`${id}-t`}>
      <p className="vd-label" id={`${id}-t`}>Interactive demo</p>
      <p className="vd-local"><strong>Nothing leaves your browser.</strong> Every step runs locally with the Web Crypto API. Use sample values, not a real password.</p>

      {!supported && <p className="vd-err">This browser doesn't expose the Web Crypto API here, so the demo can't run.</p>}

      <form className="vd-form" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <label htmlFor={`${id}-pw`}>Sample master password</label>
        <input id={`${id}-pw`} type="text" autoComplete="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} required />
        <label htmlFor={`${id}-note`}>Sample note</label>
        <textarea id={`${id}-note`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} required />
        <button type="submit" disabled={busy || !supported}>{done ? 'Run again with new random values' : 'Encrypt the note'}</button>
      </form>

      <p className="vd-status" role="status" aria-live="polite">{status}</p>

      <ol className="vd-steps">
        <li data-done={!!steps.salt}>
          <h3>Generate a random salt</h3>
          <p>16 random bytes. Stored with the vault, not secret.</p>
          {steps.salt && <code>{steps.salt}</code>}
        </li>
        <li data-done={steps.derivedMs !== undefined}>
          <h3>Derive a key from the master password</h3>
          <p className="vd-note">The app uses Argon2id on Android. This browser demo uses PBKDF2 because Web Crypto has no Argon2.</p>
          <p>PBKDF2-SHA256, {ITERATIONS.toLocaleString('en-US')} iterations. This key only wraps the vault key and is never stored.</p>
          {steps.derivedMs !== undefined && <code>Derived in {steps.derivedMs} ms (key stays inside Web Crypto, not exportable)</code>}
        </li>
        <li data-done={!!steps.vaultKey}>
          <h3>Generate a random vault key</h3>
          <p>256-bit AES key. Shown here only for the demo; the app never displays it.</p>
          {steps.vaultKey && <code>{steps.vaultKey}</code>}
        </li>
        <li data-done={!!steps.ciphertext}>
          <h3>Encrypt the note with AES-GCM</h3>
          <p>Uses the vault key and a fresh 12-byte IV.</p>
          {steps.ciphertext && <code>iv: {steps.noteIv}{'\n'}ciphertext: {steps.ciphertext}</code>}
        </li>
        <li data-done={!!steps.wrapped}>
          <h3>Wrap the vault key</h3>
          <p>The vault key is encrypted with the password-derived key, also with AES-GCM.</p>
          {steps.wrapped && <code>iv: {steps.wrapIv}{'\n'}wrapped key: {steps.wrapped}</code>}
        </li>
        <li data-done={done}>
          <h3>The final envelope</h3>
          <p>This is all that gets stored or synced. No password, no plain vault key.</p>
          {steps.envelope && <pre tabIndex={0} aria-label="Envelope JSON"><code>{JSON.stringify(steps.envelope, null, 2)}</code></pre>}
        </li>
      </ol>

      {done && (
        <div className="vd-unlock">
          <h3>Unlock it</h3>
          <div className="vd-row">
            <button type="button" disabled={busy} onClick={() => tryUnlock(password)}>Decrypt with the right password</button>
          </div>
          <label htmlFor={`${id}-wrong`}>Wrong password to try</label>
          <div className="vd-row">
            <input id={`${id}-wrong`} type="text" autoComplete="off" spellCheck={false} value={wrong} onChange={(e) => setWrong(e.target.value)} />
            <button type="button" disabled={busy} onClick={() => tryUnlock(wrong)}>Try a wrong password</button>
          </div>
          {result && <p className={result.ok ? 'vd-ok' : 'vd-err'}>{result.text}</p>}
        </div>
      )}
    </section>
  );
}
