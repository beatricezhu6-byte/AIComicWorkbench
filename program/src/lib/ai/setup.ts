import { setDefaultAIProvider, setDefaultTTSProvider, setDefaultVideoProvider } from "./index";
import { OpenAIProvider } from "./providers/openai";
import { GeminiProvider } from "./providers/gemini";
import { SeedanceProvider } from "./providers/seedance";
import { MockTextProvider, MockTTSProvider, MockVideoProvider } from "./providers/mock";

let initialized = false;

export function initializeProviders() {
  if (initialized) return;

  if (process.env.AICOMIC_MOCK_MODE === "1") {
    setDefaultAIProvider(
      new MockTextProvider(),
      (uploadDir) => new MockTextProvider(uploadDir),
    );
    setDefaultVideoProvider(
      new MockVideoProvider(),
      (uploadDir) => new MockVideoProvider(uploadDir),
    );
    setDefaultTTSProvider(
      new MockTTSProvider(),
      (uploadDir) => new MockTTSProvider(uploadDir),
    );
  } else if (process.env.OPENAI_API_KEY) {
    setDefaultAIProvider(
      new OpenAIProvider(),
      (uploadDir) => new OpenAIProvider({ ...(uploadDir && { uploadDir }) }),
    );
  } else if (process.env.GEMINI_API_KEY) {
    setDefaultAIProvider(
      new GeminiProvider(),
      (uploadDir) => new GeminiProvider({ ...(uploadDir && { uploadDir }) }),
    );
  }

  if (process.env.SEEDANCE_API_KEY) {
    setDefaultVideoProvider(
      new SeedanceProvider(),
      (uploadDir) => new SeedanceProvider({ ...(uploadDir && { uploadDir }) }),
    );
  }

  initialized = true;
}
