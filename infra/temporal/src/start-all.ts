import { startTemporalBridgeServer } from "./bridge-server";
import { runTemporalWorker } from "./worker";

async function main() {
  startTemporalBridgeServer();
  await runTemporalWorker();
}

main().catch((err) => {
  console.error("[QbitX Temporal Service] Failed:", err);
  process.exit(1);
});
