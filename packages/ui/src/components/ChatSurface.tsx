import { FondoAnimado } from "@nexo/theme";
import type { ClientMessage } from "@nexo-dot/protocol";
import { type DragEvent, useState } from "react";
import { openUrl as openExternal } from "../desktop.ts";
import { activeTitle, type DotAction, type DotState, isBusy, needsAccount } from "../store.ts";
import type { Uploader } from "../uploads.ts";
import { useAttachments } from "../useAttachments.ts";
import type { PanelWindowControls } from "../usePanelWindow.ts";
import { useVoice, type VoiceControls } from "../useVoice.ts";
import { AccountsPanel } from "./AccountsPanel.tsx";
import { AskCard } from "./AskCard.tsx";
import { Composer } from "./Composer.tsx";
import { ComputerBanner, type ComputerControls } from "./Computer.tsx";
import { ConnectorDraftCard } from "./ConnectorDraftCard.tsx";
import { ConnectorsPanel } from "./ConnectorsPanel.tsx";
import {
	AccountsIcon,
	CollapseIcon,
	ConnectorsIcon,
	ConversationsIcon,
	DotGlyph,
	ExpandIcon,
	EyeIcon,
	EyeOffIcon,
	MinusIcon,
	MoreIcon,
	PlusIcon,
	ProfilesIcon,
	SettingsIcon,
	SpeakerIcon,
	SpeakerOffIcon,
	TrashIcon,
} from "./icons.tsx";
import { MessageList } from "./MessageList.tsx";
import { ModelPicker } from "./ModelPicker.tsx";
import { describePinCommand, PinForm } from "./PinForm.tsx";
import { ProfilesPanel } from "./ProfilesPanel.tsx";
import { SettingsPanel } from "./SettingsPanel.tsx";
import { newRequestId, type Send } from "./types.ts";

interface ChatSurfaceProps {
	variant: "web" | "panel";
	state: DotState;
	send: Send;
	/**
	 * Connector changes (S25.2), through the desktop app on behalf of this window. Only the desktop
	 * panel has it; elsewhere connector controls are disabled with the reason.
	 */
	appSend?: Send;
	dismiss: (id: number) => void;
	onHide?: () => void;
	focusKey?: number;
	dispatch?: (action: DotAction) => void;
	openUrl?: (url: string) => void;
	/** Computer control, in the desktop panel only. */
	computer?: ComputerControls;
	/** The desktop panel offers the voice engine and its optional local model (S30.5). */
	voiceModel?: boolean;
	/** Hiding the glyph and full screen (S26), in the desktop panel only; the web page already fills the browser. */
	panelWindow?: PanelWindowControls;
	/** Sends files to the daemon (S31); without it the composer has no attachments. */
	upload?: Uploader;
	/** The Settings screen (S33.1), in the desktop panel only: its options belong to the app. */
	settings?: boolean;
}

const CONTINUE_TEXT = "Continue where you left off.";

type SwitchMessage = Extract<ClientMessage, { type: "new_conversation" | "open_conversation" }>;

function statusText(state: DotState): string | undefined {
	if (state.connection === "unauthorized") {
		return "This access key is not valid anymore. Open the page again from the Nexo Dot menu (Open in browser).";
	}
	if (state.connection === "closed") return "Reconnecting to the assistant…";
	if (state.connection === "connecting") return "Connecting…";
	if (state.agentState === "restarting") return "The assistant is restarting…";
	if (state.agentState === "starting") return "Starting the assistant…";
	return undefined;
}

