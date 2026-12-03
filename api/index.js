import { createLexisHandler } from "../server/app.js";
import { readConfig } from "../server/config.js";

const env = {
  LEXIS_TIMEOUT_MS: "50000",
  ...process.env,
  LEXIS_READ_ONLY_SETTINGS: "1",
  LEXIS_SETTINGS_FILE: "",
  LEXIS_TRUST_PROXY: "1",
};

export default createLexisHandler(readConfig(env));
