import {
	APP_REQUIRED,
	type ConnectorInfo,
	type ConnectorStatus,
	type ImportCandidate,
} from "@nexo-dot/protocol";
import { useState } from "react";
import type { ConnectorsState, DotAction } from "../store.ts";
import "../accounts.css";
import { FlowEvent, FlowPrompt } from "./AccountsPanel.tsx";
import { type ComputerControls, ComputerEntry } from "./Computer.tsx";
import type { Send } from "./types.ts";
import { VoiceModelEntry } from "./VoiceModel.tsx";

interface ConnectorsPanelProps {
	connectors: ConnectorsState;
	send: Send;
	/**
	 * Connector changes, through the desktop app (S25.2). Without it (the web page, a VPS) the
	 * controls are disabled with the reason; lists and sign-in answers still go over `send`.
	 */
	appSend?: Send;
	dispatch: (action: DotAction) => void;
	openUrl: (url: string) => void;
	/** Computer control, in the desktop app on macOS only. */
	computer?: ComputerControls;
	/** The desktop app's voice engine and optional local model (S30.5). */
	voiceModel?: boolean;
}

const STATUS_LABELS: Record<ConnectorStatus, string> = {
	off: "Off",
	needs_setup: "Needs setup",
	needs_preparation: "Needs preparation",
	needs_signin: "Needs sign-in",
	connected: "Connected",
	error: "Sign-in failed",
};

/** What the chat says for "Add another connector"; the assistant answers with a draft to review. */
export const addConnectorRequest = (what: string) =>
	`Please help me add a connector for ${what}. Find its MCP server and draft it for me to review.`;

/** The apps the assistant can use, each signed in from here and set to read only or read and send. */
export function ConnectorsPanel({
	connectors,
	send,
	appSend,
	dispatch,
	openUrl,
	computer,
	voiceModel,
}: ConnectorsPanelProps) {
	const [guideFor, setGuideFor] = useState<string>();
	const [adding, setAdding] = useState(false);
	const flow = connectors.flow;
	const busy = flow !== undefined && flow.done === undefined;
	const name = (id: string) => connectors.list?.find((c) => c.id === id)?.name ?? id;
	const start = (
		connector: ConnectorInfo,
		type: "connector_connect" | "connector_signin" | "connector_setup",
	) => {
		if (!appSend) return;
		setGuideFor(undefined);
		dispatch({ type: "connector_started", connectorId: connector.id });
		appSend({ type, connectorId: connector.id });
	};
	const guided = connectors.list?.find((c) => c.id === guideFor && c.guide);
	// Values are asked first; once the sign-in page is on its way, it is a sign-in.
	const settingUp =
		flow?.flowId?.startsWith("connector-setup-") && flow.events.every((event) => event.kind === "progress");

	return (
		<section className="accounts connectors" aria-label="Connectors">
			<header className="accounts-header">
				<h2>Connectors</h2>
				<button
					type="button"
					className="icon"
					aria-label="Close connectors"
					onClick={() => dispatch({ type: "connectors", open: false })}
				>
					×
				</button>
			</header>
			<p className="muted">
				Let the assistant use your other apps. It always asks you before it sends or changes anything.
			</p>
			{appSend ? null : <p className="connector-note">{APP_REQUIRED}</p>}

			{flow ? (
				<div className="auth-flow">
					<p className="auth-flow-title">
						{settingUp ? "Setting up" : "Signing in to"} {name(flow.providerId)}
					</p>
					{flow.events.map((event, i) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: events are append-only and never reordered
						<FlowEvent key={`${event.kind}-${i}`} event={event} openUrl={openUrl} />
					))}
					{flow.prompt ? <FlowPrompt key={flow.prompt.message} prompt={flow.prompt} send={send} /> : null}
					{busy && !flow.prompt && flow.events.length === 0 ? <p className="muted">Starting…</p> : null}
					{flow.done ? (
						<p className={`auth-result ${flow.done.ok ? "ok" : "failed"}`} role="status">
							{flow.done.ok
								? `Connected to ${name(flow.providerId)}.`
								: (flow.done.message ?? "Sign-in did not finish.")}
						</p>
					) : null}
					<div className="auth-actions">
						{busy && flow.flowId ? (
							<button
								type="button"
								onClick={() => send({ type: "auth_reply", flowId: flow.flowId ?? "", cancelled: true })}
							>
								Cancel
							</button>
						) : null}
						{flow.done ? (
							<button type="button" onClick={() => dispatch({ type: "connectors", open: true })}>
								Back to connectors
							</button>
						) : null}
					</div>
				</div>
			) : guided?.guide ? (
				<ConnectorGuideView
					connector={guided}
					openUrl={openUrl}
					back={() => setGuideFor(undefined)}
					next={() => start(guided, "connector_connect")}
					canChange={appSend !== undefined}
				/>
			) : (
				<>
					<div className="connector-actions">
						<button type="button" onClick={() => setAdding(!adding)} aria-expanded={adding}>
							Add another connector
						</button>
						<button type="button" onClick={() => send({ type: "connectors_scan" })}>
							Import my MCP servers
						</button>
					</div>
					{adding ? (
						<AddAnother
							cancel={() => setAdding(false)}
							ask={(what) => {
								send({ type: "send", text: addConnectorRequest(what) });
								setAdding(false);
								dispatch({ type: "connectors", open: false });
							}}
						/>
					) : null}
					{connectors.imports ? (
						<ImportList
							found={connectors.imports}
							{...(appSend
								? { importServers: (ids: string[]) => appSend({ type: "connector_import", ids }) }
								: {})}
							close={() => dispatch({ type: "connector_imports_closed" })}
						/>
					) : null}
					<ul className="providers">
						{computer ? (
							<ComputerEntry
								controls={computer}
								{...withInfo(connectors.list?.find((c) => c.builtin && c.id === "computer"))}
							/>
						) : null}
						{voiceModel ? <VoiceModelEntry /> : null}
						{/* Built-in entries are the desktop app's; the web page never shows them. */}
						{(connectors.list ?? [])
							.filter((c) => !c.builtin)
							.map((connector) => (
								<ConnectorRow
									key={connector.id}
									connector={connector}
									reported={connectors.tools?.[connector.id]}
									{...(appSend ? { appSend } : {})}
									connect={() =>
										connector.guide && !connector.added
											? setGuideFor(connector.id)
											: start(connector, "connector_connect")
									}
									signIn={() => start(connector, "connector_signin")}
									setUp={() => start(connector, "connector_setup")}
								/>
							))}
					</ul>
					<PairedApps apps={connectors.apps ?? []} revoke={(app) => send({ type: "app_revoke", app })} />
				</>
			)}
		</section>
	);
}

