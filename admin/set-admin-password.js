/* Set the REVEALD admin password. Stores only a scrypt hash, outside the web root.
   Usage: node admin/set-admin-password.js            (prompts, input hidden is not available: type and press Enter)
          node admin/set-admin-password.js --print    (prints the hash for ADMIN_PASSWORD_HASH instead of writing a file) */
"use strict";
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const readline = require("readline");

const DATA_DIR = path.resolve(process.env.REVEALD_ADMIN_DATA || path.join(__dirname, "..", "..", "admin-data"));
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.question("New admin password (12+ characters): ", (pw) => {
  rl.close();
  pw = String(pw || "");
  if (pw.length < 12) {
    console.error("Too short. Use at least 12 characters.");
    process.exit(1);
  }
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1 });
  const hash = `scrypt$16384$8$1$${salt.toString("hex")}$${key.toString("hex")}`;
  if (process.argv.includes("--print")) {
    console.log(hash);
    return;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, "admin.json"), JSON.stringify({ hash, setAt: new Date().toISOString() }, null, 1));
  console.log("Saved hash to " + path.join(DATA_DIR, "admin.json"));
});
