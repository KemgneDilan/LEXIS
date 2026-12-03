import { createLexisServer } from "./app.js";
import { loadEnvFile, readConfig } from "./config.js";

loadEnvFile();
const config = readConfig();
const server = createLexisServer(config);

server.listen(config.port, config.host, () => {
  console.log(`Lexis prêt sur http://${config.host}:${config.port}`);
  if (config.settingsFile) console.log(`Réglages du fournisseur : ${config.settingsFile}`);
  if (config.host !== "127.0.0.1" && config.host !== "localhost" && !config.accessToken) {
    console.warn("Attention : serveur exposé sans LEXIS_ACCESS_TOKEN. La configuration du fournisseur reste limitée à cette machine.");
  }
});