/** Nexo apps that use Dot in the background (nexo-core `odd/tasks/dot-asistente.md`), each revocable. */
export function PairedApps({ apps, revoke }: { apps: string[]; revoke: (app: string) => void }) {
	if (apps.length === 0) return null;
	return (
		<section className="paired-apps" aria-label="Nexo apps">
			<h3>Nexo apps</h3>
			<p className="muted">
				These apps can ask Dot for quick answers. Revoking one stops its requests at once.
			</p>
			<ul className="providers">
				{apps.map((app) => (
					<li key={app} className="provider">
						<div className="provider-name">Nexo {app}</div>
						<div className="provider-actions">
							<button type="button" onClick={() => revoke(app)} aria-label={`Revoke Nexo ${app}`}>
								Revoke
							</button>
						</div>
					</li>
				))}
			</ul>
		</section>
	);
}

const withInfo = (info: ConnectorInfo | undefined) => (info ? { info } : {});

interface ConnectorGuideViewProps {
	connector: ConnectorInfo;
	openUrl: (url: string) => void;
	back: () => void;
	next: () => void;
	/** False outside the desktop app: the guide reads, but Continue cannot connect. */
	canChange: boolean;
}

/** The steps to create the app or bot the connector signs in with, before "Connect". */
function ConnectorGuideView({ connector: c, openUrl, back, next, canChange }: ConnectorGuideViewProps) {
	const guide = c.guide;
	if (!guide) return null;
	return (
		<section className="connector-guide" aria-label={`Set up ${c.name}`}>
			<h3>Set up {c.name}</h3>
			<ol>
				{guide.steps.map((step) => (
					<li key={step} className="connector-step">
						{step}
					</li>
				))}
			</ol>
			{guide.redirectUrl ? (
				<div className="connector-redirect">
					<span>Redirect URL to add</span>
					<code>{guide.redirectUrl}</code>
				</div>
			) : null}
			<div className="connector-links">
				{guide.links.map((link) => (
					<button key={link.url} type="button" className="link" onClick={() => openUrl(link.url)}>
						Open {link.label}
					</button>
				))}
			</div>
			{guide.note ? <p className="connector-note">{guide.note}</p> : null}
			<div className="auth-actions">
				<button type="button" onClick={back}>
					Back
				</button>
				<button type="button" className="primary" disabled={!canChange} onClick={next}>
					Continue
				</button>
			</div>
		</section>
	);
}

