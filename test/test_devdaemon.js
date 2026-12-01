import assert from 'node:assert';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { ErrorClassifier } from '../core/src/detectors/errorClassifier.js';
import { PortManager } from '../core/src/port/portManager.js';
import { ExecInterceptor } from '../core/src/runner/execInterceptor.js';
import { DevDaemonMcpServer } from '../core/src/mcp/server.js';
import { EnterpriseLicenseVerifier } from '../ee/license/verifier.js';
import { TeamKnowledgeMesh } from '../ee/knowledge/teamMesh.js';

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

console.log('Starting DevDaemon test suite...\n');

// 1. ErrorClassifier Tests
const diagPort = ErrorClassifier.diagnose('Error: listen EADDRINUSE: address already in use :::3000');
assert.strictEqual(diagPort.category, 'PORT_IN_USE');
assert.strictEqual(diagPort.data.port, 3000);
assert.ok(diagPort.suggestedFix.includes('kill-port 3000'));

const diagNode = ErrorClassifier.diagnose("Error [ERR_MODULE_NOT_FOUND]: Cannot find module 'dotenv'");
assert.strictEqual(diagNode.category, 'MISSING_DEPENDENCY_NODE');
assert.strictEqual(diagNode.data.package, 'dotenv');
assert.strictEqual(diagNode.suggestedFix, 'npm install dotenv');

const diagPy = ErrorClassifier.diagnose("ModuleNotFoundError: No module named 'fastapi'");
assert.strictEqual(diagPy.category, 'MISSING_DEPENDENCY_PYTHON');
assert.strictEqual(diagPy.suggestedFix, 'pip install fastapi');

const diagGit = ErrorClassifier.diagnose('To github.com:repo.git ! [rejected] main -> main (fetch first)');
assert.strictEqual(diagGit.category, 'GIT_PUSH_REJECTED');
assert.ok(diagGit.suggestedFix.includes('git pull --rebase'));

// 2. PortManager real inspection & validation
assert.throws(() => PortManager.getProcessOnPort('99999'), /Invalid port number/);
const freePort = await getFreePort();
const emptyProc = PortManager.getProcessOnPort(freePort);
assert.strictEqual(emptyProc, null);
const alreadyFree = PortManager.freePort(freePort);
assert.strictEqual(alreadyFree.success, true);

// Spawn a real child HTTP/TCP listener on freePort and let PortManager detect & terminate it
const childScript = `import('node:net').then(({ default: net }) => { const s = net.createServer(); s.listen(${freePort}, '127.0.0.1', () => console.log('READY')); });`;
const child = spawn(process.execPath, ['-e', childScript], { stdio: ['ignore', 'pipe', 'ignore'] });
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timed out waiting for child listener')), 5000);
  child.stdout.on('data', (chunk) => {
    if (chunk.toString().includes('READY')) {
      clearTimeout(timer);
      resolve();
    }
  });
});

try {
  const proc = PortManager.getProcessOnPort(freePort);
  assert.ok(proc && proc.pid === child.pid, 'PortManager must identify the exact child PID');
  const killed = PortManager.freePort(freePort);
  assert.strictEqual(killed.success, true);
  assert.strictEqual(killed.killedPid, child.pid);
} finally {
  if (!child.killed) child.kill('SIGKILL');
}

// 3. ExecInterceptor Tests (clean + failure interception)
const interceptor = new ExecInterceptor();
const cleanRun = await interceptor.runCommand('node -e "console.log(\'OK\')"');
assert.strictEqual(cleanRun.success, true);
assert.strictEqual(cleanRun.exitCode, 0);

const failedRun = await interceptor.runCommand('node -e "console.error(\'Error: listen EADDRINUSE :::3000\'); process.exit(1)"');
assert.strictEqual(failedRun.success, false);
assert.strictEqual(failedRun.diagnosis.category, 'PORT_IN_USE');

// 4. MCP Server JSON-RPC Tests
const mcp = new DevDaemonMcpServer();
const initRes = await mcp.handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' });
assert.strictEqual(initRes.result.serverInfo.name, 'devdaemon-mcp');
const listRes = await mcp.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
assert.strictEqual(listRes.result.tools.length, 3);
const diagCall = await mcp.handleMessage({
  jsonrpc: '2.0',
  id: 3,
  method: 'tools/call',
  params: { name: 'devdaemon_diagnose_error', arguments: { error_text: "ModuleNotFoundError: No module named 'httpx'" } },
});
assert.ok(diagCall.result.content[0].text.includes('pip install httpx'));

// 5. Enterprise Edition Tests
const sampleKey = EnterpriseLicenseVerifier.generateSampleKey('engineer@acme.corp');
const verif = EnterpriseLicenseVerifier.verifyKey(sampleKey);
assert.strictEqual(verif.valid, true);
const mesh = new TeamKnowledgeMesh(sampleKey);
assert.strictEqual(mesh.recordResolution('ERR_PORT_3000', 'Run kill-port 3000').success, true);
assert.ok(mesh.lookupResolution('ERR_PORT_3000') !== null);

console.log('ALL DEVDAEMON TESTS PASSED!');
