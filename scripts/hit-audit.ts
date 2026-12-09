import { audit, makeCases, printReport } from './hit-audit-lib';

const n = Number(process.argv[2] ?? 3000);
const seed = Number(process.argv[3] ?? 1);
const t0 = Date.now();
printReport(audit(makeCases(n, seed)));
console.log(`(${((Date.now() - t0) / 1000).toFixed(1)} s)`);
