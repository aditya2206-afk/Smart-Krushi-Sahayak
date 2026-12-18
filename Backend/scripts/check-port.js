import { createServer } from "node:net";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(backendRoot, ".env") });

const port = Number(process.env.PORT ?? 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("Invalid PORT. Set it to an integer between 1 and 65535.");
  process.exitCode = 1;
} else {
  const probe = createServer();
  probe.once("error", (error) => {
    if (error.code === "EADDRINUSE") {
      console.error(`Smart Krushi Sahayak cannot start: port ${port} is already occupied. No process was stopped.`);
      if (port === 5000) {
        console.error(
          "To use port 5001, set PORT=5001 for the backend and VITE_API_URL=http://localhost:5001 for the frontend, then restart Vite.",
        );
      }
    } else {
      console.error(`Could not check port ${port}: ${error.message}`);
    }
    process.exitCode = 1;
  });
  probe.listen(port, () => probe.close());
}
