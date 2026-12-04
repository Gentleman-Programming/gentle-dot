import { PanelApariencia } from "@nexo/theme";
import { useCallback, useEffect, useRef, useState } from "react";
import { almacen } from "../almacen-temas.ts";
import { loadMemory, type MemoryMode, saveMemory } from "../memory.ts";
import {
	formatShortcut,
	isMac,
	isWindows,
	loadShortcut,
	recordKey,
	type ShortcutInfo,
	saveShortcut,
} from "../shortcut.ts";
import { chosenVoice, setChosenVoice } from "../speech.ts";
import { setVoiceLanguage, VOICE_LANGUAGES, voiceLanguage } from "../voice-language.ts";
import { OPACITY_MAX, OPACITY_MIN, setWindowOpacity, windowOpacity } from "../window-opacity.ts";
import "../settings.css";

type Status =
	| { kind: "idle" }
	| { kind: "recording" }
	| { kind: "applying"; shortcut: string }
	| { kind: "applied" }
	| { kind: "failed"; reason: string };

function reasonOf(error: unknown, fallback = "Nexo Dot could not change the shortcut."): string {
	if (typeof error === "string" && error) return error;
	if (error instanceof Error && error.message) return error.message;
	return fallback;
}

/** The desktop panel's settings (S33.1): the panel shortcut, the memory mode, and the voice language. */
export function SettingsPanel({ close }: { close: () => void }) {
	const [language, setLanguage] = useState(() => voiceLanguage() ?? "");
	const [opacity, setOpacity] = useState(windowOpacity);
	const [voiceName, setVoiceName] = useState(chosenVoice);
	const [systemVoices, setSystemVoices] = useState<SpeechSynthesisVoice[]>([]);
	useEffect(() => {
		const synth = globalThis.speechSynthesis;
		if (!synth) return;
		const load = () => setSystemVoices(synth.getVoices());
		load();
		synth.addEventListener?.("voiceschanged", load);
		return () => synth.removeEventListener?.("voiceschanged", load);
	}, []);
	const tryVoice = (name: string) => {
		const synth = globalThis.speechSynthesis;
		const voice = systemVoices.find((v) => v.name === name);
		if (!synth || !voice || typeof SpeechSynthesisUtterance === "undefined") return;
		synth.cancel();
		const sample = new SpeechSynthesisUtterance(
			voice.lang.startsWith("es") ? "Hola, soy Nexo Dot." : "Hi, I'm Nexo Dot.",
		);
		sample.voice = voice;
		synth.speak(sample);
	};
	const mac = isMac();
	const show = (accelerator: string) => formatShortcut(accelerator, mac);
	const [info, setInfo] = useState<ShortcutInfo | undefined>(undefined);
	const [loadFailed, setLoadFailed] = useState(false);
	const [status, setStatus] = useState<Status>({ kind: "idle" });
	const [memory, setMemory] = useState<MemoryMode | undefined>(undefined);
	const [memoryInvalid, setMemoryInvalid] = useState<string | undefined>(undefined);
	const [memoryFailed, setMemoryFailed] = useState(false);
	const [memoryApplying, setMemoryApplying] = useState(false);
	const [memoryReason, setMemoryReason] = useState<string | undefined>(undefined);
	const live = useRef(true);
	const prompt = useRef<HTMLSpanElement>(null);

	useEffect(() => {
		live.current = true;
		loadShortcut().then(
			(found) => {
				if (live.current) setInfo(found);
			},
			() => {
				if (live.current) setLoadFailed(true);
			},
		);
		loadMemory().then(
			(found) => {
				if (!live.current) return;
				setMemory(found.memory ?? undefined);
				setMemoryInvalid(found.error);
			},
			() => {
				if (live.current) setMemoryFailed(true);
			},
		);
		return () => {
			live.current = false;
		};
	}, []);

	const apply = useCallback((accelerator: string) => {
		setStatus({ kind: "applying", shortcut: accelerator });
		saveShortcut(accelerator).then(
			(saved) => {
				if (!live.current) return;
				setInfo((current) => current && { ...current, shortcut: saved });
				setStatus({ kind: "applied" });
			},
			(error: unknown) => {
				if (live.current) setStatus({ kind: "failed", reason: reasonOf(error) });
			},
		);
	}, []);

	const applyMemory = useCallback((next: MemoryMode) => {
		setMemoryApplying(true);
		setMemoryReason(undefined);
		saveMemory(next).then(
			(saved) => {
				if (!live.current) return;
				setMemory(saved);
				setMemoryInvalid(undefined);
				setMemoryApplying(false);
			},
			(error: unknown) => {
				if (!live.current) return;
				setMemoryReason(reasonOf(error, "Nexo Dot could not change the memory setting."));
				setMemoryApplying(false);
			},
		);
	}, []);

	const recording = status.kind === "recording";
	useEffect(() => {
		if (!recording) return;
		prompt.current?.focus();
		// Captured before the panel's own keys: Esc here cancels recording instead of hiding the
		// panel, and ⌘⇧F is recorded instead of filling the screen (they skip handled keys).
		const onKey = (event: KeyboardEvent) => {
			event.preventDefault();
			const recorded = recordKey(event);
			if (recorded.kind === "cancel") setStatus({ kind: "idle" });
			else if (recorded.kind === "shortcut") apply(recorded.accelerator);
		};
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [recording, apply]);

	const applying = status.kind === "applying";
	return (
		<section className="accounts settings" aria-label="Settings">
			<header className="accounts-header">
				<h2>Settings</h2>
				<button type="button" className="icon" aria-label="Close settings" onClick={close}>
					×
				</button>
			</header>

			<section className="provider-section" aria-labelledby="settings-shortcut">
				<h3 id="settings-shortcut">Keyboard shortcut</h3>
				<p className="muted">Opens and hides the panel from any app.</p>
				{loadFailed ? (
					<p className="settings-error" role="alert">
						Nexo Dot could not read the current shortcut.
					</p>
				) : null}
				<div className="shortcut-row">
					{recording ? (
						<span ref={prompt} className="shortcut-recording" tabIndex={-1}>
							Press the new shortcut… Esc cancels.
						</span>
					) : (
						<kbd className="shortcut-keys">{info ? show(info.shortcut) : "…"}</kbd>
					)}
					{recording ? (
						<button type="button" onClick={() => setStatus({ kind: "idle" })}>
							Cancel
						</button>
					) : (
						<button
							type="button"
							className="primary"
							disabled={!info || applying}
							onClick={() => setStatus({ kind: "recording" })}
						>
							Change
						</button>
					)}
				</div>
				{status.kind === "applying" ? (
					<p className="muted" role="status">
						Applying {show(status.shortcut)}…
					</p>
				) : null}
				{status.kind === "applied" ? (
					<p className="settings-ok" role="status">
						Saved. It works right away.
					</p>
				) : null}
				{status.kind === "failed" ? (
					<p className="settings-error" role="alert">
						{status.reason}
					</p>
				) : null}
				<p className="settings-hint muted">
					Use at least one modifier key ({mac ? "⌘ ⌥ ⌃ ⇧" : "Super, Alt, Ctrl, Shift"}), or a function key.
				</p>
				<button
					type="button"
					className="link"
					title={info ? `Default: ${show(info.default)}` : undefined}
					disabled={!info || info.shortcut === info.default || applying || recording}
					onClick={() => info && apply(info.default)}
				>
					Reset to default
				</button>
			</section>

			<section className="provider-section" aria-labelledby="settings-apariencia">
				<h3 id="settings-apariencia">Apariencia</h3>
				{/* La opacidad del cristal la lleva el control propio de Dot (más abajo). */}
				<PanelApariencia app="dot" almacen={almacen} cristalPropio />
			</section>

			<section className="provider-section" aria-labelledby="settings-opacity">
				<h3 id="settings-opacity">Window opacity</h3>
				<p className="muted">How much the panel covers the desktop behind it.</p>
				<label className="shortcut-row">
					<input
						type="range"
						aria-label="Window opacity"
						min={OPACITY_MIN}
						max={OPACITY_MAX}
						step={5}
						value={opacity}
						onChange={(event) => {
							const next = Number(event.target.value);
							setOpacity(next);
							setWindowOpacity(next);
						}}
					/>
					<span>{opacity}%</span>
				</label>
			</section>

			<section
				className="provider-section"
				aria-labelledby="settings-voice"
				hidden={systemVoices.length === 0}
			>
				<h3 id="settings-voice">Spoken replies voice</h3>
				<p className="muted">
					The voice that reads replies aloud. Natural voices sound less robotic; Automatic picks one for the
					reply's language.
				</p>
				<div className="shortcut-row">
					<select
						aria-label="Spoken replies voice"
						value={voiceName}
						onChange={(event) => {
							setVoiceName(event.target.value);
							setChosenVoice(event.target.value);
							tryVoice(event.target.value);
						}}
					>
						<option value="">Automatic</option>
						{systemVoices.map((v) => (
							<option key={v.name} value={v.name}>
								{v.name} ({v.lang})
							</option>
						))}
					</select>
					<button type="button" disabled={!voiceName} onClick={() => tryVoice(voiceName)}>
						Try
					</button>
				</div>
			</section>

			<section className="provider-section" aria-labelledby="settings-memory">
				<h3 id="settings-memory">Memory</h3>
				<p className="muted">
					Turn this on to give the assistant a memory of its own instead of yours: it starts empty and never
					reads or writes your Engram.
				</p>
				{memoryFailed ? (
					<p className="settings-error" role="alert">
						Nexo Dot could not read the memory setting.
					</p>
				) : null}
				{memoryInvalid ? (
					<>
						<p className="settings-error" role="alert">
							{memoryInvalid}. The assistant is not running until this is fixed: set memory to "shared" or
							"private" in config.json, or choose one here.
						</p>
						<div className="shortcut-row">
							<button type="button" disabled={memoryApplying} onClick={() => applyMemory("shared")}>
								Use shared memory
							</button>
							<button type="button" disabled={memoryApplying} onClick={() => applyMemory("private")}>
								Use private memory
							</button>
						</div>
					</>
				) : (
					<label className="shortcut-row">
						<input
							type="checkbox"
							role="switch"
							aria-checked={memory === "private"}
							checked={memory === "private"}
							disabled={memory === undefined || memoryApplying}
							onChange={(event) => applyMemory(event.target.checked ? "private" : "shared")}
						/>
						<span>Private memory</span>
					</label>
				)}
				{memoryReason ? (
					<p className="settings-error" role="alert">
						{memoryReason}
					</p>
				) : null}
			</section>

			<section className="provider-section" aria-labelledby="settings-voice-language" hidden={isWindows()}>
				<h3 id="settings-voice-language">Voice language</h3>
				<p className="muted">
					The language macOS speech listens in. The local voice model detects it by itself.
				</p>
				<select
					aria-label="Voice language"
					value={language}
					onChange={(event) => {
						setLanguage(event.target.value);
						setVoiceLanguage(event.target.value);
					}}
				>
					{VOICE_LANGUAGES.map(([locale, label]) => (
						<option key={locale || "auto"} value={locale}>
							{label}
						</option>
					))}
				</select>
			</section>
		</section>
	);
}
