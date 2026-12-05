import { startMockStudio, type MockFaults } from "./bts-studio.js";

const port = Number(process.env.MOCK_BTS_PORT ?? 4010);
let faults: MockFaults = {};
if (process.env.MOCK_BTS_FAULTS) {
  faults = JSON.parse(process.env.MOCK_BTS_FAULTS) as MockFaults;
}

const studio = await startMockStudio({ port, faults });
console.log(`Mock BTS Studio listening on ${studio.url}`);
console.log("Users: creator/creator-pass, reviewer/reviewer-pass, admin/admin-pass");

const shutdown = async (): Promise<void> => {
  await studio.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
