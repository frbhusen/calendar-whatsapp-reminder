import { readFile, rename, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { OAuth2Client } from "google-auth-library";

const scopes = ["https://www.googleapis.com/auth/calendar.events.owned.readonly"];
const tokenPath = resolve("secrets/google-token.json");

async function authorize(): Promise<OAuth2Client> {
  const { installed } = JSON.parse(await readFile("secrets/google-client.json", "utf8"));
  const client = new OAuth2Client(installed.client_id, installed.client_secret);
  const state = randomUUID();
  const pkce = await client.generateCodeVerifierAsync();
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing callback address.");
  const redirect = `http://127.0.0.1:${address.port}/`;

  try {
    const code = await new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Authorization timed out.")), 300_000);
      server.on("request", (request, response) => {
        const callback = new URL(request.url ?? "/", redirect);
        if (callback.searchParams.get("state") !== state) {
          response.writeHead(400).end("Invalid authorization callback.");
          return;
        }
        clearTimeout(timeout);
        const code = callback.searchParams.get("code");
        if (!code) {
          response.writeHead(400).end("Authorization declined.");
          reject(new Error("Authorization declined."));
          return;
        }
        response.end("Authorization received. Return to your terminal.");
        resolve(code);
      });
      console.log("Open this Google authorization URL on this laptop:");
      console.log(client.generateAuthUrl({
        redirect_uri: redirect,
        access_type: "offline",
        prompt: "consent",
        scope: scopes,
        state,
        code_challenge: pkce.codeChallenge,
        code_challenge_method: "S256" as import("google-auth-library").CodeChallengeMethod,
      }));
    });
    const { tokens } = await client.getToken({
      code,
      redirect_uri: redirect,
      codeVerifier: pkce.codeVerifier,
    });
    client.setCredentials(tokens);
    return client;
  } finally {
    server.close();
  }
}

try {
  const client = await authorize();
  const refreshToken = client.credentials.refresh_token;
  if (!refreshToken) throw new Error("Google did not return an offline refresh token.");

  await client.request({
    url: "https://www.googleapis.com/calendar/v3/calendars/primary/events",
    params: { maxResults: 1, fields: "kind" },
  });
  const pendingToken = `${tokenPath}.${randomUUID()}`;
  await writeFile(pendingToken, JSON.stringify({ refresh_token: refreshToken }) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  await rename(pendingToken, tokenPath);
  console.log("Read-only access to the primary calendar verified. Token saved privately.");
} catch (error) {
  const status = (error as { response?: { status?: number } }).response?.status;
  console.error(status
    ? `Google rejected the Calendar request (HTTP ${status}).`
    : "Calendar authorization failed. The previous token was preserved.");
  process.exitCode = 1;
}
