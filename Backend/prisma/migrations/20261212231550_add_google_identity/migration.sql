-- Allow passwordless Google-only accounts while preserving existing password users.
ALTER TABLE "User" ALTER COLUMN "password" DROP NOT NULL;

-- Store the verified Google subject identifier and enforce one identity per account.
ALTER TABLE "User" ADD COLUMN "googleSubject" TEXT;

CREATE UNIQUE INDEX "User_googleSubject_key" ON "User"("googleSubject");
