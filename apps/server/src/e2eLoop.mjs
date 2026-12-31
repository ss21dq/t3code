import fs from "node:fs"; const f = process.argv[2]; let n = 0; const t = setInterval(() => { fs.appendFileSync(f, "x\n"); console.log("line " + ++n); if (n > 480) clearInterval(t); }, 250);
