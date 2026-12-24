import { setTimeout as delay } from "node:timers/promises";
import {
  defineRpcContract,
  experimental_PluginRpcRefusal,
  type BbPluginApi,
} from "@get-bb/plugin-sdk";
import { z } from "zod";

const listMethod = "provider-usage.v1.listResources";
const getMethod = "provider-usage.v1.getResource";
const providerId = "DeepSeek";
const outputMarker = "DEEPSEEK_BALANCE_RESULT ";
// CSI (cursor, colour, erase) and OSC (window title) sequences that ConPTY
// inserts into terminal output on Windows.
const ansiEscapes = /\u001B\[[0-?]*[ -/]*[@-~]|\u001B\][^\u0007\u001B]*(?:\u0007|\u001B\\)/g;

const resourceSchema = z.object({
  accountKey: z.null(),
  id: z.string(),
  providerId: z.literal(providerId),
  label: z.literal(providerId),
  scope: z.object({
    kind: z.literal("host"),
    hostId: z.string(),
    hostName: z.string(),
  }),
});

const measurementSchema = z.object({
  accountKey: z.null(),
  observedAt: z.number().int().nonnegative().nullable(),
  usage: z.discriminatedUnion("status", [
    z.object({
      status: z.literal("ok"),
      accountEmail: z.null(),
      planLabel: z.string(),
      windows: z.tuple([]),
    }),
    z.object({
      status: z.literal("error"),
      accountEmail: z.null(),
      planLabel: z.null(),
      message: z.string(),
    }),
  ]),
});
type Measurement = z.output<typeof measurementSchema>;

const usageContract = defineRpcContract({
  [listMethod]: {
    input: z.strictObject({}),
    output: z.object({ resources: z.array(resourceSchema) }),
  },
  [getMethod]: {
    input: z.strictObject({ resourceId: z.string(), refresh: z.boolean() }),
    output: measurementSchema,
  },
});

const balanceSchema = z.object({
  currency: z.enum(["USD", "CNY"]),
  total_balance: z.string().regex(/^-?\d{1,18}(?:\.\d{1,8})?$/),
});
const queryResultSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    balances: z.array(balanceSchema).min(1).max(2),
    observedAt: z.number().int().positive(),
  }),
  z.object({
    status: z.enum(["missing-key", "rejected-credentials", "not-configured", "unavailable"]),
  }),
]);

// Host terminals inherit BB's encrypted machine environment. Only the
// allowlisted balance fields come back from this short-lived process.
// Prefer the local DSH account sign-in token, then a local DSH API key, then
// BB's global DEEPSEEK_API_KEY. Only report where DeepSeek is actually set up
// locally: DSH credentials or a stored OpenCode DeepSeek credential, so a host
// that merely inherits the global key does not show another account's balance.
const query = String.raw`
  const { execFile } = await import("node:child_process");
  const { existsSync, readFileSync } = await import("node:fs");
  const { homedir } = await import("node:os");

  function readOpencodeAuthList() {
    return new Promise((resolve) => {
      execFile("opencode", ["auth", "list"], { timeout: 6000, windowsHide: true },
        (error, stdout) => resolve(error ? "" : String(stdout)));
    });
  }

  // Handles both OpenCode layouts: 2.x table rows with a "stored" column and
  // 1.x sections where credentials precede the "Environment" heading.
  function hasStoredCredential(output, providerPattern) {
    let insideEnvironmentSection = false;
    for (const rawLine of output.split(/\r?\n/)) {
      const line = rawLine.replace(
        /\u001B\[[0-?]*[ -/]*[@-~]|\u001B\][^\u0007\u001B]*(?:\u0007|\u001B\\)/g, "");
      const text = line.replace(/^[^\p{L}]+/u, "");
      if (/^Environment\b/iu.test(text)) {
        insideEnvironmentSection = true;
        continue;
      }
      if (/^Credentials\b/iu.test(text)) {
        insideEnvironmentSection = false;
        continue;
      }
      if (!providerPattern.test(text)) continue;
      if (/\bstored\b/iu.test(text)) return true;
      if (/\benvironment\b/iu.test(text)) continue;
      if (!insideEnvironmentSection) return true;
    }
    return false;
  }

  function parseYamlScalar(raw) {
    const value = raw.trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      try { return JSON.parse(value); } catch { return value.slice(1, -1); }
    }
    if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
      return value.slice(1, -1).replace(/''/g, "'");
    }
    return value;
  }

  // DSH stores credentials as a plain block-mapping YAML document; parse this
  // small subset without adding a YAML dependency to the host query.
  function parseCredentialDocument(text) {
    const root = {};
    const stack = [{ indent: -1, value: root }];
    for (const rawLine of text.split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const indent = rawLine.length - rawLine.trimStart().length;
      const match = /^([^:#][^:]*?):(?:\s+(.*))?$/.exec(trimmed);
      if (!match) continue;
      const key = match[1].trim();
      const rawValue = match[2];
      while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
      const parent = stack[stack.length - 1].value;
      if (rawValue === undefined || rawValue.trim() === "") {
        const child = {};
        parent[key] = child;
        stack.push({ indent, value: child });
      } else {
        parent[key] = parseYamlScalar(rawValue);
      }
    }
    return root;
  }

  function readDshCredentials(path) {
    try {
      return parseCredentialDocument(readFileSync(path, "utf8"));
    } catch {
      return undefined;
    }
  }

  async function readBalance() {
    const dshCredentialsPath = homedir() + "/.dsh/.credentials.yaml";
    const hasDshCredentials = existsSync(dshCredentialsPath);
    const hasOpencodeCredential = hasStoredCredential(
      await readOpencodeAuthList(), /deepseek/iu);
    if (!hasDshCredentials && !hasOpencodeCredential) return { status: "not-configured" };
    const credentials = hasDshCredentials ? readDshCredentials(dshCredentialsPath) : undefined;
    const accountGrant = credentials?.records?.["deepseek-account-platform/default"];
    const accountToken = typeof accountGrant?.payload?.token === "string"
      ? accountGrant.payload.token.trim()
      : "";
    const localApiKey = typeof credentials?.refs?.DEEPSEEK_API_KEY === "string"
      ? credentials.refs.DEEPSEEK_API_KEY.trim()
      : "";
    const apiKey = localApiKey || (process.env.DEEPSEEK_API_KEY || "").trim();
    const candidates = [];
    if (accountToken) candidates.push({ "x-dsh-auth-token": accountToken, Accept: "application/json" });
    if (apiKey) candidates.push({ Authorization: "Bearer " + apiKey, Accept: "application/json" });
    if (candidates.length === 0) return { status: "missing-key" };
    let response;
    for (const headers of candidates) {
      response = await fetch("https://api.deepseek.com/user/balance", {
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (response.status !== 401 && response.status !== 403) break;
    }
    if (response.status === 401 || response.status === 403) {
      return { status: "rejected-credentials" };
    }
    if (!response.ok) return { status: "unavailable" };
    const body = await response.json();
    if (!Array.isArray(body?.balance_infos) || body.balance_infos.length > 2) {
      return { status: "unavailable" };
    }
    const balances = body.balance_infos.map(({ currency, total_balance }) => {
      if ((currency !== "USD" && currency !== "CNY") ||
          typeof total_balance !== "string" ||
          !/^-?\d{1,18}(?:\.\d{1,8})?$/.test(total_balance)) throw new Error();
      return { currency, total_balance };
    });
    return { status: "ok", balances, observedAt: Date.now() };
  }
  const result = await readBalance().catch(() => ({ status: "unavailable" }));
  console.log(${JSON.stringify(outputMarker)} + JSON.stringify(result));
`;