export function ChatSurface({
	variant,
	state,
	send,
	appSend,
	dismiss,
	onHide,
	focusKey,
	dispatch = () => {},
	openUrl = openExternal,
	computer,
	voiceModel,
	panelWindow,
	upload,
	settings,
}: ChatSurfaceProps) {
	const [showSettings, setShowSettings] = useState(false);
	/** A connector change waiting for the web PIN (S25.8). */
	const [pinPending, setPinPending] = useState<ClientMessage>();
	// On a server without the desktop app, connector changes go out with the web PIN instead.
	const pin = state.pin;
	const changeSend: Send | undefined = appSend ?? (pin ? setPinPending : undefined);
	const openAccounts = () => {
		setShowSettings(false);
		send({ type: "auth_list" });
		dispatch({ type: "accounts", open: true });
	};
	const openProfiles = () => {
		setShowSettings(false);
		send({ type: "profiles_list" });
		dispatch({ type: "profiles", open: true });
	};
	const openConnectors = () => {
		setShowSettings(false);
		send({ type: "connectors_list" });
		send({ type: "apps_list" });
		dispatch({ type: "connectors", open: true });
	};
	/** Settings is a screen like the others: opening it closes them, except a sign-in waiting for an answer. */
	const openSettings = () => {
		if (state.auth.open && !state.auth.flow?.prompt) dispatch({ type: "accounts", open: false });
		if (state.profiles.open) dispatch({ type: "profiles", open: false });
		if (state.connectors.open && !state.connectors.flow?.prompt)
			dispatch({ type: "connectors", open: false });
		setShowSettings(true);
	};
	const [showConversations, setShowConversations] = useState(false);
	const [showMenu, setShowMenu] = useState(false);
	const voice = useVoice(state, send);
	const attachments = useAttachments(upload);
	/** Files are being dragged over the chat. */
	const [dropping, setDropping] = useState(false);
	const carriesFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes("Files");
	const dropHandlers = attachments
		? {
				onDragOver: (event: DragEvent<HTMLDivElement>) => {
					if (!carriesFiles(event)) return;
					event.preventDefault();
					setDropping(true);
				},
				onDragLeave: (event: DragEvent<HTMLDivElement>) => {
					if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
				},
				onDrop: (event: DragEvent<HTMLDivElement>) => {
					if (!carriesFiles(event)) return;
					event.preventDefault();
					setDropping(false);
					attachments.add(Array.from(event.dataTransfer.files));
				},
			}
		: {};
	/** A switch that waits for the user to confirm stopping the running answer. */
	const [pendingSwitch, setPendingSwitch] = useState<SwitchMessage | undefined>(undefined);
	const switchTo = (message: SwitchMessage) => {
		setShowConversations(false);
		if (isBusy(state.agentState)) setPendingSwitch(message);
		else send(message);
	};
	/** Typing means the user is back to the chat; a sign-in waiting for an answer stays. */
	const closeOptions = () => {
		setShowConversations(false);
		setShowSettings(false);
		if (state.auth.open && !state.auth.flow?.prompt) dispatch({ type: "accounts", open: false });
		if (state.profiles.open) dispatch({ type: "profiles", open: false });
		if (state.connectors.open && !state.connectors.flow?.prompt)
			dispatch({ type: "connectors", open: false });
	};
	const covered = state.auth.open || state.profiles.open || state.connectors.open;
	const settingsShown = settings === true && showSettings && !covered;
	// One continuous chat unless the daemon turns the conversations list on.
	const conversations = state.features.conversations;
	const status = statusText(state);
	const ready =
		state.connection === "open" && state.agentState !== "restarting" && state.agentState !== "starting";

	return (
		<div
			className={`chat chat-${variant}${panelWindow?.fullscreen ? " chat-fullscreen" : ""}${dropping ? " chat-dropping" : ""}`}
			data-state={state.agentState}
			{...dropHandlers}
		>
			<FondoAnimado />
			<div className={`chat-top${showConversations ? " chat-top-pinned" : ""}`}>
				<header className="chat-header" data-tauri-drag-region={variant === "panel" ? "" : undefined}>
					<span className={`state-dot state-${state.agentState}`} aria-hidden="true" />
					<h1 className="assistant-name">
						<DotGlyph />
						<span className="gradient-text">Nexo Dot</span>
					</h1>
					{conversations ? (
						<button
							type="button"
							className="icon"
							aria-label="New conversation"
							title="New conversation"
							disabled={!ready}
							onClick={() => switchTo({ type: "new_conversation" })}
						>
							<PlusIcon />
						</button>
					) : null}
					{voice.mic ? <MuteButton voice={voice} /> : null}
					{/* biome-ignore lint/a11y/noStaticElementInteractions: closes the menu when focus leaves it */}
					<div
						className={`header-menu${showMenu ? " header-menu-open" : ""}`}
						onBlur={(event) => {
							if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setShowMenu(false);
						}}
					>
						<button
							type="button"
							className="icon"
							aria-label="More"
							title="More"
							aria-haspopup="menu"
							aria-expanded={showMenu}
							onClick={() => setShowMenu(!showMenu)}
						>
							<MoreIcon />
						</button>
						{/* Always in the page (hidden by CSS while closed) so each action keeps its own button. */}
						{/* biome-ignore lint/a11y/useKeyWithClickEvents: clicks bubble from the item buttons, which handle keys */}
						<div className="header-menu-items" role="menu" onClick={() => setShowMenu(false)}>
							<button
								type="button"
								className="icon"
								aria-label="Accounts"
								title="Accounts"
								onClick={openAccounts}
							>
								<AccountsIcon />
								<span>Accounts</span>
							</button>
							<button
								type="button"
								className="icon"
								aria-label="Profiles"
								title="Profiles"
								onClick={openProfiles}
							>
								<ProfilesIcon />
								<span>Profiles</span>
							</button>
							<button
								type="button"
								className="icon"
								aria-label="Connectors"
								title="Connectors"
								onClick={openConnectors}
							>
								<ConnectorsIcon />
								<span>Connectors</span>
							</button>
							{settings ? (
								<button
									type="button"
									className="icon"
									aria-label="Settings"
									title="Settings"
									aria-expanded={settingsShown}
									onClick={() => (settingsShown ? setShowSettings(false) : openSettings())}
								>
									<SettingsIcon />
									<span>Settings</span>
								</button>
							) : null}
							{panelWindow ? <GlyphButton controls={panelWindow} /> : null}
						</div>
					</div>
					{panelWindow ? <FullscreenButton controls={panelWindow} /> : null}
					{onHide ? (
						<button type="button" className="icon" aria-label="Hide" title="Hide" onClick={onHide}>
							<MinusIcon />
						</button>
					) : null}
				</header>
				{conversations ? (
					<div className="conversation-bar">
						<button
							type="button"
							aria-label="Conversations"
							title="Conversations"
							aria-expanded={showConversations}
							onClick={() => {
								if (!showConversations) send({ type: "list_conversations" });
								setShowConversations(!showConversations);
							}}
						>
							<ConversationsIcon />
							<h2>{activeTitle(state)}</h2>
							<span className="conversation-bar-chevron" aria-hidden="true">
								▾
							</span>
						</button>
					</div>
				) : null}
			</div>

			{computer?.session ? (
				<ComputerBanner session={computer.session} yolo={computer.yolo !== undefined} stop={computer.stop} />
			) : null}

			{conversations && showConversations ? (
				<nav className="conversations" aria-label="Earlier conversations">
					<p className="eyebrow">Conversations</p>
					{state.conversations.length === 0 ? <p className="muted">No conversations yet.</p> : null}
					{state.conversations.map((conversation) => (
						<div key={conversation.id} className="conversation-row">
							<button
								type="button"
								className={conversation.id === state.conversationId ? "active" : ""}
								onClick={() => {
									if (conversation.id === state.conversationId) setShowConversations(false);
									else switchTo({ type: "open_conversation", conversationId: conversation.id });
								}}
							>
								<span>{conversation.title}</span>
								<time dateTime={conversation.updatedAt}>
									{new Date(conversation.updatedAt).toLocaleString()}
								</time>
							</button>
							<button
								type="button"
								className="icon conversation-delete"
								aria-label="Delete conversation"
								title="Delete conversation"
								disabled={!ready}
								onClick={() => {
									if (window.confirm(`Delete "${conversation.title}"?`)) {
										send({ type: "delete_conversation", conversationId: conversation.id });
									}
								}}
							>
								<TrashIcon />
							</button>
						</div>
					))}
				</nav>
			) : null}

			{status ? (
				<div className="status" role="status">
					{status}
				</div>
			) : null}

			{state.auth.open ? (
				<main className="chat-body">
					<AccountsPanel auth={state.auth} send={send} dispatch={dispatch} openUrl={openUrl} />
				</main>
			) : null}

			{state.profiles.open && !state.auth.open ? (
				<main className="chat-body">
					<ProfilesPanel
						profiles={state.profiles}
						send={send}
						dispatch={dispatch}
						{...(state.auth.providers ? { providers: state.auth.providers } : {})}
					/>
				</main>
			) : null}

			{state.connectors.open && !state.auth.open && !state.profiles.open ? (
				<main className="chat-body">
					<ConnectorsPanel
						connectors={state.connectors}
						send={send}
						{...(changeSend ? { appSend: changeSend } : {})}
						dispatch={dispatch}
						openUrl={openUrl}
						{...(computer?.available ? { computer } : {})}
						{...(voiceModel ? { voiceModel } : {})}
					/>
				</main>
			) : null}

			{settingsShown ? (
				<main className="chat-body">
					<SettingsPanel close={() => setShowSettings(false)} />
				</main>
			) : null}

			<main className="chat-body" hidden={covered || settingsShown}>
				{/* In the chat's own flow, so messages start below it instead of sliding under it. */}
				{needsAccount(state) ? (
					<div className="onboarding">
						<p>To start, connect the AI service you use (a subscription or an API key).</p>
						<button type="button" className="primary" onClick={openAccounts}>
							Connect an AI account
						</button>
					</div>
				) : null}
				<MessageList
					messages={state.messages}
					queued={[...state.queue.steering, ...state.queue.followUp]}
					hasEarlier={state.hasEarlier}
					onShowEarlier={() => {
						const first = state.messages[0];
						if (first) send({ type: "get_earlier", before: first.id });
					}}
					openUrl={openUrl}
				/>
				{state.interrupted ? (
					<div className="interrupted">
						<p>I was interrupted. Continue?</p>
						<button
							type="button"
							className="primary"
							disabled={!ready}
							onClick={() => send({ type: "send", text: CONTINUE_TEXT, requestId: newRequestId() })}
						>
							Continue
						</button>
					</div>
				) : null}
				{state.asks.map((ask) => (
					<AskCard key={ask.requestId} ask={ask} send={send} {...(pin ? { pin } : {})} />
				))}
				{(state.connectors.drafts ?? []).map((draft) => (
					<ConnectorDraftCard
						key={draft.draftId}
						draft={draft}
						send={send}
						{...(changeSend ? { appSend: changeSend } : {})}
						// Its secrets are asked in the Connectors screen.
						approved={() => dispatch({ type: "connector_started", connectorId: draft.name })}
					/>
				))}
			</main>

			{pinPending && pin ? (
				<div
					className="switch-confirm pin-dialog"
					role="dialog"
					aria-label={pin.set ? "Enter your PIN" : "Create a PIN"}
				>
					<p>{describePinCommand(pinPending, state.connectors.list)}</p>
					<PinForm
						pin={pin}
						action="Continue"
						onPin={(value, created) => {
							if (created) send({ type: "pin_set", pin: value });
							send({ type: "pin_command", pin: value, command: pinPending });
							setPinPending(undefined);
						}}
					>
						<button
							type="button"
							onClick={() => {
								setPinPending(undefined);
								// Nothing was sent: a sign-in that was starting stops, as when the app declines.
								dispatch({
									type: "server",
									message: { type: "error", code: "declined", message: "Nothing was changed.", seq: 0 },
								});
							}}
						>
							Cancel
						</button>
					</PinForm>
				</div>
			) : null}

			{pendingSwitch ? (
				<div className="switch-confirm" role="alertdialog" aria-label="Stop and switch?">
					<p>The assistant is still answering. Stop it and open the other conversation?</p>
					<div className="switch-actions">
						<button
							type="button"
							className="primary"
							onClick={() => {
								send(pendingSwitch);
								setPendingSwitch(undefined);
							}}
						>
							Stop and switch
						</button>
						<button type="button" onClick={() => setPendingSwitch(undefined)}>
							Cancel
						</button>
					</div>
				</div>
			) : null}

			{state.notices.length > 0 ? (
				<div className="notices">
					{state.notices.map((notice) => (
						<div key={notice.id} className={`notice notice-${notice.level}`}>
							<span>{notice.message}</span>
							<button type="button" aria-label="Dismiss" onClick={() => dismiss(notice.id)}>
								×
							</button>
						</div>
					))}
				</div>
			) : null}

			<ModelPicker
				models={state.models}
				send={send}
				dispatch={dispatch}
				disabled={!ready}
				{...(state.model ? { model: state.model } : {})}
			/>
			<Composer
				busy={isBusy(state.agentState)}
				disabled={!ready}
				send={send}
				focusKey={focusKey}
				onStartTyping={closeOptions}
				voice={voice}
				{...(attachments ? { attachments } : {})}
			/>
		</div>
	);
}

