export async function readModels(client) {
  const models = [];
  const seen = new Set();
  let cursor;
  do {
    if (seen.has(cursor)) throw new Error("Codex returned a repeated model catalog cursor.");
    seen.add(cursor);
    const page = await client.request("model/list", { cursor, includeHidden: false });
    for (const model of page.data) {
      if (model.hidden) continue;
      models.push({
        model: model.model ?? model.id,
        isDefault: Boolean(model.isDefault),
        defaultEffort: model.defaultReasoningEffort ?? null,
        efforts: (model.supportedReasoningEfforts ?? []).map(item => item.reasoningEffort),
        serviceTiers: (model.serviceTiers ?? []).map(tier => tier.id)
      });
    }
    cursor = page.nextCursor;
  } while (cursor);
  return models;
}

export async function checkEffort(client, model, effort) {
  if (!effort || !model) return;
  let models;
  try {
    models = await readModels(client);
  } catch (error) {
    // Older servers without discovery still validate the turn themselves.
    if (error.rpcCode === -32601 || /unknown (method|variant)/i.test(error.message)) return;
    throw error;
  }
  const entry = models.find(item => item.model === model);
  if (entry?.efforts.length && !entry.efforts.includes(effort)) {
    throw new Error(`Unsupported reasoning effort "${effort}" for ${model}. Choose from ${entry.efforts.join(", ")}.`);
  }
}
