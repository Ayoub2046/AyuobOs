import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const functionsDir = join(process.cwd(), '.vercel', 'output', 'functions');

function patchConfigs(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      patchConfigs(full);
    } else if (entry === '.vc-config.json') {
      const cfg = JSON.parse(readFileSync(full, 'utf8'));
      if (cfg.runtime === 'nodejs18.x') {
        cfg.runtime = 'nodejs22.x';
        writeFileSync(full, `${JSON.stringify(cfg, null, '\t')}\n`, 'utf8');
        console.log(`[vercel-runtime] Updated ${full} runtime -> nodejs22.x`);
      }
    }
  }
}

patchConfigs(functionsDir);
