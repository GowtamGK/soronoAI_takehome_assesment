import { tool } from "ai";
import { z } from "zod";
import { spawnSync } from "child_process";

const TIMEOUT_MS = 10_000;
const MAX_BUFFER = 1024 * 1024; // 1 MB

export const analyzeTool = tool({
  description:
    "Execute Python code for data analysis, calculations, or processing. The LLM writes Python code, and this tool runs it and returns the output.",
  parameters: z.object({
    code: z
      .string()
      .describe("Python code to execute for data analysis or calculations"),
  }),
  execute: async ({ code }) => {
    try {
      // Try python3 first, fall back to python (common on Windows)
      const pythonCommand = process.platform === "win32" ? "python" : "python3";

      const result = spawnSync(pythonCommand, ["-c", code], {
        timeout: TIMEOUT_MS,
        encoding: "utf-8",
        maxBuffer: MAX_BUFFER,
        // Prevent the child process from inheriting a window on Windows
        windowsHide: true,
      });

      // Handle case where Python is not found
      if (result.error) {
        const err = result.error as NodeJS.ErrnoException;

        if (err.code === "ENOENT") {
          // If python3 not found on non-Windows, try python as fallback
          if (pythonCommand === "python3") {
            const fallback = spawnSync("python", ["-c", code], {
              timeout: TIMEOUT_MS,
              encoding: "utf-8",
              maxBuffer: MAX_BUFFER,
              windowsHide: true,
            });

            if (fallback.error) {
              const fallbackErr = fallback.error as NodeJS.ErrnoException;
              if (fallbackErr.code === "ENOENT") {
                return {
                  error:
                    "Python is not installed or not found in PATH. Please install Python 3.",
                  exitCode: 1,
                };
              }
              if (fallbackErr.code === "ETIMEDOUT") {
                return {
                  error: `Code execution timed out after ${TIMEOUT_MS / 1000} seconds. The code may contain an infinite loop.`,
                  exitCode: 1,
                };
              }
              return {
                error: `Failed to execute Python: ${fallbackErr.message}`,
                exitCode: 1,
              };
            }

            return {
              stdout: fallback.stdout || "",
              stderr: fallback.stderr || "",
              exitCode: fallback.status ?? 1,
            };
          }

          return {
            error:
              "Python is not installed or not found in PATH. Please install Python 3.",
            exitCode: 1,
          };
        }

        if (err.code === "ETIMEDOUT") {
          return {
            error: `Code execution timed out after ${TIMEOUT_MS / 1000} seconds. The code may contain an infinite loop.`,
            exitCode: 1,
          };
        }

        return {
          error: `Failed to execute Python: ${err.message}`,
          exitCode: 1,
        };
      }

      return {
        stdout: result.stdout || "",
        stderr: result.stderr || "",
        exitCode: result.status ?? 1,
      };
    } catch (error) {
      return {
        error: `Unexpected error during code execution: ${error instanceof Error ? error.message : String(error)}`,
        exitCode: 1,
      };
    }
  },
});
