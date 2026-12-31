import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import type { OfficerVerificationStatus, Role, User } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { signToken } from "../utils/jwt.js";
import type { RegisterInput } from "../validators/authValidator.js";

export class AppError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
  }
}

const SALT_ROUNDS = 12;

export interface SafeUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  verificationStatus?: OfficerVerificationStatus | undefined;
}

export interface CurrentUser extends SafeUser {
  createdAt: Date;
}

export interface LoginResult {
  token: string;
  user: SafeUser;
  requiresVerification: boolean;
  verificationStatus?: OfficerVerificationStatus | undefined;
  verificationMessage?: string | undefined;
}

type UserRow = Pick<User, "id" | "name" | "email" | "role" | "isActive" | "createdAt">;

function toSafeUser(user: UserRow, verificationStatus?: OfficerVerificationStatus): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    ...(verificationStatus ? { verificationStatus } : {}),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function safeErrorCode(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    /^[A-Z0-9_]+$/.test(error.code)
  ) {
    return error.code;
  }
  return undefined;
}

export async function registerUser(input: RegisterInput): Promise<SafeUser> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
  });
  if (existing) {
    throw new AppError("Email already registered", 409);
  }

  const hashedPassword = await bcrypt.hash(input.password, SALT_ROUNDS);

  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        password: hashedPassword,
        role: input.role,
        ...(input.role === "FARMER" && input.farmerProfile
          ? { farmerProfile: { create: input.farmerProfile } }
          : {}),
        ...(input.role === "SELLER" && input.sellerProfile
          ? { sellerProfile: { create: input.sellerProfile } }
          : {}),
        ...(input.role === "BUYER" && input.buyerProfile
          ? { buyerProfile: { create: input.buyerProfile } }
          : {}),
      },
    });
    return toSafeUser(user, undefined);
  } catch (error: unknown) {
    // Guard against a race where two requests register the same email
    // concurrently. Never leak raw Prisma errors to clients.
    if (isUniqueConstraintError(error)) {
      throw new AppError("Email already registered", 409);
    }
    throw error;
  }
}

export async function loginUser(email: string, password: string): Promise<LoginResult> {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { officerProfile: { select: { verificationStatus: true } } },
  });

  // Generic message: never reveal whether the email or the password was wrong.
  if (!user) {
    throw new AppError("Invalid email or password", 401);
  }

  if (!user.isActive) {
    throw new AppError("Your account is inactive. Please contact support.", 401);
  }

  if (!user.password) {
    throw new AppError("This account uses Google Sign-In. Please continue with Google.", 401);
  }
  const passwordMatches = await bcrypt.compare(password, user.password);
  if (!passwordMatches) {
    throw new AppError("Invalid email or password", 401);
  }

  const token = signToken({ userId: user.id, role: user.role });

  // Officers authenticate but stay gated until VERIFIED. They receive a normal
  // JWT so they can open ONLY the verification-status + certificate endpoints.
  if (user.role === "OFFICER") {
    // Backfill: officers created before verification existed get PENDING.
    let status = user.officerProfile?.verificationStatus;
    if (!status) {
      const created = await prisma.officerProfile.upsert({
        where: { userId: user.id },
        create: { userId: user.id, verificationStatus: "PENDING" },
        update: {},
        select: { verificationStatus: true },
      });
      status = created.verificationStatus;
    }
    if (status === "VERIFIED") {
      return { token, user: toSafeUser(user, status), requiresVerification: false, verificationStatus: status };
    }
    const messages: Record<string, string> = {
      PENDING: "Your Krushi Adhikari account is awaiting admin verification.",
      REJECTED: "Your Krushi Adhikari verification was rejected. Please review the administrator's note.",
      REUPLOAD_REQUIRED: "One or more of your verification documents must be uploaded again.",
    };
    return {
      token,
      user: toSafeUser(user, status),
      requiresVerification: true,
      verificationStatus: status,
      verificationMessage: messages[status] ?? "Your Krushi Adhikari account is awaiting admin verification.",
    };
  }

  return { token, user: toSafeUser(user), requiresVerification: false };
}

