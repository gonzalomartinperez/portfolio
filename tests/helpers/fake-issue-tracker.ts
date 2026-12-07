import {
  decideIncident,
  type IncidentState,
  type Probe,
  parseState,
  renderBody,
} from "../../tools/smoke-incident.ts";

/** The slice of the GitHub issue API that the `report` job of synthetic-smoke.yml uses through `gh`. */
export interface IssueClient {
  body(): string;
  state(): "open" | "closed";
  comment(text: string): void;
  reopen(): void;
  close(comment: string): void;
  editBody(body: string): void;
}

/** In-memory single tracking issue: created closed, as the workflow does on its first run. */
export class FakeIssue implements IssueClient {
  comments: string[] = [];
  reopens = 0;
  failNextComment = false;
  private open = false;
  private text = "Tracks the synthetic smoke. The hidden marker below stores the failure streak.";

  body = () => this.text;
  state = () => (this.open ? ("open" as const) : ("closed" as const));
  comment(text: string) {
    if (this.failNextComment) {
      this.failNextComment = false;
      throw new Error("GitHub API unavailable");
    }
    this.comments.push(text);
  }
  reopen() {
    this.open = true;
    this.reopens++;
  }
  close(comment: string) {
    this.comments.push(comment);
    this.open = false;
  }
  editBody(body: string) {
    this.text = body;
  }
}

/**
 * Mirrors the "Update the tracking issue" step of `.github/workflows/synthetic-smoke.yml`: decide,
 * perform the action, and persist the next state only after the action succeeded.
 */
export function reportProbe(client: IssueClient, probe: Probe, now: string, runUrl: string) {
  const { action, next } = decideIncident(parseState(client.body()), probe, now);
  if (action === "open") {
    if (client.state() === "closed") client.reopen();
    client.comment(`The synthetic smoke has failed three consecutive times. Latest run: ${runUrl}`);
  } else if (action === "close" && client.state() === "open") {
    client.close(`Recovered. Latest run: ${runUrl}`);
  }
  const body = renderBody(client.body(), next satisfies IncidentState);
  if (body !== client.body()) client.editBody(body);
  return action;
}
