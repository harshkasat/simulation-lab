/** Writes the system prompt a live model gets for a first question, exactly as the chat route builds it. */
import { writeFileSync } from "node:fs";
import { LibrarySpecFile } from "../src/server/prompt/LibrarySpecFile";
import { SystemPromptBuilder } from "../src/server/prompt/SystemPromptBuilder";

async function main() {
  const prompt = new SystemPromptBuilder().build(await new LibrarySpecFile().load(), { isFollowUp: false });
  writeFileSync("src/generated/system-prompt.txt", prompt);
  console.log(`Wrote src/generated/system-prompt.txt (${prompt.length} characters)`);
}

void main();
