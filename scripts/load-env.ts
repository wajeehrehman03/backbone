import { config } from "dotenv";

// Next.js convention: .env.local overrides .env
config({ path: ".env.local" });
config({ path: ".env" });
