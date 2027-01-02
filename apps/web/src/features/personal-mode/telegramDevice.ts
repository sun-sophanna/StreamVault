export interface RememberedTelegram {
  apiId: number;
  apiHash: string;
  session: string;
}

const storageKey = "streamvault.personal.telegram.encrypted";
const databaseName = "streamvault-personal-device";
const keyName = "telegram-aes-key";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("secrets");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function deviceKey(create: boolean): Promise<CryptoKey | null> {
  const db = await openDatabase();
  try {
    const stored = await new Promise<CryptoKey | undefined>((resolve, reject) => {
      const request = db.transaction("secrets", "readonly").objectStore("secrets").get(keyName);
      request.onsuccess = () => resolve(request.result as CryptoKey | undefined);
      request.onerror = () => reject(request.error);
    });
    if (stored || !create) return stored ?? null;
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("secrets", "readwrite");
      transaction.objectStore("secrets").put(key, keyName);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    return key;
  } finally { db.close(); }
}

function base64(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, (value) => String.fromCharCode(value)).join(""));
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const decoded = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(decoded.length));
  for (let index = 0; index < decoded.length; index += 1) bytes[index] = decoded.charCodeAt(index);
  return bytes;
}

export async function rememberTelegram(value: RememberedTelegram): Promise<void> {
  const key = await deviceKey(true);
  if (!key) throw new Error("Device storage unavailable");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(value));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  localStorage.setItem(storageKey, JSON.stringify({ iv: base64(iv), data: base64(new Uint8Array(encrypted)) }));
}

export async function loadRememberedTelegram(): Promise<RememberedTelegram | null> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const stored: unknown = JSON.parse(raw);
    if (!stored || typeof stored !== "object" || !("iv" in stored) || !("data" in stored) ||
      typeof stored.iv !== "string" || typeof stored.data !== "string") return null;
    const key = await deviceKey(false);
    if (!key) return null;
    const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(stored.iv) }, key, fromBase64(stored.data));
    const value: unknown = JSON.parse(new TextDecoder().decode(decrypted));
    if (value && typeof value === "object" && "apiId" in value && "apiHash" in value && "session" in value &&
      typeof value.apiId === "number" && Number.isSafeInteger(value.apiId) && value.apiId > 0 &&
      typeof value.apiHash === "string" && value.apiHash.length > 0 && typeof value.session === "string") {
      return { apiId: value.apiId, apiHash: value.apiHash, session: value.session };
    }
  } catch { /* Corrupt or unavailable device storage means a fresh sign-in. */ }
  return null;
}

export async function clearRememberedTelegram(): Promise<void> {
  try { localStorage.removeItem(storageKey); } catch { /* Browser storage may be unavailable. */ }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("secrets", "readwrite");
      transaction.objectStore("secrets").delete(keyName);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  } catch { /* Sign-out still proceeds when browser storage is blocked. */ }
}
