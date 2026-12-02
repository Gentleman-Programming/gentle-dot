/** Turns a Markdown reply into plain text worth reading aloud: no code, links, or markup. */
export function speakableText(markdown: string): string {
	return (
		markdown
			.replace(/```[\s\S]*?(```|$)/g, " ")
			.replace(/`[^`\n]*`/g, "")
			.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
			.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
			.replace(/https?:\/\/\S+/g, "")
			.replace(/<[^>]+>/g, "")
			.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
			.replace(/[*_~|]/g, "")
			.replace(/^\s*-{3,}\s*$/gm, "")
			.replace(/\s+/g, " ")
			// A space left where something was removed, before punctuation.
			.replace(/\s+([.,;:!?])/g, "$1")
			.trim()
	);
}

const SPANISH = /[ñ¿¡áéíóú]|\b(que|qué|el|los|las|para|por|una|con|está|hola|gracias)\b/gi;
const ENGLISH = /\b(the|and|you|is|are|to|of|with|this|that|hello|thanks)\b/gi;

/** A best guess of the reply's language (`es` or `en`), or undefined when unclear. */
export function guessLanguage(text: string): string | undefined {
	const spanish = text.match(SPANISH)?.length ?? 0;
	const english = text.match(ENGLISH)?.length ?? 0;
	if (spanish === 0 && english === 0) return undefined;
	return spanish > english ? "es" : "en";
}

/** Natural (neural) voices sound far less robotic than the classic ones. */
const NATURAL = /natural|neural|online/i;

/**
 * A system voice for the language: the one the user chose in Settings when it speaks that
 * language, else a natural voice of the user's region, else any voice of the language.
 */
export function pickVoice<V extends { lang: string; name: string }>(
	voices: readonly V[],
	language: string,
	preferred = "",
	chosen = "",
): V | undefined {
	const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(language));
	const region = (v: V) => v.lang.toLowerCase() === preferred.toLowerCase();
	return (
		matching.find((v) => v.name === chosen) ??
		matching.find((v) => region(v) && NATURAL.test(v.name)) ??
		matching.find((v) => NATURAL.test(v.name)) ??
		matching.find(region) ??
		matching[0]
	);
}

const VOICE_KEY = "nexo-dot-voice-name";

/** The voice chosen in Settings, by name; empty means automatic. */
export function chosenVoice(): string {
	try {
		return localStorage.getItem(VOICE_KEY) ?? "";
	} catch {
		return "";
	}
}

export function setChosenVoice(name: string): void {
	try {
		if (name) localStorage.setItem(VOICE_KEY, name);
		else localStorage.removeItem(VOICE_KEY);
	} catch {
		// Private browsing: the choice lasts for this window only.
	}
}