export async function loginGoogleUser(
  credential: string,
  registrationRole?: "FARMER" | "SELLER" | "BUYER",
): Promise<LoginResult> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new AppError("Google authentication is not configured", 503);
  }

  let payload;
  try {
    const ticket = await new OAuth2Client(clientId).verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    payload = ticket.getPayload();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (message.includes("expired")) {
      throw new AppError("Google credential has expired. Please try again.", 401);
    }
    if (/fetch failed|network|econn|etimedout|enotfound|eai_again|socket hang up/.test(message)) {
      console.error("[Auth] Google credential verification provider unavailable", {
        errorName: error instanceof Error ? error.name : "UnknownError",
        ...(safeErrorCode(error) ? { code: safeErrorCode(error) } : {}),
      });
      throw new AppError(
        "Google could not verify your credential right now. Please try again shortly.",
        503,
      );
    }
    throw new AppError("Invalid Google credential", 401);
  }

  if (!payload?.sub) throw new AppError("Invalid Google credential", 401);
  if (!payload.email || payload.email_verified !== true) {
    throw new AppError("Google account email is missing or not verified", 403);
  }
  if (payload.iss !== "accounts.google.com" && payload.iss !== "https://accounts.google.com") {
    throw new AppError("Invalid Google credential issuer", 401);
  }

  const googleSubject = payload.sub;
  const email = payload.email.trim().toLowerCase();
  const name = payload.name?.trim() || email.split("@")[0] || "Google User";

  let user = await prisma.user.findUnique({
    where: { googleSubject },
    include: { officerProfile: { select: { verificationStatus: true } } },
  });

  if (user) {
    // The verified subject is authoritative. Link conflicts are resolved against
    // the stored account rather than trusting an email supplied by the client.
  } else {
    const emailUser = await prisma.user.findUnique({
      where: { email },
      include: { officerProfile: { select: { verificationStatus: true } } },
    });
    if (emailUser) {
      if (emailUser.googleSubject && emailUser.googleSubject !== googleSubject) {
        throw new AppError("This account is linked to a different Google identity", 409);
      }
      user = await prisma.user.update({
        where: { id: emailUser.id },
        data: { googleSubject },
        include: { officerProfile: { select: { verificationStatus: true } } },
      });
    }
  }

  if (!user) {
    if (!registrationRole) {
      throw new AppError(
        "Choose FARMER, SELLER, or BUYER to complete Google registration",
        400,
      );
    }
    if (registrationRole !== "FARMER" && registrationRole !== "SELLER" && registrationRole !== "BUYER") {
      throw new AppError("Only public roles can register with Google", 403);
    }

    try {
      user = await prisma.user.create({
        data: {
          name,
          email,
          password: null,
          googleSubject,
          role: registrationRole,
        },
        include: { officerProfile: { select: { verificationStatus: true } } },
      });
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        const existing = await prisma.user.findFirst({
          where: { OR: [{ email }, { googleSubject }] },
          include: { officerProfile: { select: { verificationStatus: true } } },
        });
        if (existing?.googleSubject && existing.googleSubject !== googleSubject) {
          throw new AppError("This account is linked to a different Google identity", 409);
        }
        if (existing) {
          user = existing.googleSubject
            ? existing
            : await prisma.user.update({
                where: { id: existing.id },
                data: { googleSubject },
                include: { officerProfile: { select: { verificationStatus: true } } },
              });
        } else {
          throw error;
        }
      } else {
        throw error;
      }
    }
  }

  if (!user.isActive) {
    throw new AppError("Your account is inactive. Please contact support.", 401);
  }

  const token = signToken({ userId: user.id, role: user.role });

  if (user.role === "OFFICER") {
    let status = user.officerProfile?.verificationStatus;
    if (!status) {
      const created = await prisma.officerProfile.upsert({
        where: { userId: user.id },
        create: { userId: user.id, verificationStatus: "PENDING" },
        update: {},
        select: { verificationStatus: true },
      });
      status = created.verificationStatus;
    }
    if (status === "VERIFIED") {
      return { token, user: toSafeUser(user, status), requiresVerification: false, verificationStatus: status };
    }
    const messages: Record<string, string> = {
      PENDING: "Your Krushi Adhikari account is awaiting admin verification.",
      REJECTED: "Your Krushi Adhikari verification was rejected. Please review the administrator's note.",
      REUPLOAD_REQUIRED: "One or more of your verification documents must be uploaded again.",
    };
    return {
      token,
      user: toSafeUser(user, status),
      requiresVerification: true,
      verificationStatus: status,
      verificationMessage: messages[status] ?? "Your Krushi Adhikari account is awaiting admin verification.",
    };
  }

  return { token, user: toSafeUser(user), requiresVerification: false };
}

export async function getCurrentUser(userId: number): Promise<CurrentUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { officerProfile: { select: { verificationStatus: true } } },
  });

  if (!user || !user.isActive) {
    throw new AppError("User not found or inactive", 401);
  }

  return {
    ...toSafeUser(user, user.officerProfile?.verificationStatus),
    createdAt: user.createdAt,
  };
}
