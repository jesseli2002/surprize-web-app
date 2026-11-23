// Browser (and Node >= 19) port of the Python unlocker:
// PBKDF2-SHA256 (2,000,000 iterations) -> 32-byte key -> Fernet decrypt.
// Works with the existing .locked files made by encrypt_puzzle_piece.py.

const SALT_HEX =
  "16e0cf309d6da1c915e12699496fc85ba6f8e4214d963d86a4f4a977b9ba2416" +
  "e7df2958252d66bb7ddd260b9c8cd9b40a57a5ec301ced496f7553f4d24966a9";
const ITERATIONS = 2_000_000;

export class WrongPasswordError extends Error {}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

function base64UrlToBytes(text) {
  let s = text.trim().replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  if (typeof Uint8Array.fromBase64 === "function") return Uint8Array.fromBase64(s);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Same as unlocker.py normalize_input: remove all whitespace, uppercase. */
export function normalizeInput(val) {
  return val.replace(/\s+/g, "").toUpperCase();
}

async function deriveKey(password) {
  const baseKey = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: hexToBytes(SALT_HEX), iterations: ITERATIONS },
    baseKey, 256);
  return new Uint8Array(bits);
}

/**
 * Decrypt a Fernet token (as text, the content of a .locked file).
 * Throws WrongPasswordError if the password is wrong.
 */
export async function decryptLocked(tokenText, password) {
  const key = await deriveKey(password);
  // Fernet: first 16 bytes = HMAC signing key, last 16 bytes = AES-128 key.
  const signingKey = await crypto.subtle.importKey(
    "raw", key.slice(0, 16), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const encryptionKey = await crypto.subtle.importKey(
    "raw", key.slice(16, 32), { name: "AES-CBC" }, false, ["decrypt"]);

  // Token: version(1) | timestamp(8) | IV(16) | ciphertext(n) | HMAC(32)
  const token = base64UrlToBytes(tokenText);
  if (token.length < 1 + 8 + 16 + 32 || token[0] !== 0x80) {
    throw new Error("The locked file is damaged (not a valid Fernet token).");
  }
  const signed = token.subarray(0, token.length - 32);
  const mac = token.subarray(token.length - 32);
  const ok = await crypto.subtle.verify("HMAC", signingKey, mac, signed);
  if (!ok) throw new WrongPasswordError("Wrong password!");

  const iv = token.subarray(9, 25);
  const ciphertext = token.subarray(25, token.length - 32);
  const plain = await crypto.subtle.decrypt({ name: "AES-CBC", iv }, encryptionKey, ciphertext);
  return new Uint8Array(plain);
}
