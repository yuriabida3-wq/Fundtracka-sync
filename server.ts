import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const fundtrackaRoot = path.resolve(process.cwd(), 'fundtracka');
const fundtrackaNodeModules = path.join(fundtrackaRoot, 'node_modules');
const fundtrackaLockfile = path.join(fundtrackaRoot, 'package-lock.json');
const fundtrackaDistDir = path.join(fundtrackaRoot, 'dist');
const fundtrackaBuiltServer = path.join(fundtrackaDistDir, 'server.mjs');
const fundtrackaBuiltClient = path.join(fundtrackaDistDir, 'index.html');
const fundtrackaDevServer = path.join(fundtrackaRoot, 'server.ts');

function parseCliPort(): string | undefined {
  const idx = process.argv.indexOf('--port');
  if (idx !== -1 && process.argv[idx + 1]) {
    const portNum = Number(process.argv[idx + 1]);
    if (Number.isInteger(portNum) && portNum > 0 && portNum < 65536) {
      return String(portNum);
    }
  }
  return undefined;
}

function ensureFundtrackaDeps() {
  if (fs.existsSync(fundtrackaNodeModules)) return;
  const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  console.log('Installing FundTracka dependencies...');
  const installCmd = fs.existsSync(fundtrackaLockfile) ? 'ci' : 'install';
  execFileSync(npmBin, ['--prefix', fundtrackaRoot, installCmd, '--no-audit', '--no-fund'], {
    stdio: 'inherit',
  });
}

function ensureProductionBundle() {
  if (fs.existsSync(fundtrackaBuiltServer) && fs.existsSync(fundtrackaBuiltClient)) return;
  const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  console.log('Building FundTracka production bundle...');
  execFileSync(npmBin, ['--prefix', fundtrackaRoot, 'run', 'build'], {
    stdio: 'inherit',
  });
}

try {
  ensureFundtrackaDeps();
} catch (err) {
  console.error('Failed to install FundTracka dependencies:', err);
  process.exit(1);
}

const isProduction = process.env.NODE_ENV === 'production';
const hasBuiltBundle =
  fs.existsSync(fundtrackaBuiltServer) && fs.existsSync(fundtrackaBuiltClient);
const isTsxRuntime = process.argv[1]?.endsWith('.ts') || process.execArgv.some((a) => a.includes('tsx'));

process.env.PORT = process.env.PORT || parseCliPort() || '3000';
process.env.FUNDTRACKA_ROOT = fundtrackaRoot;
process.env.FUNDTRACKA_DATA_DIR = path.join(fundtrackaRoot, 'data');

let targetEntry = fundtrackaDevServer;
if (isProduction || (hasBuiltBundle && !isTsxRuntime)) {
  try {
    ensureProductionBundle();
  } catch (err) {
    console.error('Failed to build FundTracka bundle:', err);
    process.exit(1);
  }
  process.env.FUNDTRACKA_DIST_DIR = fundtrackaDistDir;
  targetEntry = fundtrackaBuiltServer;
} else if (hasBuiltBundle) {
  process.env.FUNDTRACKA_DIST_DIR = fundtrackaDistDir;
  targetEntry = fundtrackaBuiltServer;
} else {
  delete process.env.FUNDTRACKA_DIST_DIR;
  targetEntry = fundtrackaDevServer;
}

const entryUrl = pathToFileURL(targetEntry).href;
import(entryUrl).catch((err) => {
  console.error('Failed to launch FundTracka:', err);
  process.exit(1);
});
