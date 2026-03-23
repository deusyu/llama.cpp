/**
 * mcpApprovalStore - Approval Gate for MCP Tool Calls
 *
 * Manages approval state for tool calls in the agentic loop.
 * Provides a Promise-based gate that pauses tool execution
 * until the user approves or denies the call.
 */

import { MCPToolApprovalMode } from '$lib/enums/mcp';
import { parseMcpServerSettings } from '$lib/utils';
import { config, settingsStore } from '$lib/stores/settings.svelte';
import type {
	MCPToolCall,
	MCPToolApprovalRequest,
	MCPToolApprovalDecision,
	MCPServerSettingsEntry
} from '$lib/types';

class MCPApprovalStore {
	private _pendingRequests = $state<Map<string, MCPToolApprovalRequest>>(new Map());

	get pendingRequests(): MCPToolApprovalRequest[] {
		return [...this._pendingRequests.values()];
	}

	get hasPending(): boolean {
		return this._pendingRequests.size > 0;
	}

	/**
	 * Approval gate — called before each tool execution.
	 * - AUTO: resolves immediately with approved=true
	 * - DENY: resolves immediately with approved=false
	 * - ASK: creates a pending request and waits for user action
	 */
	async gate(
		toolCall: MCPToolCall,
		serverName: string,
		signal?: AbortSignal
	): Promise<MCPToolApprovalDecision> {
		const mode = this.getEffectiveMode(toolCall.function.name, serverName);

		if (mode === MCPToolApprovalMode.AUTO) {
			return { approved: true };
		}
		if (mode === MCPToolApprovalMode.DENY) {
			return { approved: false };
		}

		// ASK mode: pause and wait for user
		return new Promise<MCPToolApprovalDecision>((resolve, reject) => {
			const id = crypto.randomUUID();
			const request: MCPToolApprovalRequest = { id, toolCall, serverName, resolve };

			this._pendingRequests.set(id, request);

			if (signal) {
				const onAbort = () => {
					this._pendingRequests.delete(id);
					reject(new DOMException('Aborted', 'AbortError'));
				};
				signal.addEventListener('abort', onAbort, { once: true });
			}
		});
	}

	/**
	 * Called by the UI when the user clicks Approve or Deny.
	 */
	resolveRequest(id: string, decision: MCPToolApprovalDecision): void {
		const request = this._pendingRequests.get(id);
		if (!request) return;
		this._pendingRequests.delete(id);

		// "Always approve" writes to persisted settings
		if (decision.alwaysApprove && decision.approved) {
			this.#persistToolOverride(
				request.serverName,
				request.toolCall.function.name,
				MCPToolApprovalMode.AUTO
			);
		}

		request.resolve(decision);
	}

	/**
	 * Resolve all pending requests as denied. Called on conversation abort.
	 */
	clearAll(): void {
		for (const req of this._pendingRequests.values()) {
			req.resolve({ approved: false });
		}
		this._pendingRequests.clear();
	}

	/**
	 * Get the effective approval mode for a tool.
	 * Priority: per-tool override > server default > AUTO (backward compat)
	 */
	getEffectiveMode(toolName: string, serverName: string): MCPToolApprovalMode {
		const serverEntry = this.#findServerEntry(serverName);
		if (!serverEntry?.approval) return MCPToolApprovalMode.AUTO;

		const toolOverride = serverEntry.approval.toolOverrides.find((o) => o.toolName === toolName);
		if (toolOverride) return toolOverride.mode;

		return serverEntry.approval.defaultMode;
	}

	/**
	 * Find the MCPServerSettingsEntry matching a server name.
	 */
	#findServerEntry(serverName: string): MCPServerSettingsEntry | undefined {
		const servers = parseMcpServerSettings(config().mcpServers);
		return servers.find((s) => {
			const label = s.name || s.url;
			return label === serverName || s.id === serverName;
		});
	}

	/**
	 * Persist a per-tool approval override to settings.
	 */
	#persistToolOverride(serverName: string, toolName: string, mode: MCPToolApprovalMode): void {
		const servers = parseMcpServerSettings(config().mcpServers);
		const entry = servers.find((s) => {
			const label = s.name || s.url;
			return label === serverName || s.id === serverName;
		});
		if (!entry) return;

		if (!entry.approval) {
			entry.approval = {
				defaultMode: MCPToolApprovalMode.AUTO,
				toolOverrides: []
			};
		}

		const existing = entry.approval.toolOverrides.findIndex((o) => o.toolName === toolName);
		if (existing >= 0) {
			entry.approval.toolOverrides[existing].mode = mode;
		} else {
			entry.approval.toolOverrides.push({ toolName, mode });
		}

		settingsStore.updateConfig('mcpServers', JSON.stringify(servers));
	}
}

export const mcpApprovalStore = new MCPApprovalStore();