// The script travels as base64: Windows shells strip the double quotes from
// an inline -e script, and the payload needs no quoting at all.
const encodedQuery = Buffer.from(`(async () => {${query}})()`, "utf8").toString("base64");

function unavailable(message: string): Measurement {
  return {
    accountKey: null,
    observedAt: null,
    usage: { status: "error", accountEmail: null, planLabel: null, message },
  };
}

async function readFromHost(terminals: BbPluginApi["sdk"]["terminals"], hostId: string) {
  const terminal = await terminals.create({
    scope: { kind: "host_path", hostId, cwd: null },
    start: { mode: "argv", argv: ["node", "-e", "eval(atob(process.argv[1]))", encodedQuery] },
    title: "Refresh DeepSeek balance",
    cols: 200,
    rows: 24,
  });
  const signal = AbortSignal.timeout(12_000);
  try {
    while (!signal.aborted) {
      const output = await terminals.output({ terminalId: terminal.id, tailBytes: 4_096, signal });
      const text = Buffer.concat(output.chunks.map(({ dataBase64 }) =>
        Buffer.from(dataBase64, "base64"))).toString("utf8").replace(ansiEscapes, "");
      const line = text.split(/\r?\n/).find((entry) => entry.includes(outputMarker));
      if (line) {
        const json = line.slice(line.indexOf(outputMarker) + outputMarker.length).trim();
        return queryResultSchema.parse(JSON.parse(json));
      }
      if (output.status === "exited" || output.status === "disconnected") break;
      await delay(200, undefined, { signal });
    }
    return { status: "unavailable" as const };
  } finally {
    await terminals.close({ terminalId: terminal.id, mode: "force" }).catch(() => undefined);
  }
}

export default function deepSeekBalance(bb: BbPluginApi) {
  async function listResources(): Promise<z.output<typeof resourceSchema>[]> {
    const hosts = await bb.sdk.hosts.list();
    return hosts
      .filter(({ type, status }) => type === "persistent" && status === "connected")
      .map(({ id, name }) => ({
        accountKey: null,
        id: `balance:${id}`,
        label: providerId,
        providerId,
        scope: { kind: "host" as const, hostId: id, hostName: name },
      }));
  }

  bb.rpc.register(usageContract, {
    async [listMethod]() {
      return { resources: await listResources() };
    },
    async [getMethod]({ resourceId }): Promise<Measurement> {
      const resource = (await listResources()).find(({ id }) => id === resourceId);
      if (!resource) {
        throw new experimental_PluginRpcRefusal({
          code: "not_found",
          message: "DeepSeek balance resource was not found.",
        });
      }
      const result = await readFromHost(bb.sdk.terminals, resource.scope.hostId)
        .catch(() => ({ status: "unavailable" as const }));
      if (result.status === "missing-key") {
        return unavailable("Sign in to DeepSeek in DSH or set DEEPSEEK_API_KEY in BB Environment variables.");
      }
      if (result.status === "rejected-credentials") {
        return unavailable("DeepSeek rejected the API key or account sign-in.");
      }
      if (result.status === "not-configured") {
        return unavailable("DeepSeek is not set up on this machine: no DSH credentials or OpenCode account.");
      }
      if (result.status !== "ok") return unavailable("Could not read the DeepSeek balance.");

      const balances = result.balances.map(({ currency, total_balance }) => `${total_balance} ${currency}`);
      return {
        accountKey: null,
        observedAt: result.observedAt,
        usage: { status: "ok", accountEmail: null, planLabel: balances.join(" · "), windows: [] },
      };
    },
  }, {
    experimental_discoverable: true,
    experimental_description: "DeepSeek API account balance for each BB machine.",
  });
}
