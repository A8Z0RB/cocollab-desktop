// These are client budgets, not claims about a reseller's actual context limit.
function agentProfile(id) {
  const profile = {
    contextWindow: id === "free-auto" ? 32768 : 128000,
    maxTokens: id === "free-auto" ? 8192 : 16384,
    compat: { supportsStore: false, maxTokensField: "max_tokens" },
  };
  // Omitting off keeps the upstream default instead of silently disabling reasoning.
  if (id === "deepseek-flash") {
    profile.reasoningEfforts = { low: "low", high: "high", max: "max" };
    Object.assign(profile.compat, {
      thinkingFormat: "deepseek", requiresReasoningContentOnAssistantMessages: true,
    });
  } else if (/^glm-5/.test(id)) {
    Object.assign(profile.compat, { thinkingFormat: "zai", supportsReasoningEffort: false });
  } else if (/^qwen/.test(id)) {
    Object.assign(profile.compat, { thinkingFormat: "qwen", supportsReasoningEffort: false });
  }
  return profile;
}
module.exports = { agentProfile };
