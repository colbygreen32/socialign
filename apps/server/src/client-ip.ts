import type { Request } from "express";

const loopbackIps = ["127.0.0.1", "::1", "::ffff:127.0.0.1"] as const;

export function normalizeClientIp(ip: string) {
  if (ip === "::1" || ip === "::ffff:127.0.0.1") {
    return "127.0.0.1";
  }

  return ip;
}

export function isLoopbackIp(ip: string) {
  return loopbackIps.includes(ip as (typeof loopbackIps)[number]) || normalizeClientIp(ip) === "127.0.0.1";
}

export function getIpLookupCandidates(ip: string) {
  const normalized = normalizeClientIp(ip);
  const candidates = new Set<string>([ip, normalized]);

  if (isLoopbackIp(ip)) {
    for (const loopbackIp of loopbackIps) {
      candidates.add(loopbackIp);
    }
  }

  const devUserIp = process.env.SOCIALIGN_DEV_USER_IP?.trim();
  if (devUserIp && isLoopbackIp(ip)) {
    candidates.add(devUserIp);
  }

  return [...candidates];
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return normalizeClientIp(forwarded.split(",")[0]?.trim() ?? "unknown");
  }

  if (Array.isArray(forwarded) && forwarded[0]?.trim()) {
    return normalizeClientIp(forwarded[0].trim());
  }

  return normalizeClientIp(req.ip ?? req.socket.remoteAddress ?? "unknown");
}
