import { z } from "zod";

export const UserRoleSchema = z.enum(["owner", "finder", "staff"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const PublicRegisterRoleSchema = z.enum(["owner", "finder"]);
export type PublicRegisterRole = z.infer<typeof PublicRegisterRoleSchema>;

export const RegisterRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1).max(120),
  role: PublicRegisterRoleSchema.default("owner"),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const PublicUserSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  role: UserRoleSchema,
  createdAt: z.string(),
});
export type PublicUser = z.infer<typeof PublicUserSchema>;

export const AuthUserSchema = PublicUserSchema.extend({
  email: z.string().email(),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export const AuthResponseSchema = z.object({
  token: z.string(),
  user: AuthUserSchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;
