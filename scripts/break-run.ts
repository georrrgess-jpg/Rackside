import { sweep, printAgg, costPerSimSecond } from './break-stats';

const n = Number(process.argv[2] ?? 2000);
const t0 = Date.now();
for (const a of sweep(n)) printAgg(a);
const c = costPerSimSecond();
console.log(`cost: ${c.msPerSimSec.toFixed(2)} ms of CPU per simulated second (a 1.00 break lasts ${c.simSeconds.toFixed(1)} s); run took ${((Date.now() - t0) / 1000).toFixed(0)} s`);
