/**
 * One Playwright run at a time on a machine: two share the processor and slow
 * each other past their timeouts. A run holds a folder in the system's temp
 * directory, the same one for every checkout and work tree, and the next run
 * waits until it is gone. A config takes it while it loads, because Playwright
 * starts its web server before any global setup. See docs/ARCHITECTURE.md,
 * "Stack".
 */
import {
	mkdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as pause } from "node:timers/promises"

const LOCK = join(tmpdir(), "orbitalia-e2e.lock")
const HOLDER_FILE = "holder.json"
const POLL_MS = 1000

/** The run that holds the lock, as written in its folder. */
export interface Holder {
	pid: number
	/** `processStart` of the pid: a later process may be given the same number */
	started: string
	cwd: string
	/** when it took the lock, in ms since 1970 */
	since: number
}

/** When a process started: "" where the system does not say, undefined once it is gone. */
export const processStart = (pid: number): string | undefined => {
	try {
		process.kill(pid, 0)
	} catch (error) {
		if (codeOf(error) === "ESRCH") return undefined
	}
	try {
		const stat = readFileSync(`/proc/${pid}/stat`, "utf8")
		// behind the command's name in brackets: the state (Z: dead, not yet
		// cleared away), 18 more fields, the start in ticks since boot
		const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ")
		return fields[0] === "Z" ? undefined : fields[19]
	} catch {
		return ""
	}
}

/** Whether the holder's process is gone; `started` is what `processStart` says of its pid now. */
export const isStale = (holder: Holder, started: string | undefined): boolean =>
	started === undefined ||
	(started !== "" && holder.started !== "" && started !== holder.started)

export const waitingLine = ({ pid, cwd, since }: Holder): string =>
	`Waiting for another Playwright run to end: pid ${pid} in ${cwd}, since ${new Date(since).toLocaleTimeString("en-GB")} (E2E_NO_LOCK=1 runs without waiting)`

/** Who holds the lock, undefined when it is free. */
export const readHolder = (lock: string): Holder | undefined => {
	try {
		return JSON.parse(readFileSync(join(lock, HOLDER_FILE), "utf8")) as Holder
	} catch (error) {
		if (codeOf(error) === "ENOENT") return undefined
		throw error
	}
}

/**
 * Takes the lock if it is free; undefined when another run was faster. The
 * folder is filled first and then renamed, which fails when a filled one is
 * there: the lock never stands without its holder's name, and only one of two
 * runs gets it.
 */
export const take = (lock: string): Holder | undefined => {
	const me = {
		pid: process.pid,
		started: processStart(process.pid) ?? "",
		cwd: process.cwd(),
		since: Date.now(),
	}
	const own = ownFolder(lock, me)
	mkdirSync(own)
	writeFileSync(join(own, HOLDER_FILE), JSON.stringify(me))
	if (move(own, lock)) return me
	remove(own)
	return undefined
}

/**
 * Takes the lock away from a run that is gone; returns the folder it was moved
 * to, none when another run was faster. That folder has to stay for a while: of
 * several runs that found the same dead holder only the first can move the lock
 * there, so the others cannot move the lock of the run that took it next.
 */
export const retire = (lock: string, gone: Holder): string[] => {
	// read again now that the holder is known to be gone: it may have freed the
	// lock on its way out, and another run may have it
	if (!sameRun(gone, readHolder(lock))) return []
	const grave = ownFolder(lock, gone)
	return move(lock, grave) ? [grave] : []
}

/** Frees the lock if this run still holds it. */
export const free = (lock: string, me: Holder): void => {
	if (!sameRun(me, readHolder(lock))) return
	// moved away whole before it is emptied: an empty folder counts as free
	const own = ownFolder(lock, me)
	if (move(lock, own)) remove(own)
}

/**
 * For a Playwright config, at its top level: `const locked = await takeRunLock()`.
 * Waits for the run that holds the lock, then holds it until this process ends.
 * True when this run has the lock: a server already on its port is then not its
 * own, and it must not reuse it. False with `E2E_NO_LOCK=1`, and for a command
 * that runs no test or stays open for an editor.
 */
export const takeRunLock = async (): Promise<boolean> => {
	// Playwright's workers load the config again; they inherit the run's environment
	if (process.env.E2E_NO_LOCK === "1") return false
	if (process.env.E2E_LOCK_HELD === "1") return true
	if (runsNoTests(process.argv)) {
		process.env.E2E_NO_LOCK = "1"
		return false
	}

	const graves: string[] = []
	let waitingFor: Holder | undefined
	let me: Holder | undefined
	while (!me) {
		const holder = readHolder(LOCK)
		if (!holder) me = take(LOCK)
		else if (isStale(holder, processStart(holder.pid)))
			graves.push(...retire(LOCK, holder))
		else if (!sameRun(holder, waitingFor)) {
			process.stderr.write(`${waitingLine(holder)}\n`)
			waitingFor = holder
		}
		if (!me) await pause(POLL_MS)
	}
	const mine = me

	process.env.E2E_LOCK_HELD = "1"
	process.on("exit", () => {
		free(LOCK, mine)
		graves.forEach(remove)
	})
	// a signal that nobody handles ends a process without its "exit"
	for (const [signal, code] of [
		["SIGHUP", 129],
		["SIGINT", 130],
		["SIGTERM", 143],
	] as const)
		process.on(signal, () => {
			if (process.listenerCount(signal) === 1) process.exit(code)
		})
	return true
}

/** `--list` only reads the specs; an editor's test server stays up as long as the editor. */
export const runsNoTests = (argv: string[]): boolean =>
	argv.includes("--list") ||
	argv[2] === "test-server" ||
	argv[2] === "run-test-mcp-server"

const sameRun = (a: Holder, b: Holder | undefined) =>
	a.pid === b?.pid && a.since === b.since

/** Where a holder's folder stands before it is the lock and after. */
const ownFolder = (lock: string, { pid, since }: Holder) =>
	`${lock}.${pid}-${since}`

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code

const remove = (folder: string) =>
	rmSync(folder, { recursive: true, force: true })

/** Renames a folder; false when another run was faster: it is gone, or a filled one is in the way. */
const move = (from: string, to: string): boolean => {
	try {
		renameSync(from, to)
		return true
	} catch (error) {
		const code = codeOf(error) ?? ""
		if (["ENOENT", "ENOTEMPTY", "EEXIST"].includes(code)) return false
		// Windows' word for a folder in the way
		if (code === "EPERM" && process.platform === "win32") return false
		throw error
	}
}
