import { z } from "zod";

export const lowercaseUsername = (value: string) => value.toLowerCase();
export const teamUsername = z.string().trim().transform(lowercaseUsername).pipe(z.string().regex(/^[a-z0-9_.-]{3,40}$/));
export const teamPin = z.string().regex(/^[0-9]{4}$/);
const legacyPassword = z.string().min(12).refine((value) => new TextEncoder().encode(value).length <= 72);
export const teamLoginPassword = z.union([teamPin, legacyPassword]);
