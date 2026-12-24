const ITERATIONS = 100000;

function toHex(data: Uint8Array): string {
    return Array.from(data)
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");
}

// 비밀번호 해시 생성
export async function hashPassword(
    password: string,
    salt?: string
): Promise<string> {

    const actualSalt = salt ??
        toHex(crypto.getRandomValues(new Uint8Array(16)));

    const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(password),
        "PBKDF2",
        false,
        ["deriveBits"]
    );

    const bits = await crypto.subtle.deriveBits(
        {
            name: "PBKDF2",
            salt: new TextEncoder().encode(actualSalt),
            iterations: ITERATIONS,
            hash: "SHA-256"
        },
        key,
        256
    );

    return `${actualSalt}:${toHex(new Uint8Array(bits))}`;
}

// 비밀번호 검증
export async function verifyPassword(
    password: string,
    storedHash: string
): Promise<boolean> {

    const [salt] = storedHash.split(":");

    const calculatedHash =
        await hashPassword(password, salt);

    if (calculatedHash.length !== storedHash.length) {
        return false;
    }

    let difference = 0;

    for (let i = 0; i < storedHash.length; i++) {
        difference |=
            calculatedHash.charCodeAt(i) ^
            storedHash.charCodeAt(i);
    }

    return difference === 0;
}

// 세션 토큰 생성
export function generateSessionToken(): string {
    return toHex(
        crypto.getRandomValues(new Uint8Array(32))
    );
}

// 세션 토큰 해시
export async function hashSessionToken(
    token: string
): Promise<string> {

    const hash = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(token)
    );

    return toHex(new Uint8Array(hash));
}