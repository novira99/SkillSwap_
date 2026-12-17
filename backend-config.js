import { isIP } from "node:net";

export function readConfig(env, { production, demo }) {
  if (production && env.SKILLSWAP_DB === ":memory:")
    throw Error("Production requires file-backed SKILLSWAP_DB");
  const portText = env.PORT ?? (demo ? "5174" : "5173");
  if (!/^\d{1,5}$/.test(portText) || Number(portText) > 65535)
    throw Error("PORT must be an integer from 0 to 65535");
  const host = production ? (env.HOST ?? "127.0.0.1") : "127.0.0.1";
  if (!isIP(host) && host !== "localhost")
    throw Error("HOST must be an IP address or localhost");
  const remote = !["127.0.0.1", "localhost", "::1"].includes(host);
  const origins = new Set();
  if (production && env.ALLOWED_ORIGINS) {
    for (const item of env.ALLOWED_ORIGINS.split(",")) {
      const value = item.trim();
      const url = URL.parse(value);
      if (
        !url ||
        !["http:", "https:"].includes(url.protocol) ||
        url.origin !== value ||
        value.includes("*")
      )
        throw Error(
          "ALLOWED_ORIGINS requires exact origins without paths or wildcards",
        );
      origins.add(value);
    }
  }
  if (remote && !origins.size)
    throw Error("External binding requires ALLOWED_ORIGINS");
  const requiresTLS =
    remote ||
    [...origins].some(
      (origin) =>
        origin.startsWith("https://") ||
        !["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname),
    );
  const secureText = production
    ? (env.SECURE_COOKIES ?? String(requiresTLS))
    : "false";
  if (!["true", "false"].includes(secureText))
    throw Error("SECURE_COOKIES must be true or false");
  const secure = secureText === "true";
  if (
    (requiresTLS && !secure) ||
    (secure &&
      (!origins.size || [...origins].some((o) => !o.startsWith("https://"))))
  )
    throw Error("Set HTTPS ALLOWED_ORIGINS and SECURE_COOKIES=true together");
  const proxy = production ? env.TRUSTED_PROXY_IP : undefined;
  if (proxy && !isIP(proxy))
    throw Error("TRUSTED_PROXY_IP must be one IP address");
  return { port: Number(portText), host, origins, secure, proxy };
}
