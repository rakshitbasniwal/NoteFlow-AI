export function getRequestAIConfig(req) {
  const headerProvider = (req.headers['x-ai-provider'] || '').toString().trim().toLowerCase();
  const headerApiKey = (req.headers['x-ai-api-key'] || '').toString().trim();
  const headerModel = (req.headers['x-ai-model'] || '').toString().trim();
  const headerBaseUrl = (req.headers['x-ai-base-url'] || '').toString().trim();

  const geminiKey =
    (headerProvider === 'gemini' && headerApiKey) ||
    (!headerProvider && headerApiKey) ||
    process.env.GEMINI_API_KEY ||
    '';

  const openaiKey =
    (headerProvider === 'openai' && headerApiKey) ||
    process.env.OPENAI_API_KEY ||
    '';

  const customBaseUrl =
    (headerProvider === 'custom' && headerBaseUrl) ||
    process.env.CUSTOM_AI_BASE_URL ||
    '';

  const customApiKey =
    (headerProvider === 'custom' && headerApiKey) ||
    process.env.CUSTOM_AI_API_KEY ||
    '';

  const customModel =
    (headerProvider === 'custom' && headerModel) ||
    process.env.CUSTOM_AI_MODEL ||
    'llama3.1';

  let activeProvider = headerProvider || 'auto';
  if (activeProvider === 'auto') {
    if (process.env.GEMINI_API_KEY) activeProvider = 'gemini';
    else if (process.env.OPENAI_API_KEY) activeProvider = 'openai';
    else if (process.env.CUSTOM_AI_BASE_URL) activeProvider = 'custom';
    else activeProvider = 'local';
  }

  return {
    provider: activeProvider,
    gemini: {
      apiKey: headerProvider === 'gemini' ? headerApiKey || process.env.GEMINI_API_KEY || '' : geminiKey,
      model: (headerProvider === 'gemini' && headerModel) || process.env.GEMINI_MODEL || 'gemini-2.0-flash',
    },
    openai: {
      apiKey: headerProvider === 'openai' ? headerApiKey || process.env.OPENAI_API_KEY || '' : openaiKey,
      model: (headerProvider === 'openai' && headerModel) || process.env.OPENAI_MODEL || 'gpt-4o-mini',
    },
    custom: {
      baseUrl: customBaseUrl,
      apiKey: customApiKey,
      model: customModel,
    },
  };
}

export function getRequestOCRConfig(req) {
  const headerProvider = (req.headers['x-ocr-provider'] || '').toString().trim().toLowerCase();
  const headerApiKey = (req.headers['x-ocr-api-key'] || '').toString().trim();
  const headerModel = (req.headers['x-ai-model'] || '').toString().trim();

  const geminiKey =
    (headerProvider === 'gemini' && headerApiKey) ||
    process.env.GEMINI_API_KEY ||
    '';
  const openaiKey =
    (headerProvider === 'openai' && headerApiKey) ||
    process.env.OPENAI_API_KEY ||
    '';

  let activeProvider = headerProvider || 'auto';
  if (activeProvider === 'auto') {
    if (geminiKey) activeProvider = 'gemini';
    else if (openaiKey) activeProvider = 'openai';
    else activeProvider = 'tesseract';
  }

  return {
    provider: activeProvider,
    gemini: {
      apiKey: geminiKey,
      model: (headerProvider === 'gemini' && headerModel) || process.env.GEMINI_MODEL || 'gemini-2.0-flash',
    },
    openai: {
      apiKey: openaiKey,
      model: (headerProvider === 'openai' && headerModel) || process.env.OPENAI_MODEL || 'gpt-4o-mini',
    },
  };
}

export function getServerConfigStatus() {
  return {
    envKeys: {
      gemini: Boolean(process.env.GEMINI_API_KEY),
      openai: Boolean(process.env.OPENAI_API_KEY),
      custom: Boolean(process.env.CUSTOM_AI_BASE_URL),
    },
    defaults: {
      geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
      openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      customModel: process.env.CUSTOM_AI_MODEL || '',
      customBaseUrl: process.env.CUSTOM_AI_BASE_URL || '',
    },
    ocrEngines: ['tesseract', 'gemini', 'openai'],
    aiEngines: ['local', 'gemini', 'openai', 'custom'],
  };
}
