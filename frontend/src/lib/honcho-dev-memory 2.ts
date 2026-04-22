/**
 * Honcho Dev Memory Integration
 *
 * Tracks the user's development context across Claude Code sessions.
 * Uses the "default" workspace (set via MCP config), with one peer per user.
 *
 * Workflow:
 *   1. Call initSession() at the start of each session (once)
 *   2. Call recordExchange(userMsg, assistantMsg) after each meaningful turn
 *   3. Call queryUser("your question") whenever you need context about the user
 *
 * The user is always the "observed" peer (Honcho builds a model of them).
 * The AI assistant peer has observeMe=false (not modeled).
 */

import honcho from './honcho';

// ---------------------------------------------------------------------------
// Peer IDs — keep stable across sessions so Honcho accumulates history
// ---------------------------------------------------------------------------
const USER_PEER_ID = 'macbook-dev';
const ASSISTANT_PEER_ID = 'claude-code';

// ---------------------------------------------------------------------------
// Cached state for this session
// ---------------------------------------------------------------------------
let _sessionId: string | null = null;
let _initialized = false;

/**
 * Initialize (or resume) the Honcho session for this CLI invocation.
 * Safe to call multiple times — subsequent calls are no-ops.
 */
export async function initSession(): Promise<string> {
    if (_initialized) return _sessionId!;

    // Create (or get) the two peers
    const user = await honcho.peer(USER_PEER_ID);
    const assistant = await honcho.peer(ASSISTANT_PEER_ID, {
        configuration: { observeMe: false },
    });

    // One session per CLI session — use process ID for uniqueness
    const sessionId = `session-${process.pid}`;
    const session = await honcho.session(sessionId);

    await session.addPeers([
        [user, { observeMe: true, observeOthers: true }],
        [assistant, { observeMe: false, observeOthers: true }],
    ]);

    _sessionId = sessionId;
    _initialized = true;
    return sessionId;
}

/**
 * Record one user↔assistant exchange in the current session.
 * Call this after each meaningful conversation turn.
 */
export async function recordExchange(
    userMessage: string,
    assistantMessage: string
): Promise<void> {
    if (!_initialized) {
        await initSession();
    }

    const sessionId = _sessionId;
    if (!sessionId) throw new Error('Honcho session not initialized. Call initSession() first.');
    const session = await honcho.session(sessionId as string);
    const user = await honcho.peer(USER_PEER_ID);
    const assistant = await honcho.peer(ASSISTANT_PEER_ID);

    await session.addMessages([
        user.message(userMessage),
        assistant.message(assistantMessage),
    ]);
}

/**
 * Query Honcho's understanding of the user.
 * Example: queryUser("What is this user's current project focus?")
 */
export async function queryUser(query: string): Promise<string> {
    const peer = await honcho.peer(USER_PEER_ID);
    const result = await peer.chat(query);
    return result ?? '';
}