function AddAnother({ ask, cancel }: { ask: (what: string) => void; cancel: () => void }) {
	const [what, setWhat] = useState("");
	return (
		<form
			className="auth-step ask-form connector-add"
			onSubmit={(event) => {
				event.preventDefault();
				if (what.trim()) ask(what.trim());
			}}
		>
			<label>
				<span>What do you want to connect?</span>
				<input
					type="text"
					autoComplete="off"
					placeholder="For example GitHub or Jira"
					value={what}
					onChange={(event) => setWhat(event.target.value)}
				/>
			</label>
			<p className="connector-note">
				The assistant looks for its server and sends you a draft. Nothing is added until you approve it.
			</p>
			<div className="auth-actions">
				<button type="submit" className="primary" disabled={!what.trim()}>
					Ask the assistant
				</button>
				<button type="button" onClick={cancel}>
					Cancel
				</button>
			</div>
		</form>
	);
}

interface ImportListProps {
	found: ImportCandidate[];
	/** Missing outside the desktop app: the list reads, but nothing can be imported. */
	importServers?: (ids: string[]) => void;
	close: () => void;
}

/** What the scan found in the user's other apps: names only, one checkbox each. */
function ImportList({ found, importServers, close }: ImportListProps) {
	const [chosen, setChosen] = useState<string[]>([]);
	const toggle = (id: string) =>
		setChosen((current) => (current.includes(id) ? current.filter((c) => c !== id) : [...current, id]));
	const count = chosen.length;
	return (
		<section className="connector-imports" aria-label="Found these servers">
			<h3>Found these servers</h3>
			{found.length === 0 ? (
				<p className="muted">No MCP servers were found in your other apps.</p>
			) : (
				<>
					<p className="connector-note">
						Imported servers start read only, with all of their tools hidden. Their keys stay on this
						computer; your other apps are not changed.
					</p>
					<ul>
						{found.map((candidate) => (
							<li key={candidate.id} className="connector-found">
								<label className="connector-import">
									<input
										type="checkbox"
										aria-label={candidate.name}
										disabled={!candidate.importable}
										checked={chosen.includes(candidate.id)}
										onChange={() => toggle(candidate.id)}
									/>
									<b>{candidate.name}</b>
									<span className="muted">From {candidate.sources.join(", ")}</span>
								</label>
								{candidate.summary ? <code>{candidate.summary}</code> : null}
								<ImportNames label="Keys" names={[...candidate.envNames, ...candidate.headerNames]} />
								<ImportNames label="You will type" names={candidate.inputs} />
								{candidate.notes?.map((note) => (
									<p key={note} className="connector-note">
										{note}
									</p>
								))}
								{candidate.duplicateOf ? (
									<p className="connector-note">Already in your connectors as {candidate.duplicateOf}.</p>
								) : candidate.reason ? (
									<p className="connector-note">{candidate.reason}</p>
								) : null}
							</li>
						))}
					</ul>
				</>
			)}
			<div className="auth-actions">
				{found.length > 0 ? (
					<button
						type="button"
						className="primary"
						disabled={count === 0 || !importServers}
						onClick={() => importServers?.(chosen)}
					>
						{count === 0 ? "Import" : `Import ${count} server${count === 1 ? "" : "s"}`}
					</button>
				) : null}
				<button type="button" onClick={close}>
					Close the list
				</button>
			</div>
		</section>
	);
}

function ImportNames({ label, names }: { label: string; names: string[] }) {
	if (names.length === 0) return null;
	return (
		<p className="connector-names">
			<span className="muted">{label}:</span>
			{names.map((name) => (
				<span key={name} className="chip">
					{name}
				</span>
			))}
		</p>
	);
}

interface ConnectorRowProps {
	connector: ConnectorInfo;
	/** Missing outside the desktop app: every control is disabled. */
	appSend?: Send;
	/** What the server reported when asked for its tools. */
	reported?: NonNullable<ConnectorsState["tools"]>[string] | undefined;
	connect: () => void;
	signIn: () => void;
	setUp: () => void;
}

/**
 * The read tools the user approves for a server of their own. A tool is offered only when the server
 * says it reads; the daemon enforces the same rule (the server's hint AND this list).
 */
