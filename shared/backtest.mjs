import { readFileSync } from "node:fs";
import { forecast, shift, today } from "./day.ts";
const days = JSON.parse(readFileSync(process.argv[2], "utf8"));
// Evaluate each check-in using only dates strictly before it.
const rows = [];
const now = today();
for (let i = 365; i > 0; i--) {
  const target = shift(now, -i);
  if (!days[target]?.value) continue;
  const f = forecast({ ...days, [target]: { value: 0, at: 1 } }, target);
  if (f.rate !== null) rows.push({ ...f, y: Number(days[target].value === 1) });
}
if (!rows.length) throw Error("Need recorded days in the last year and earlier history.");
for (const weight of [0, 4, 12, 24, 48, 96, 192, Infinity]) {
  const errors = rows.map(({ matches, wins, rate, y }) => {
    const p = matches && isFinite(weight) ? (wins + weight * rate) / (matches + weight) : rate;
    return (p - y) ** 2;
  });
  const mean = (a) => a.reduce((total, x) => total + x, 0) / a.length;
  console.log(weight, errors.length, mean(errors).toFixed(5));
}