/** Spoken replies on or off (S30.3); the choice is remembered. */
function MuteButton({ voice }: { voice: VoiceControls }) {
	const label = voice.muted ? "Unmute spoken replies" : "Mute spoken replies";
	return (
		<button
			type="button"
			className="icon"
			aria-label={label}
			title={label}
			aria-pressed={voice.muted}
			onClick={() => voice.setMuted(!voice.muted)}
		>
			{voice.muted ? <SpeakerOffIcon /> : <SpeakerIcon />}
		</button>
	);
}

function GlyphButton({ controls }: { controls: PanelWindowControls }) {
	const label = controls.glyphHidden ? "Show the Dot" : "Hide the Dot";
	return (
		<button
			type="button"
			className="icon"
			aria-label={label}
			title={label}
			onClick={() => controls.setGlyphHidden(!controls.glyphHidden)}
		>
			{controls.glyphHidden ? <EyeIcon /> : <EyeOffIcon />}
			<span>{label}</span>
		</button>
	);
}

function FullscreenButton({ controls }: { controls: PanelWindowControls }) {
	const label = controls.fullscreen ? "Exit full screen" : "Full screen";
	return (
		<button
			type="button"
			className="icon"
			aria-label={label}
			title={`${label} (⌘⇧F)`}
			aria-pressed={controls.fullscreen}
			onClick={() => controls.setFullscreen(!controls.fullscreen)}
		>
			{controls.fullscreen ? <CollapseIcon /> : <ExpandIcon />}
		</button>
	);
}