function ReadToolsPicker({
	connector: c,
	appSend,
	reported,
}: {
	connector: ConnectorInfo;
	appSend: Send | undefined;
	reported: ConnectorRowProps["reported"];
}) {
	const saved = c.custom?.readOnlyTools ?? [];
	const [chosen, setChosen] = useState<string[]>(saved);
	const locked = !appSend;
	const offered = (reported?.tools ?? []).filter((t) => t.readOnlyHint);
	return (
		<fieldset className="connector-read-tools">
			<legend>Read tools for read only</legend>
			<p className="connector-note">
				{saved.length > 0
					? `${saved.length} approved. Only tools the server says just read are used, and only these.`
					: "None approved: in read only, this server shows no tools."}
			</p>
			<button
				type="button"
				aria-label={`Load the tools of ${c.name}`}
				disabled={locked}
				onClick={() => appSend?.({ type: "connector_tools_inspect", connectorId: c.id })}
			>
				Load tools
			</button>
			{reported?.error ? <p role="alert">{reported.error}</p> : null}
			{reported && !reported.error && offered.length === 0 ? (
				<p className="connector-note">This server does not mark any tool as read only.</p>
			) : null}
			{offered.map((tool) => (
				<label key={tool.name}>
					<input
						type="checkbox"
						checked={chosen.includes(tool.name)}
						disabled={locked}
						onChange={(event) =>
							setChosen((now) =>
								event.target.checked ? [...now, tool.name] : now.filter((n) => n !== tool.name),
							)
						}
					/>
					{tool.name}
				</label>
			))}
			{offered.length > 0 ? (
				<button
					type="button"
					className="primary"
					aria-label={`Save read tools of ${c.name}`}
					disabled={locked}
					onClick={() =>
						appSend?.({
							type: "connector_read_tools",
							connectorId: c.id,
							tools: chosen.filter((n) => offered.some((t) => t.name === n)),
						})
					}
				>
					Save
				</button>
			) : null}
		</fieldset>
	);
}

function ConnectorRow({ connector: c, appSend, reported, connect, signIn, setUp }: ConnectorRowProps) {
	const locked = !appSend;
	const nameId = `connector-${c.id}`;
	const readOnlyNote = c.custom
		? "Its tools stay hidden until you choose Read and send. Then it asks you before every action."
		: "It cannot send or change anything.";
	const canSignIn =
		c.enabled && !c.noSignIn && c.status !== "needs_setup" && c.status !== "needs_preparation";
	return (
		<li aria-labelledby={nameId}>
			<div className="provider-name">
				<b id={nameId}>{c.name}</b>
				{c.added ? <span className={`chip connector-${c.status}`}>{STATUS_LABELS[c.status]}</span> : null}
			</div>
			{c.custom ? (
				<p className="connector-origin">
					<span>{c.custom.origin}</span>
					<code>{c.custom.summary}</code>
				</p>
			) : null}
			<p className="connector-note">{c.reads}</p>
			<p className="connector-note">{c.mode === "read_write" ? c.sends : readOnlyNote}</p>
			{c.enabled ? (
				<fieldset className="connector-mode">
					<legend>What {c.name} may do</legend>
					{(
						[
							["read_only", "Read only"],
							["read_write", "Read and send"],
						] as const
					).map(([mode, label]) => (
						<label key={mode}>
							<input
								type="radio"
								name={`mode-${c.id}`}
								checked={c.mode === mode}
								disabled={locked}
								onChange={() => appSend?.({ type: "connector_mode", connectorId: c.id, mode })}
							/>
							{label}
						</label>
					))}
				</fieldset>
			) : null}
			{c.enabled && c.custom ? <ReadToolsPicker connector={c} appSend={appSend} reported={reported} /> : null}
			<div className="provider-actions">
				{c.enabled ? null : (
					<button
						type="button"
						className="primary"
						aria-label={`Connect ${c.name}`}
						disabled={locked}
						onClick={connect}
					>
						Connect
					</button>
				)}
				{c.enabled && c.status === "needs_setup" ? (
					<button
						type="button"
						className="primary"
						aria-label={`Set up ${c.name}`}
						disabled={locked}
						onClick={setUp}
					>
						Set up
					</button>
				) : null}
				{c.enabled && c.status === "needs_preparation" ? (
					// Connecting again prepares what it runs and keeps the values it already has.
					<button
						type="button"
						className="primary"
						aria-label={`Prepare ${c.name}`}
						disabled={locked}
						onClick={connect}
					>
						Prepare
					</button>
				) : null}
				{canSignIn && c.status !== "connected" ? (
					<button
						type="button"
						className="primary"
						aria-label={`Sign in to ${c.name}`}
						disabled={locked}
						onClick={signIn}
					>
						Sign in
					</button>
				) : null}
				{canSignIn && c.status === "connected" ? (
					<button type="button" aria-label={`Sign in to ${c.name} again`} disabled={locked} onClick={signIn}>
						Sign in again
					</button>
				) : null}
				{c.enabled ? (
					<button
						type="button"
						aria-label={`Disconnect ${c.name}`}
						disabled={locked}
						onClick={() => appSend?.({ type: "connector_disconnect", connectorId: c.id })}
					>
						Disconnect
					</button>
				) : null}
				{c.added ? (
					<button
						type="button"
						className="link"
						aria-label={`Remove ${c.name}`}
						disabled={locked}
						onClick={() => appSend?.({ type: "connector_remove", connectorId: c.id })}
					>
						Remove
					</button>
				) : null}
			</div>
		</li>
	);
}
