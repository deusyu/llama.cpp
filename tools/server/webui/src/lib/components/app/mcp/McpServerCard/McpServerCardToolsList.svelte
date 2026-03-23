<script lang="ts">
	import { ChevronDown, ChevronRight } from '@lucide/svelte';
	import * as Collapsible from '$lib/components/ui/collapsible';
	import { Badge } from '$lib/components/ui/badge';
	import { MCPToolApprovalMode } from '$lib/enums';
	import type { MCPServerApprovalSettings } from '$lib/types';

	interface Tool {
		name: string;
		description?: string;
	}

	interface Props {
		tools: Tool[];
		approval?: MCPServerApprovalSettings;
		onApprovalChange?: (approval: MCPServerApprovalSettings) => void;
	}

	let { tools, approval, onApprovalChange }: Props = $props();

	let isExpanded = $state(false);
	let toolsCount = $derived(tools.length);

	const effectiveDefault = $derived(approval?.defaultMode ?? MCPToolApprovalMode.AUTO);

	function getToolMode(toolName: string): string {
		const override = approval?.toolOverrides.find((o) => o.toolName === toolName);
		return override?.mode ?? '';
	}

	function handleDefaultChange(e: Event) {
		const value = (e.target as HTMLSelectElement).value as MCPToolApprovalMode;
		onApprovalChange?.({
			defaultMode: value,
			toolOverrides: approval?.toolOverrides ?? []
		});
	}

	function handleToolModeChange(toolName: string, e: Event) {
		const value = (e.target as HTMLSelectElement).value;
		const overrides = [...(approval?.toolOverrides ?? [])];
		const idx = overrides.findIndex((o) => o.toolName === toolName);

		if (value === '') {
			// Remove override (use default)
			if (idx >= 0) overrides.splice(idx, 1);
		} else {
			const mode = value as MCPToolApprovalMode;
			if (idx >= 0) {
				overrides[idx] = { toolName, mode };
			} else {
				overrides.push({ toolName, mode });
			}
		}

		onApprovalChange?.({
			defaultMode: approval?.defaultMode ?? MCPToolApprovalMode.AUTO,
			toolOverrides: overrides
		});
	}

	function setAllMode(mode: MCPToolApprovalMode) {
		onApprovalChange?.({
			defaultMode: mode,
			toolOverrides: []
		});
	}
</script>

<Collapsible.Root bind:open={isExpanded}>
	<Collapsible.Trigger
		class="flex w-full items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
	>
		{#if isExpanded}
			<ChevronDown class="h-3.5 w-3.5" />
		{:else}
			<ChevronRight class="h-3.5 w-3.5" />
		{/if}

		<span>{toolsCount} tools available · Show details</span>
	</Collapsible.Trigger>

	<Collapsible.Content class="mt-2">
		{#if onApprovalChange}
			<div class="mb-3 flex items-center gap-2 border-b border-border pb-2">
				<span class="text-xs text-muted-foreground">Default approval:</span>
				<select
					class="rounded border border-border bg-background px-1.5 py-0.5 text-xs"
					value={effectiveDefault}
					onchange={handleDefaultChange}
				>
					<option value="auto">Auto</option>
					<option value="ask">Ask</option>
					<option value="deny">Deny</option>
				</select>
				<button
					class="text-xs text-muted-foreground hover:text-foreground"
					onclick={() => setAllMode(MCPToolApprovalMode.AUTO)}
				>
					Auto all
				</button>
				<span class="text-xs text-muted-foreground">·</span>
				<button
					class="text-xs text-muted-foreground hover:text-foreground"
					onclick={() => setAllMode(MCPToolApprovalMode.ASK)}
				>
					Ask all
				</button>
			</div>
		{/if}

		<div class="max-h-64 space-y-3 overflow-y-auto">
			{#each tools as tool (tool.name)}
				<div class="flex items-start justify-between gap-2">
					<div class="min-w-0 flex-1">
						<Badge variant="secondary">{tool.name}</Badge>

						{#if tool.description}
							<p class="mt-1 text-xs text-muted-foreground">{tool.description}</p>
						{/if}
					</div>

					{#if onApprovalChange}
						<select
							class="mt-0.5 shrink-0 rounded border border-border bg-background px-1.5 py-0.5 text-xs"
							value={getToolMode(tool.name)}
							onchange={(e) => handleToolModeChange(tool.name, e)}
						>
							<option value="">Default</option>
							<option value="auto">Auto</option>
							<option value="ask">Ask</option>
							<option value="deny">Deny</option>
						</select>
					{/if}
				</div>
			{/each}
		</div>
	</Collapsible.Content>
</Collapsible.Root>
